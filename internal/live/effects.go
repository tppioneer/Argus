package live

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"time"
)

const effectSchema = `
CREATE TABLE bot_effects(id TEXT PRIMARY KEY,ticket TEXT NOT NULL,receipt TEXT NOT NULL,kind TEXT NOT NULL,state TEXT NOT NULL,data TEXT NOT NULL);
CREATE UNIQUE INDEX bot_one_effect ON bot_effects(ticket) WHERE state='sending';
CREATE INDEX bot_effect_receipts ON bot_effects(receipt);`

type EffectRequest struct{ Receipt, Ticket, Kind, ReadTool, WriteTool, Message, Token string }
type EffectReceipt struct {
	ID, Kind, Ticket, Receipt, Execution, Revision, State, Token    string
	Server, Account, ReadTool, WriteTool, BodyHash, Proof, Note     string
	Resource, Repo, Remote, Branch, Target, Before, After, Base, MR string
}
type effectPlan struct {
	EffectReceipt
	input             EffectRequest
	src               EventSource
	event             sourceEvent
	action            string
	batch             int
	directory, origin string
	files             []gitFile
	check             WorkerFact
}

var needProof = errors.New("未能核对执行结果、授权或远端版本，请刷新证据")
var needTools = errors.New("需要同一服务已启用的分项写工具和可核对请求标识的读取工具")

// Only an existing, independently verified worker result can propose a write.
// No credentials, server URLs or program arguments arrive from the renderer.
func (s *Service) effectPlan(q EffectRequest) (effectPlan, error) {
	var p effectPlan
	if s.closed || s.broken {
		return p, unavailable
	}
	b, t, err := readTicketTask(s.db, q.Ticket)
	if err != nil || b.Contract != 1 || !b.permits(t) || t.Mandate == nil || t.Attempt == "" || t.Attempt != b.attempt(t) || b.State == "paused" || b.State == "cancelled" || t.pending() || t.reviewing() || t.ResultID == "" || t.Ticket.State == "stopped" || t.Ticket.State == "cancelled" || t.State != "verified" && t.State != "analyzed" {
		return p, needProof
	}
	if _, err = s.bot(b.BotID); err != nil {
		return p, needProof
	}
	if _, err = s.botProject(b.ProjectID); err != nil {
		return p, needProof
	}
	var raw []byte
	var x BotSubscription
	err = s.db.QueryRow(`SELECT s.data FROM bot_candidates c JOIN bot_subscriptions s ON c.chosen=s.id JOIN bot_routes r ON r.receipt=c.receipt AND r.binding=s.id JOIN bot_incoming i ON i.receipt=r.receipt
 JOIN bot_conversations topic ON topic.id=json_extract(s.data,'$.Topic') AND topic.removed=0 AND topic.bot=s.bot
 WHERE c.receipt=? AND s.active=1 AND r.ticket=? AND s.bot=? AND s.watermark<i.seq`, q.Receipt, q.Ticket, b.BotID).Scan(&raw)
	if err != nil || json.Unmarshal(raw, &x) != nil {
		return p, needProof
	}
	v, e, err := observedEvent(s.db, q.Receipt)
	if err != nil || !v.Enabled || v.Runtime != "mcp" || v.Mapping == nil || v.Instance != x.Instance || v.Revision != x.SourceRevision || e.Resource == "" || e.Actor == "" || e.Repo == "" || e.Repo != x.Repo || e.Actor != x.Actor {
		return p, needProof
	}
	p.src, p.event, p.input, p.batch = v, e, q, b.Revision
	p.EffectReceipt = EffectReceipt{ID: digest(encode([]string{q.Ticket, q.Receipt, q.Kind})), Kind: q.Kind, Ticket: q.Ticket, Receipt: q.Receipt, Execution: t.ExecutionID, Revision: e.Revision, State: "preview", Server: v.Mapping.Service.Server, Account: v.Account, Resource: e.Resource, Repo: e.Repo, ReadTool: q.ReadTool, WriteTool: q.WriteTool, BodyHash: digest([]byte(q.Message))}
	if q.Kind != "push" {
		ok := businessOperation(e.Type, q.Kind)
		if !ok || strings.TrimSpace(q.Message) == "" || len(q.Message) > 4096 || !toolID.MatchString(q.ReadTool) || !toolID.MatchString(q.WriteTool) || q.ReadTool == q.WriteTool || v.Mapping.Tool == q.WriteTool {
			return p, needTools
		}
		return p, nil
	}
	var f followAction
	if t.Mode != "mr" || t.Continuation == "" || !t.holdsResources() || t.Integrated || t.State != "verified" || t.Review == nil || t.Review.Result != t.ResultID || t.Review.Validation != "passed" || t.Lease == nil || t.Lease.State != "ready" || t.Lease.Owner != t.ID || t.Lease.Key == "" || q.Message != "" || q.WriteTool != "" || q.ReadTool != "" {
		return p, needProof
	}
	err = s.db.QueryRow("SELECT data FROM bot_actions WHERE id=? AND ticket=? AND receipt=? AND binding=? AND state='verified'", t.Continuation, q.Ticket, q.Receipt, x.ID).Scan(&raw)
	if err != nil || json.Unmarshal(raw, &f) != nil || x.Revision != f.Revision || x.Scope != followScope(b, t) || f.Head != e.Head || f.Branch != t.Branch || f.Target != b.Target || f.Branch == f.Target || !validBranch(b.Target) || !validBranch(t.Branch) {
		return p, needProof
	}
	a := s.sessions[t.SessionID]
	if a == nil || a.TaskID != t.ID || a.TreeKey != t.Lease.Key || !a.validTree() || a.Workspace != t.Workspace || a.Archived || a.ExecutionID != "" || a.shipping() || a.Paused || a.waiting() || len(a.Queue) != 0 {
		return p, needProof
	}
	p.action, p.directory = t.Continuation, t.Workspace
	p.Before, p.Branch, p.Target, p.MR = f.Head, t.Branch, b.Target, f.MR
	p.origin, p.Remote = remoteInfo(p.directory)
	if p.origin == "" || p.origin != b.Origin {
		return p, needProof
	}
	// Never mix receipts from the first delivery into the next commit.
	var facts []WorkerFact
	for _, fact := range t.Evidence {
		if fact.ExecutionID == t.ExecutionID {
			facts = append(facts, fact)
		}
	}
	p.files, p.check = workerFiles(p.directory, facts)
	if len(p.files) == 0 {
		return p, needProof
	}
	return p, nil
}

func (p *effectPlan) pin(extra string) {
	p.Token = digest(encode([]any{p.EffectReceipt, p.batch, p.src.Revision, p.src.Hash, p.action, p.origin, p.check, fileSet(p.files), extra}))
}
func remoteHead(dir, branch string) (string, error) {
	ref := "refs/heads/" + branch
	raw, err := gitAt(dir, "ls-remote", "--heads", "origin", ref)
	sha, name, ok := strings.Cut(raw, "\t")
	if err != nil || !ok || name != ref || !objectID.MatchString(sha) {
		return "", needProof
	}
	return sha, nil
}
func (p *effectPlan) checkGit() error {
	head, err := gitAt(p.directory, "rev-parse", "HEAD")
	if err != nil || head != p.Before || branch(p.directory) != p.Branch {
		return needProof
	}
	// Reject split fetch/push remotes. Readback must name the actual destination.
	remote, err := gitAt(p.directory, "remote", "get-url", "origin")
	if err != nil || digest([]byte(remote)) != p.origin {
		return needProof
	}
	remoteTip, err := remoteHead(p.directory, p.Branch)
	if err != nil || remoteTip != p.Before {
		return needProof
	}
	p.Base, err = remoteHead(p.directory, p.Target)
	if err != nil {
		return err
	}
	p.pin("")
	return nil
}

func (s *Service) reserveEffect(p effectPlan) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	now, err := s.effectPlan(p.input)
	if err != nil || now.batch != p.batch || now.Execution != p.Execution || now.src.Revision != p.src.Revision || now.src.Hash != p.src.Hash || now.action != p.action || p.Token == "" || p.Token != p.input.Token {
		return needProof
	}
	p.State = "sending"
	if _, err = s.db.Exec("INSERT INTO bot_effects VALUES(?,?,?,?,?,?)", p.ID, p.Ticket, p.Receipt, p.Kind, p.State, string(encode(p.EffectReceipt))); err != nil {
		return errors.New("动作已登记，请核对原回执")
	}
	return nil
}
func (s *Service) stillAllowed(p effectPlan) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return false
	}
	b, t, err := readTicketTask(s.db, p.Ticket)
	v, errV := loadEventSource(s.db, p.src.Instance)
	var n int
	return err == nil && errV == nil && b.Revision == p.batch && t.ExecutionID == p.Execution && v.Enabled && v.Revision == p.src.Revision && s.db.QueryRow(`SELECT count(*) FROM bot_subscriptions s JOIN bot_candidates c ON c.chosen=s.id JOIN bot_incoming i ON i.receipt=c.receipt WHERE c.receipt=? AND s.active=1 AND i.seq>s.watermark`, p.Receipt).Scan(&n) == nil && n == 1
}
func (s *Service) runPush(p *effectPlan) {
	r := GitReceipt{Plan: GitPlan{Method: "push", Target: p.Branch}, Execution: p.Execution, Branch: p.Branch, Head: p.Before, Origin: p.origin, Verification: &p.check, RecheckTarget: p.Target, RecheckBase: p.Base}
	save := func(g GitReceipt) bool {
		p.After = g.Commit
		s.mu.Lock()
		defer s.mu.Unlock()
		if s.closed || s.broken {
			return false
		}
		_, err := s.db.Exec("UPDATE bot_effects SET data=? WHERE id=? AND state='sending'", string(encode(p.EffectReceipt)), p.ID)
		return err == nil
	}
	if !s.stillAllowed(*p) {
		return
	}
	stage, note := deliverGitChecked(p.directory, &r, "Follow up on verified review", p.files, save, func() bool { return s.stillAllowed(*p) })
	p.Note = note
	if stage == "done" {
		p.State = "done"
		p.Proof = r.Commit
	}
}

func (s *Service) recordEffect(p effectPlan) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return unavailable
	}
	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err = tx.Exec("UPDATE bot_effects SET state=?,data=? WHERE id=?", p.State, string(encode(p.EffectReceipt)), p.ID); err != nil {
		return err
	}
	if p.Kind == "push" && p.State == "done" {
		b, t, e := readTicketTask(tx, p.Ticket)
		if e != nil {
			return e
		}
		if t.ExecutionID == p.Execution && t.Continuation == p.action && t.Review != nil {
			t.Review.Version++
			t.Review.Commit, t.Review.Push, t.Review.MR, t.Review.Delivery, t.Review.Note = p.After, p.Branch, p.MR, "done", p.Note
			// Review is a pointer into the restored batch.
			if _, err = tx.Exec("UPDATE bot_actions SET state='delivered' WHERE id=?", p.action); err != nil {
				return err
			}
			goal := *t.Ticket
			if goal.State == "open" {
				goal.Waiting = "已再次推送 · 等待合入"
				goal.Evidence = p.After
			}
			if err = saveGoal(tx, b, goal); err != nil {
				return err
			}
		}
	}
	if err = tx.Commit(); err == nil {
		s.signalBot()
	}
	return err
}

func (s *Service) ApplyBotEffect(q EffectRequest) (EffectReceipt, error) {
	s.mu.Lock()
	p, err := s.effectPlan(q)
	if err == nil {
		s.wg.Add(1)
	}
	s.mu.Unlock()
	if err != nil {
		return EffectReceipt{}, err
	}
	defer s.wg.Done()
	ctx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
	defer cancel()
	var peer *botPeer
	if p.Kind == "push" {
		err = p.checkGit()
	} else {
		peer, err = s.prepareWrite(ctx, &p)
		if peer != nil {
			defer peer.close()
		}
	}
	if err != nil {
		return EffectReceipt{}, err
	}
	if q.Token == "" {
		return p.EffectReceipt, nil
	}
	if err = s.reserveEffect(p); err != nil {
		return EffectReceipt{}, err
	}
	p.State, p.Note = "unknown", "待核对 · 不自动重发"
	if p.Kind == "push" {
		s.runPush(&p)
	} else if s.stillAllowed(p) {
		p.performWrite(peer)
	}
	if err = s.recordEffect(p); err != nil {
		return EffectReceipt{}, err
	}
	return p.EffectReceipt, nil
}

func businessOperation(event, kind string) bool {
	allowed := map[string][]string{"review": {"review", "reply"}, "mr": {"review", "mr-note"}, "dts": {"dts-status"}, "im": {"im-reply"}}
	ok := false
	for _, k := range allowed[event] {
		if k == kind {
			ok = true
		}
	}
	return ok
}
