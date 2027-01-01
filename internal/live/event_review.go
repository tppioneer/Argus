package live

import (
	"encoding/json"
	"slices"
	"strings"
)

// A platform receipt comes from an authenticated, explicitly bound lookup.
// Textual MR references alone are insufficient for automatic follow-up.
type RemoteReview struct {
	Instance, Repo, Resource, Branch, Target, Head, Ticket string
	State, Reason, Receipt                                 string
}

func reviewObservation(v EventSource, t Task, e sourceEvent, repo, target, resource string) RemoteReview {
	r := RemoteReview{Instance: v.Instance, Repo: e.Repo, Resource: e.Resource, Branch: e.Branch, Target: e.Target, Head: e.Head, State: "unknown", Reason: "交付或平台证据未核验"}
	if v.Runtime != "mcp" || t.Ticket == nil || t.Review == nil || t.Review.Delivery != "done" || t.Review.MR == "" || t.Review.Commit == "" || t.Review.Result != t.ResultID || repo == "" || target == "" || e.Repo != repo || e.Branch == "" || e.Branch != t.Branch || e.Target != target || resource == "" || resource != e.Resource || !objectID.MatchString(e.Head) {
		return r
	}
	// Require a provider-returned canonical URL/number, never parse arbitrary comments.
	if t.Review.MR != resource && !slices.Contains(e.Evidence, t.Review.MR) {
		return r
	}
	r.Ticket = t.Ticket.ID
	if !strings.EqualFold(t.Review.Commit, e.Head) {
		r.State = "history"
		r.Reason = "其他提交 · 仅记录"
		return r
	}
	r.State = "observed"
	r.Reason = "已绑定当前提交"
	switch e.Type {
	case "mr":
		switch e.Status {
		case "merged":
			r.State = "merged"
			r.Reason = "平台确认已合入"
		case "closed":
			r.State = "closed"
			r.Reason = "已关闭，未确认合入"
		default:
			r.Reason = "等待检视或合入"
		}
	case "review":
		r.Reason = "当前提交收到检视意见"
	case "check":
		switch e.Status {
		case "passed":
			r.Reason = "当前提交的检查通过"
		case "failed":
			r.Reason = "当前提交的检查失败"
		default:
			r.State = "unknown"
			r.Reason = "检查结果待核验"
		}
	default:
		r.State = "unknown"
		r.Reason = "等待平台核验"
	}
	return r
}

func readTicketTask(db dbReader, id string) (Batch, Task, error) {
	var batch, task, bot, project string
	err := db.QueryRow("SELECT batch,task,bot,project FROM bot_tickets WHERE id=?", id).Scan(&batch, &task, &bot, &project)
	if err != nil {
		return Batch{}, Task{}, err
	}
	b, err := batchFrom(db, batch)
	if err == nil && b.BotID == bot && b.ProjectID == project {
		for _, t := range b.Tasks {
			if t.ID == task && t.Ticket != nil && t.Ticket.ID == id {
				return b, t, nil
			}
		}
	}
	return Batch{}, Task{}, stale
}
func observedEvent(db dbReader, receipt string) (EventSource, sourceEvent, error) {
	var e sourceEvent
	var v EventSource
	var raw, src []byte
	err := db.QueryRow(`SELECT i.data,v.manifest FROM bot_incoming i JOIN event_sources v ON v.id=i.instance WHERE i.receipt=? AND v.removed=0`, receipt).Scan(&raw, &src)
	if err != nil || json.Unmarshal(raw, &e) != nil || json.Unmarshal(src, &v) != nil {
		return v, e, stale
	}
	return v, e, nil
}

func (s *Service) ReadDeliveryEvidence(ticket, receipt, repo, resource string) (RemoteReview, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return RemoteReview{}, unavailable
	}
	b, t, err := readTicketTask(s.db, ticket)
	if err != nil {
		return RemoteReview{}, err
	}
	v, e, err := observedEvent(s.db, receipt)
	if err != nil {
		return RemoteReview{}, err
	}
	r := reviewObservation(v, t, e, repo, b.Target, resource)
	r.Receipt = receipt
	return r, nil
}

type EventEvidence struct {
	Receipt, Instance, Resource, Repo, Type, Summary, Status, Revision, Actor, Head string
	Received                                                                        int64
}

// No raw configuration, credentials or execution commands in previews.
func (s *Service) SourceEvidence(instance string) ([]EventEvidence, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return nil, unavailable
	}
	rows, err := s.db.Query(`SELECT i.receipt,i.data,i.received FROM bot_incoming i JOIN event_sources v ON v.id=i.instance WHERE v.id=? AND v.removed=0 ORDER BY i.seq DESC LIMIT 30`, instance)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []EventEvidence{}
	for rows.Next() {
		var r EventEvidence
		var e sourceEvent
		var raw []byte
		if rows.Scan(&r.Receipt, &raw, &r.Received) != nil || json.Unmarshal(raw, &e) != nil {
			return nil, unavailable
		}
		r.Instance = instance
		r.Resource = e.Resource
		r.Repo = e.Repo
		r.Type = e.Type
		r.Head = e.Head
		r.Summary = shortToolText(e.Summary, 240)
		r.Status = e.Status
		r.Actor = e.Actor
		r.Revision = e.Revision
		out = append(out, r)
	}
	return out, rows.Err()
}
