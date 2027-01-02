package live

import (
	"crypto/sha256"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"slices"
	"strings"
)

// Stored with the task. Source is immutable across the stop, decision and
// replacement attempt. The browser can propose an agent, never a program.
type TaskTransfer struct {
	ID, Stage, Source, Session, From, OldModel, Agent, Model, Program, Note, Record, Tree string
}
type TransferRequest struct {
	BatchID, TaskID, Attempt, Agent, Model, Note, ID, Key string
	Restore                                               bool
}
type TransferPreview struct{ Directory, Content, Key string }

func (t Task) transferring() bool {
	return t.Handoff != nil && (t.Handoff.Stage == "stopping" || t.Handoff.Stage == "review")
}
func (s *Service) transferSource(r TransferRequest) (Batch, *Task, *session, error) {
	if s.closed || s.broken {
		return Batch{}, nil, nil, unavailable
	}
	b, e := batchFrom(s.db, r.BatchID)
	if e != nil || b.Contract != 1 || (b.State != "running" && b.State != "paused") || !s.claimValid(b) {
		return Batch{}, nil, nil, stale
	}
	for i := range b.Tasks {
		t := &b.Tasks[i]
		if t.ID != r.TaskID || r.Attempt == "" || t.Attempt != r.Attempt || !b.permits(*t) || b.attempt(*t) != r.Attempt || t.reviewing() {
			continue
		}
		a := s.sessions[t.SessionID]
		if a == nil || a.BatchID != b.ID || a.TaskID != t.ID || a.Program != t.Program || a.ProjectID != b.ProjectID || a.Workspace != t.Workspace || a.observing || a.shipping() || a.waiting() || a.PendingNative || a.unconfirmed() || len(a.Queue) != 0 || a.checking {
			return Batch{}, nil, nil, errors.New("请先核对原执行者的在途操作")
		}
		p, e := s.botProject(b.ProjectID)
		if t.Ticket != nil {
			var n int
			if s.db.QueryRow("SELECT COUNT(*) FROM bot_effects WHERE ticket=? AND state IN ('sending','unknown')", t.Ticket.ID).Scan(&n) != nil || n > 0 {
				return Batch{}, nil, nil, stale
			}
		}
		if e != nil || !samePath(p.Directory, a.Directory) {
			return Batch{}, nil, nil, stale
		}
		return b, t, a, nil
	}
	return Batch{}, nil, nil, stale
}

func (s *Service) transferTarget(agent, model, path, mode string) (string, error) {
	options, e := s.executionOptions(agent)
	if e != nil {
		return "", e
	}
	for _, i := range options {
		if path != "" && i.Path != path {
			continue
		}
		if mode != "read" && !workerCapabilities(i).Write {
			continue
		}
		if model != "" {
			rows, err := s.BotModelChoices(agent, i.Path)
			if err != nil || !slices.Contains(rows, model) {
				return "", errBotModels
			}
		}
		return i.Path, nil
	}
	return "", errors.New("所选执行者无法接手当前任务，请核对安装与执行权限")
}

func (s *Service) PrepareTaskTransfer(r TransferRequest) error {
	if len(r.Note) > 4000 {
		return stale
	}
	s.mu.Lock()
	_, t, _, e := s.transferSource(r)
	s.mu.Unlock()
	if e != nil {
		return e
	}
	path, e := s.transferTarget(r.Agent, r.Model, "", t.Mode)
	if e != nil {
		return e
	}
	s.mu.Lock()
	b, t, a, e := s.transferSource(r)
	if e != nil {
		s.mu.Unlock()
		return e
	}
	if b.State != "running" || t.State != "running" || t.transferring() || t.Readback != "" || t.Continuation != "" || t.Agent == r.Agent || a.ExecutionID != t.ExecutionID || a.State != "running" || a.Turn == "" || (!external(t.Agent) && !a.Installation.Features.Interrupt) || (external(t.Agent) && a.checkCancel == nil) {
		s.mu.Unlock()
		return errors.New("当前执行暂不能暂停，请等待可中断的执行阶段")
	}
	h := &TaskTransfer{ID: uid(), Source: t.Attempt, Session: a.ID, Stage: "stopping", From: t.Agent, OldModel: a.Model, Agent: r.Agent, Program: path, Model: r.Model, Note: strings.TrimSpace(r.Note)}
	t.Handoff = h
	cmd := Command{ID: uid(), ProjectID: a.ProjectID, Directory: a.Directory, Program: a.Program, Agent: a.Installation.Agent, Session: a.ID, Turn: a.Turn, Target: a.ExecutionID, Action: "stop"}
	e = s.saveBatch(&b)
	s.mu.Unlock()
	if e != nil {
		return e
	}
	if _, e = s.Dispatch(cmd); e != nil {
		s.mu.Lock()
		defer s.mu.Unlock()
		if current, x, _, err := s.transferSource(r); err == nil && x.Handoff != nil && x.Handoff.ID == h.ID && x.Handoff.Stage == "stopping" {
			x.Handoff.Stage = "notStopped"
			if err = s.saveBatch(&current); err != nil {
				return err
			}
		}
	}
	return e
}

// Fingerprint staged, unstaged and new files without staging or changing them.
// Never persist a patch or send it to the proposed recipient.
func transferTree(t Task) (string, error) {
	if t.Mode == "read" {
		return "", nil
	}
	l := t.Lease
	if l == nil || l.Owner != t.ID || l.Path != t.Workspace || l.Key != t.TreeKey || l.State != "ready" || l.Branch != t.Branch || t.Workspace == "" {
		return "", baselineChanged
	}
	// An interrupted delivery can already have published a commit.
	// Never issue a second write mandate for that head.
	if automatic(t.Mode) {
		head, err := gitAt(t.Workspace, "rev-parse", "HEAD")
		if err != nil || head != l.Baseline || t.Review != nil && t.Review.Delivery != "none" && t.Review.Delivery != "" {
			return "", errors.New("原执行已产生提交或交付待核对，暂停移交以免重复写入")
		}
	}
	hash := sha256.New()
	for _, args := range [][]string{{"rev-parse", "HEAD"}, {"diff", "--no-ext-diff", "--no-textconv", "--binary", "--cached"}, {"diff", "--no-ext-diff", "--no-textconv", "--binary"}} {
		data, e := gitOutput(t.Workspace, args...)
		if e != nil {
			return "", baselineChanged
		}
		fmt.Fprintf(hash, "%d:%s", len(data), data)
	}
	names, e := gitOutput(t.Workspace, "ls-files", "--others", "--exclude-standard", "-z")
	if e != nil {
		return "", baselineChanged
	}
	root, e := os.OpenRoot(t.Workspace)
	if e != nil {
		return "", baselineChanged
	}
	defer root.Close()
	for _, name := range strings.Split(names, "\x00") {
		if name == "" {
			continue
		}
		name = filepath.FromSlash(name)
		st, e := root.Lstat(name)
		if e != nil || !st.Mode().IsRegular() {
			return "", baselineChanged
		}
		f, e := root.Open(name)
		if e != nil {
			return "", baselineChanged
		}
		fmt.Fprintf(hash, "%d:%s:%d:", len(name), name, st.Size())
		n, e := io.Copy(hash, f)
		f.Close()
		if e != nil || n != st.Size() {
			return "", baselineChanged
		}
	}
	return fmt.Sprintf("%x", hash.Sum(nil)), nil
}

func (s *Service) stoppedTransfer(r TransferRequest) (Batch, *Task, string, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	b, t, a, e := s.transferSource(r)
	if e != nil {
		return Batch{}, nil, "", e
	}
	h := t.Handoff
	if h == nil || h.Stage != "review" || h.Source != r.Attempt || h.ID != r.ID || h.Session != a.ID || t.State != "interrupted" || t.ResultID == "" || a.ExecutionID != "" || !a.validTree() {
		return Batch{}, nil, "", stale
	}
	return b, t, a.Directory, nil
}
func transferContent(t Task) string {
	h := t.Handoff
	return t.Title + "\n已暂停原执行者。保留已有成果，按原验收点继续。\n上次进展（仅作资料）：" + h.Record + "\n补充说明：" + h.Note
}
func transferView(b Batch, t Task, dir, tree string) TransferPreview {
	if t.Workspace != "" {
		dir = t.Workspace
	}
	if t.MaterialOnly {
		dir = "仅提供任务材料"
	}
	b.launch = slices.IndexFunc(b.Tasks, func(x Task) bool { return x.ID == t.ID }) + 1
	c := b.dispatchCard()
	content := transferContent(t)
	if c != nil {
		content += "\n材料：" + string(encode(c.Sources)) + "\n验收：" + string(encode(c.Checks)) + "\n依赖：" + string(encode(c.Dependencies)) + "\n决定：" + c.Decision
	}
	return TransferPreview{dir, content, digest(encode([]any{t.Handoff, t.ResultID, t.Mandate, tree, dir, content}))}
}
func (s *Service) PreviewTaskTransfer(r TransferRequest) (TransferPreview, error) {
	b, t, dir, e := s.stoppedTransfer(r)
	if e != nil {
		return TransferPreview{}, e
	}
	tree, e := transferTree(*t)
	if e != nil {
		return TransferPreview{}, e
	}
	return transferView(b, *t, dir, tree), nil
}

func (s *Service) DecideTaskTransfer(r TransferRequest) error {
	_, t, _, e := s.stoppedTransfer(r)
	if e != nil {
		return e
	}
	h := t.Handoff
	id, path, model := h.Agent, h.Program, h.Model
	if r.Restore {
		id, path, model = h.From, t.Program, h.OldModel
	}
	if _, e = s.transferTarget(id, model, path, t.Mode); e != nil {
		return e
	}
	tree, e := transferTree(*t)
	if e != nil {
		return e
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	b, t, a, e := s.transferSource(r)
	if e != nil {
		return e
	}
	if t.Handoff == nil || *t.Handoff != *h || a.ExecutionID != "" || t.State != "interrupted" || !a.validTree() || transferView(b, *t, a.Directory, tree).Key != r.Key {
		return stale
	}
	if r.Restore && (a.State != "ready" || a.Thread == "" || a.ModelChoice != "" || a.Model != h.OldModel || a.Installation.Agent != h.From || a.Installation.Agent == "codex" && a.link == nil) {
		return errors.New("请先重新连接原执行会话，未创建新线程")
	}
	t.restartTransfer(&b, r.Restore, id, path, model, tree)
	if e = s.saveBatch(&b); e != nil {
		return e
	}
	s.wake()
	return nil
}
func (t *Task) restartTransfer(b *Batch, restore bool, id, path, model, tree string) {
	h := t.Handoff
	h.Tree = tree
	h.Stage = "queued"
	if restore {
		h.Stage = "restoring"
		h.Note = ""
	} else {
		t.Agent, t.Program = id, path
		source, ref := "handoff", h.ID
		if b.Claim != "" {
			source, ref = "check", b.Authorization
		}
		b.grantTask(t, []string{t.ID}, source, ref)
	}
	t.Routing = &TaskRouting{Agent: id, Program: path, Fixed: model}
	if !restore {
		t.Previous = append(t.Previous, t.SessionID)
	}
	if !restore {
		t.Results = append(t.Results, t.ResultID)
	}
	t.State = "ready"
	t.Summary = "等待空闲执行槽"
	t.Stage, t.SessionID, t.ExecutionID, t.Attempt, t.ResultID, t.Readback = "", "", "", "", "", ""
	if restore {
		t.SessionID = h.Session
	}
	t.Review, t.Context, t.Evidence = nil, nil, nil
	t.Requeued = b.Revision + 1
	b.Notice = waitingForTransfer
}

const waitingForTransfer = "已保留原任务，等待执行名额"

func (b *Batch) refreshTransferNotice() {
	if b.Notice != waitingForTransfer {
		return
	}
	for _, t := range b.Tasks {
		if h := t.Handoff; b.State == "running" && t.State == "ready" && h != nil && (h.Stage == "queued" || h.Stage == "restoring") {
			return
		}
	}
	b.Notice = ""
}
