package live

import (
	"strings"
	"time"
)

// A single window command holds the draft until the adapter has resumed.
// The attempt and revision are host-only and never serialized to SQLite.
type resumeAttempt struct {
	revision int64
	receipt  chan sendOutcome
}

type sendOutcome struct {
	problem   string
	uncertain bool
}

func (r *resumeAttempt) resolve(problem string) { r.finish(sendOutcome{problem: problem}) }
func (r *resumeAttempt) finish(outcome sendOutcome) {
	if r != nil && r.receipt != nil {
		select {
		case r.receipt <- outcome:
		default:
		}
	}
}

type SendReceipt struct{ ID, Problem string }

func (s *Service) ResumeAndSend(c Command) SendReceipt {
	unsent := func(reason string) SendReceipt {
		return SendReceipt{Problem: reason + "。本次消息未发送，草稿和附件已保留。"}
	}
	if c.Action != "send" || c.Session == "" || c.Agent == "" || c.EditPath != "" || c.ReadPath != "" || strings.TrimSpace(c.Text) == "" {
		return unsent("请重新打开原会话")
	}
	if err := c.validateFiles(); err != nil {
		return unsent(err.Error())
	}
	c.entered = time.Now()
	c.attempt = &resumeAttempt{}
	if err := s.prepareNativeSend(&c); err != nil {
		return unsent(err.Error())
	}
	s.reportStage(&c, "submit")
	id, err := s.dispatch(c, nil)
	uncertain := SendReceipt{Problem: "消息提交状态待核对，请先查看原会话，勿重复发送。"}
	if err != nil {
		if existing, e := s.LookupOperation(c.ID); e != nil || existing != "" {
			return uncertain
		}
		return unsent(err.Error())
	}
	if c.attempt.receipt != nil {
		select {
		case result := <-c.attempt.receipt:
			if result.uncertain {
				return uncertain
			}
			if result.problem != "" {
				return unsent(result.problem)
			}
		case <-time.After(60 * time.Second):
			return uncertain
		}
	}
	return SendReceipt{ID: id}
}

// After this point a transport failure can mean an unknown delivery. Do not
// put such a message back in the composer as an unsent draft.
func (n *nativeTurn) submitPrompt() {
	n.attempt.resolve("")
	n.attempt = nil
}
func (a *session) markUnsent() {
	for j := range a.Items {
		if a.Items[j].ExecutionID == a.ExecutionID && a.Items[j].Role == "user" {
			a.Items[j].State = "unsent"
			a.dirty[j] = true
		}
	}
}
func (a *session) failRestore(why string) {
	a.markUnsent()
	a.accessChoice = ""
	a.clearProcessAccess()
	a.checkCancel = nil
	a.transition(a.ExecutionID, "failed")
	a.ExecutionID = ""
	a.Turn = ""
	a.State = "offline"
	a.Notice = why + "，消息未发送"
}

// OnSendStage is installed by the desktop host before opening its first window.
// The ephemeral hint carries no message content and never advances a session revision.
func OnSendStage(s *Service, emit func(string, string)) { s.sendStage = emit }

func (s *Service) reportStage(c *Command, stage string) {
	if s.sendStage != nil && c.Session != "" && c.Action == "send" {
		s.sendStage(c.ID, stage)
	}
}
