package live

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"strconv"
	"strings"
	"time"
)

// Admission and the first terminal receipt are serialized by Service.mu.
// The durable copy contains labels only. Attachment bytes go to the writer.
type guideSlot struct {
	offer chan Item
	item  Item
	sent  time.Time
}
type promptReceipt struct {
	Request                     int
	Stage, Reason               string
	ElapsedMs                   int64
	TotalMs                     int64  `json:",omitempty"`
	FirstTextMs, LastTextMs     *int64 `json:",omitempty"`
	LastActivityMs              int64  `json:",omitempty"`
	TextChunks, ToolEvents      int    `json:",omitempty"`
	StopReason, Source, Process string `json:",omitempty"`
	ExitCode                    *int   `json:",omitempty"`
}
type promptTrace struct {
	started, submitted time.Time
	idle               *time.Timer
	main, guide        promptReceipt
	exit               *int
}

type agyStop string

func (e agyStop) Error() string { return string(e) }

var errAgyCancel = errors.New("原端取消")
var errAgyEmpty = errors.New("原端空回复")
var errAgyGuide = errors.New("引导未确认")

func agyReason(e error) string {
	var rpc *rpcFailure
	var stop agyStop
	switch {
	case errors.As(e, &stop):
		return string(stop)
	case errors.Is(e, errAgyIdle):
		return "idle_timeout"
	case errors.Is(e, context.Canceled):
		return "local_cancel"
	case errors.Is(e, context.DeadlineExceeded):
		return "timeout"
	case errors.Is(e, errAgyCancel):
		return "cancelled"
	case errors.Is(e, errAgyEmpty):
		return "empty"
	case errors.Is(e, errAgyGuide):
		return "guide"
	case errors.Is(e, io.ErrUnexpectedEOF):
		return "exit"
	case agyNeedsAuth(e):
		return "auth"
	case errors.As(e, &rpc):
		msg := strings.ToLower(rpc.Message)
		if rpc.Code == 403 {
			return "auth"
		}
		for _, term := range []string{"timeout", "deadline", "network", "tls", "connection", "dns", "unavailable"} {
			if strings.Contains(msg, term) {
				return "network"
			}
		}
		return "rpc"
	}
	return "protocol"
}

func (s *Service) agyPrompts(ctx context.Context, c *acpClient, a *session, n *nativeTurn, params object) (string, error) {
	t := &n.trace
	start := time.Now()
	t.submitted = start
	c.serial++
	t.main.Request, t.main.Stage = c.serial, "submit"
	if err := c.send(object{"id": c.serial, "method": "session/prompt", "params": params}); err != nil {
		return "", err
	}
	n.promptSent = true
	t.main.Stage = "waiting"
	t.progress("submit")
	done := make(chan struct{})
	defer close(done)
	if n.namespace == "" {
		s.mu.Lock()
		if a.ExecutionID == n.identity && a.State == "running" {
			a.nativeGuide = &n.guide
		}
		s.mu.Unlock()
		id := c.serial + 1
		go func() {
			select {
			case <-done:
				return
			case it := <-n.guide.offer:
				parts := promptParts(withTextFiles(it.Text, it.Files), it.Files, false)
				if c.send(object{"id": id, "method": "session/prompt", "params": object{"sessionId": n.thread, "prompt": parts}}) != nil {
					// A failed pipe can never deliver an independent receipt.
					c.proc.Process.Kill()
				}
			}
		}()
	}
	var primary, secondary error
	err := c.readReplies(func(id string, raw json.RawMessage, rpc *rpcFailure) (bool, error) {
		s.mu.Lock()
		defer s.mu.Unlock()
		if s.closed || s.broken || a.ExecutionID != n.identity {
			return true, stale
		}
		guiding := n.guide.item.ID != ""
		rec, problem, since := &t.main, &primary, start
		switch id {
		case strconv.Itoa(c.serial):
			a.nativeGuide = nil
		case strconv.Itoa(c.serial + 1):
			if !guiding {
				return false, nil
			}
			rec, problem, since = &t.guide, &secondary, n.guide.sent
			rec.Request = c.serial + 1
		default:
			return false, nil
		}
		if rec.Stage == "receipt" {
			return false, nil
		}
		rec.ElapsedMs = time.Since(since).Milliseconds()
		rec.Stage = "receipt"
		rec.Source = "remote"
		var reply struct{ StopReason string }
		switch {
		case rpc != nil:
			*problem = rpc
		case json.Unmarshal(raw, &reply) != nil || reply.StopReason == "":
			*problem = errors.New("invalid ACP receipt")
		default:
			switch reply.StopReason {
			case "end_turn":
				rec.Reason = "end_turn"
			case "cancelled":
				*problem = errAgyCancel
			case "max_tokens", "max_turn_requests", "refusal":
				*problem = agyStop(reply.StopReason)
			default:
				reply.StopReason = "other"
				*problem = agyStop("other")
			}
			rec.StopReason = reply.StopReason
		}
		if *problem != nil {
			rec.Reason = agyReason(*problem)
		}
		if rec == &t.guide {
			it := n.guide.item
			it.State = "recorded"
			if *problem != nil {
				it.State = "unconfirmed"
			}
			a.put(it)
			if e := s.commit(a, nil); e != nil {
				return true, e
			}
		}
		return t.main.Stage == "receipt" && (!guiding || t.guide.Stage == "receipt"), nil
	})
	if err != nil {
		s.mu.Lock()
		if a.nativeGuide == &n.guide {
			a.nativeGuide = nil
		}
		s.mu.Unlock()
		return "", err
	}
	if ctx.Err() != nil {
		return "", ctx.Err()
	}
	if t.guide.Stage == "receipt" {
		if secondary != nil {
			return "", errAgyGuide
		}
		// A replacement prompt may cancel the previous request.
		if errors.Is(primary, errAgyCancel) {
			primary = nil
		}
	}
	return "end_turn", primary
}

func (a *session) finishAgy(ctx context.Context, n *nativeTurn, state string, e error) (string, error) {
	t := &n.trace
	start := t.started
	if t.main.TotalMs == 0 {
		t.main.TotalMs = time.Since(start).Milliseconds()
	}
	if t.main.Stage == "" {
		t.main.Stage = "connect"
	}
	if a.State == "stopping" {
		state, e = "stopped", nil
		t.main.Source = "user_stop"
	} else if ctx.Err() != nil && (t.main.Stage != "receipt" || e != nil) {
		e = context.Cause(ctx)
		t.main.Source = "local"
	} else if t.main.Source == "" {
		t.main.Source = "transport"
	}
	for j := len(a.Items) - 1; j >= 0; j-- {
		it := &a.Items[j]
		if it.ExecutionID != n.identity {
			continue
		}
		if it.Role == "assistant" && it.State == "streaming" {
			it.State = "partial"
			a.dirty[j] = true
			continue
		}
		if it.Role != "user" && it.Role != "guide" {
			continue
		}
		r, at := t.main, t.submitted
		if at.IsZero() {
			at = start
		}
		if it.Role == "guide" {
			r, at = t.guide, n.guide.sent
			r.Request = t.main.Request + 1
			if r.Stage == "" {
				r.Stage = "waiting"
			}
			if it.State == "sending" {
				it.State = "unconfirmed"
			}
		}
		if r.Stage != "receipt" || r.Reason == "end_turn" && errors.Is(e, errAgyEmpty) {
			if r.Stage != "receipt" {
				r.ElapsedMs = max(0, r.TotalMs-at.Sub(start).Milliseconds())
				if it.Role == "guide" {
					r.ElapsedMs = time.Since(at).Milliseconds()
				}
			}
			if state == "stopped" {
				r.Reason = "stopped"
			} else {
				r.Reason = agyReason(e)
			}
			if r.Reason == "exit" {
				r.ExitCode = t.exit
			}
		}
		it.ACPReceipt = &r
		a.dirty[j] = true
		if it.Role == "user" {
			break
		}
	}
	return state, e
}
