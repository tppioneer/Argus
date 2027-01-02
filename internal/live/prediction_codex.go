package live

import (
	"context"
	"encoding/json"
	"sync/atomic"
	"time"
)

// Only the transport reads stdout. The temporary thread has no dispatch,
// approvals, transcript, parent turn timer or main-session submitted ID.
type predictionThread struct {
	id     string
	events chan frame
	usage  atomic.Pointer[predictionUsage]
}

type predictionUsage struct {
	TurnID     string
	TokenUsage struct{ Total *ThreadUsage }
}

func (t *predictionThread) receive(f frame) bool {
	if f.Method == "" {
		return false
	}
	var ref struct{ ThreadID string }
	if json.Unmarshal(f.Params, &ref) != nil || ref.ThreadID != t.id {
		return false
	}
	switch f.Method {
	case "thread/tokenUsage/updated":
		// A temporary thread has exactly one turn. Store the latest cumulative
		// snapshot separately so progress events cannot fill the response channel.
		var u predictionUsage
		if json.Unmarshal(f.Params, &u) == nil && u.TokenUsage.Total != nil {
			t.usage.Store(&u)
		}
	case "item/completed", "turn/completed", "thread/closed":
		select {
		case t.events <- f:
		default:
		} // never block the conversation
	}
	return true
}

func (l *link) predictCodex(ctx context.Context, dir, provider, model, prompt string, m *predictionAttempt) string {
	if l.predictionBlocked.Load() {
		return ""
	}
	var account, started result
	if !l.query(ctx, "account/read", object{"refreshToken": false}, &account) || account.RequiresOpenAIAuth && account.Account == nil {
		return ""
	}
	args := object{
		"cwd": dir, "model": model, "ephemeral": true, "approvalPolicy": "never", "sandbox": "read-only",
		"environments": []string{}, "isolatedDynamicTools": true, "dynamicTools": []string{},
		"baseInstructions":      "Predict a user message from the supplied conversation only. Never use tools.",
		"developerInstructions": predictionPrompt,
		"config": object{
			"thread_unload_delay_secs": 0, "project_doc_max_bytes": 0, "features.memories": false,
			"mcp_servers": object{}, "features.hooks": false, "features.plugins": false, "features.apps": false,
			"features.multi_agent": false, "features.shell_tool": false, "features.unified_exec": false,
			"web_search": "disabled",
		},
	}
	// Finish the handshake even if typing cancels the suggestion. This lets us
	// unsubscribe a late thread without ever submitting the conversation to it.
	setup, stop := context.WithTimeout(context.Background(), 5*time.Second)
	defer stop()
	if ctx.Err() != nil {
		return ""
	}
	if !l.query(setup, "thread/start", args, &started) || started.Thread.ID == "" {
		l.predictionBlocked.Store(true)
		return ""
	}
	t := &predictionThread{id: started.Thread.ID, events: make(chan frame, 16)}
	l.forecast.Store(t)
	defer l.forecast.Store(nil)
	var running result
	// Sample after unsubscribe to include usage emitted at completion.
	defer func() {
		if u := t.usage.Load(); u != nil && running.Turn.ID != "" && u.TurnID == running.Turn.ID {
			m.usage(u.TokenUsage.Total)
		}
	}()
	finished := false
	defer func() {
		cleanup, release := context.WithTimeout(context.Background(), 3*time.Second)
		defer release()
		var ack object
		if !finished && running.Turn.ID != "" {
			l.query(cleanup, "turn/interrupt", object{"threadId": t.id, "turnId": running.Turn.ID}, &ack)
		}
		if l.query(cleanup, "thread/unsubscribe", object{"threadId": t.id}, &ack) {
			for {
				select {
				case f := <-t.events:
					if f.Method == "thread/closed" {
						return
					}
				case <-cleanup.Done():
					l.predictionBlocked.Store(true)
					return
				case <-l.stopped:
					return
				}
			}
		}
		l.predictionBlocked.Store(true)
	}()
	if ctx.Err() != nil || started.Model != model || started.ModelProvider != provider || !samePath(started.Cwd, dir) || started.Sandbox.Type != "readOnly" || started.Sandbox.NetworkAccess == nil || *started.Sandbox.NetworkAccess || string(started.ApprovalPolicy) != `"never"` {
		return ""
	}
	params := object{"threadId": t.id, "input": []object{{"type": "text", "text": prompt}}}
	// Wait briefly for the receipt even after cancellation so the interrupt
	// always names the exact temporary turn.
	receipt, end := context.WithTimeout(context.Background(), 4*time.Second)
	defer end()
	if ctx.Err() != nil || !l.query(receipt, "turn/start", params, &running) || running.Turn.ID == "" {
		return ""
	}
	var answer string
	for {
		select {
		case <-ctx.Done():
			return ""
		case <-l.stopped:
			return ""
		case f := <-t.events:
			var e event
			if json.Unmarshal(f.Params, &e) != nil {
				return ""
			}
			switch f.Method {
			case "item/completed":
				if e.TurnID == running.Turn.ID && e.Item.Type == "agentMessage" {
					answer = e.Item.Text
				}
			case "turn/completed":
				if e.Turn.ID != running.Turn.ID {
					continue
				}
				finished = true
				if e.Turn.Status == "completed" {
					m.replied = true
					return answer
				}
				return ""
			case "thread/closed":
				return ""
			}
		}
	}
}

// When the foreground session is using another Agent, start one private
// App Server for this job. Its lifetime and cancellation belong only to us.
func isolatedCodex(ctx context.Context, path, dir, provider, model, prompt string, m *predictionAttempt) string {
	proc, err := startACP(codexServer(ctx, path, dir))
	if err != nil {
		return ""
	}
	defer proc.close()
	l := &link{probes: make(chan *readQuery), stopped: make(chan struct{})}
	frames := make(chan frame)
	done := make(chan struct{})
	defer close(done)
	go func() {
		defer close(frames)
		for proc.out.Scan() {
			var f frame
			if json.Unmarshal(proc.out.Bytes(), &f) != nil {
				return
			}
			select {
			case frames <- f:
			case <-done:
				return
			}
		}
	}()
	go func() {
		defer close(l.stopped)
		w := json.NewEncoder(proc.in)
		var q *readQuery
		for {
			select {
			case <-done:
				return
			case q = <-l.probes:
				if q.method == "" {
					q = nil
					continue
				}
				if w.Encode(object{"id": q.id, "method": q.method, "params": q.params}) != nil {
					return
				}
			case f, ok := <-frames:
				if !ok {
					return
				}
				if f.Method != "" {
					if len(f.ID) > 0 {
						return
					}
					if t := l.forecast.Load(); t != nil {
						t.receive(f)
					}
					continue
				}
				if q == nil || string(f.ID) != string(encode(q.id)) {
					continue
				}
				if q.method == "initialize" && w.Encode(object{"method": "initialized"}) != nil {
					return
				}
				q.response <- f
				q = nil
			}
		}
	}()
	var hello result
	if !l.query(ctx, "initialize", object{"clientInfo": object{"name": "argus", "version": "1"}, "capabilities": object{"experimentalApi": true}}, &hello) {
		return ""
	}
	return l.predictCodex(ctx, dir, provider, model, prompt, m)
}
