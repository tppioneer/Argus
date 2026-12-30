package live

import (
	"context"
	"encoding/json"
	"errors"
	"time"
)

// Access is the last observation, never an instruction for a future connection.
// Only summarize policy fields. Do not persist a native configuration or token.
type SessionAccess struct {
	Sandbox, Approval, Native string
	Source                    string `json:",omitempty"`
}

func (p *SessionAccess) full() bool {
	return p != nil && p.Sandbox == "dangerFullAccess" && p.Approval == "never"
}

func observedAccess(sandbox string, approval json.RawMessage) *SessionAccess {
	var mode string
	if json.Unmarshal(approval, &mode) != nil {
		var custom struct{ Granular json.RawMessage }
		if json.Unmarshal(approval, &custom) == nil && len(custom.Granular) > 0 {
			mode = "granular"
		}
	}
	if sandbox == "" || mode == "" {
		return nil
	}
	return &SessionAccess{Sandbox: sandbox, Approval: mode}
}

func nativeAccess(mode string) *SessionAccess {
	if mode == "" || len(mode) > 64 {
		return nil
	}
	return &SessionAccess{Native: mode}
}

func (data acpSession) access() *SessionAccess {
	for _, opt := range data.ConfigOptions {
		switch opt.ID {
		case "permission", "permissions", "permission_mode", "approval_policy", "permissionMode":
			var value string
			if json.Unmarshal(opt.CurrentValue, &value) == nil {
				return nativeAccess(value)
			}
		}
	}
	return nil
}

type permissionProfile struct{ ID string }

type threadPolicy struct {
	ActivePermissionProfile *permissionProfile
	SandboxPolicy           object
	ApprovalPolicy          json.RawMessage
}

func (p threadPolicy) summary() *SessionAccess {
	kind, _ := p.SandboxPolicy["type"].(string)
	return observedAccess(kind, p.ApprovalPolicy)
}

func (a *session) accessEvent(raw json.RawMessage) (action, bool, string) {
	var event struct {
		ThreadID       string
		ThreadSettings threadPolicy
	}
	if a.restrictedContext() || a.Thread == "" || json.Unmarshal(raw, &event) != nil || event.ThreadID != a.Thread {
		return action{}, false, ""
	}
	p := event.ThreadSettings
	if a.link != nil && a.link.accessReply != nil {
		select {
		case a.link.accessReply <- p:
		default:
		}
	}
	next := p.summary()
	if next == nil || a.Access != nil && *next == *a.Access {
		return action{}, false, ""
	}
	a.Access = next
	return action{}, true, ""
}

// config/read may return null even when the project has an effective policy.
// Ask the same server for the resolved defaults without starting a model turn.
func (l *link) defaultPolicy(ctx context.Context, dir, thread string) (threadPolicy, bool) {
	var r struct {
		Thread                  struct{ ID string }
		Cwd                     string
		Sandbox                 object
		ApprovalPolicy          json.RawMessage
		ActivePermissionProfile *permissionProfile
	}
	if !l.query(ctx, "thread/start", object{"ephemeral": true, "cwd": dir}, &r) || r.Thread.ID == "" || r.Thread.ID == thread {
		return threadPolicy{}, false
	}
	var reply struct{ Status string }
	ok := l.query(ctx, "thread/unsubscribe", object{"threadId": r.Thread.ID}, &reply)
	p := threadPolicy{ActivePermissionProfile: r.ActivePermissionProfile, SandboxPolicy: r.Sandbox, ApprovalPolicy: r.ApprovalPolicy}
	return p, ok && reply.Status == "unsubscribed" && samePath(dir, r.Cwd) && p.summary() != nil
}

// SetSessionAccess changes only an idle conversation. Codex reports its
// effective policy via a notification. Other adapters start a process per turn.
func (s *Service) SetSessionAccess(id string, seq int64, mode string) error {
	s.mu.Lock()
	a := s.sessions[id]
	if s.closed || s.broken || a == nil || a.seq != seq || a.Thread == "" || a.State != "ready" ||
		a.restrictedContext() || a.TaskID != "" || a.BatchID != "" || a.Archived || a.Detached || a.archiving || a.checking ||
		a.shipping() || a.unconfirmed() || a.PendingNative || a.waiting() || a.ExecutionID != "" || len(a.Queue) > 0 ||
		a.WorkerAccess != "" || !allowsAccess(a.Installation, mode) {
		s.mu.Unlock()
		return stale
	}
	if a.Installation.Agent != "codex" {
		// A fresh native process is created for each turn. A queued choice is
		// never a receipt and is deliberately absent from the persisted Session.
		a.accessChoice = mode
		if mode == "native" || mode == "default" && a.Installation.Agent != "agy" {
			a.accessChoice = ""
		}
		if a.Installation.Agent == "opencode-acp" {
			a.Access = openAccess(a.accessChoice)
		} else if a.Installation.Agent == "dsh" || a.Installation.Agent == "opencode" || a.Installation.Agent == "agy" && (mode == "yolo" || a.Access != nil && a.Access.Source == "cli") {
			a.Access = nil
		}
		err := s.commit(a, nil)
		s.mu.Unlock()
		return err
	}
	if a.link == nil {
		s.mu.Unlock()
		return stale
	}
	l, thread, dir := a.link, a.Thread, a.protocolDirectory()
	replies := make(chan threadPolicy, 1)
	l.accessReply = replies
	a.checking = true
	s.mu.Unlock()
	defer func() {
		s.mu.Lock()
		l.accessReply = nil
		a.checking = false
		s.mu.Unlock()
	}()

	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	want := threadPolicy{SandboxPolicy: object{"type": "dangerFullAccess"}, ApprovalPolicy: encode("never")}
	if mode == "default" {
		var ok bool
		want, ok = l.defaultPolicy(ctx, dir, thread)
		if !ok {
			return errors.New("未能核实项目默认权限，未更改当前权限")
		}
	}
	params := object{"threadId": thread, "approvalPolicy": want.ApprovalPolicy}
	// Keep named profiles intact, including restrictions not represented by the legacy sandbox.
	if profile := want.ActivePermissionProfile; profile != nil && profile.ID != "" {
		params["permissions"] = profile.ID
	} else {
		params["sandboxPolicy"] = want.SandboxPolicy
	}
	var ack struct{}
	ok := l.query(ctx, "thread/settings/update", params, &ack)
	var got threadPolicy
	if ok {
		select {
		case got = <-replies:
		case <-l.stopped:
		case <-ctx.Done():
		}
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken || a.link != l || a.Thread != thread {
		return stale
	}
	actual, requested := got.summary(), want.summary()
	if actual == nil {
		a.disconnect("未收到有效的权限确认，请恢复连接核对实际权限")
		if err := s.commit(a, nil); err != nil {
			return err
		}
		return errors.New(a.Notice)
	}
	if a.Access == nil || *a.Access != *requested || *actual != *requested ||
		want.ActivePermissionProfile != nil && (got.ActivePermissionProfile == nil || got.ActivePermissionProfile.ID != want.ActivePermissionProfile.ID) {
		return errors.New("Codex 返回的权限与选择不同，请核对当前策略")
	}
	return nil
}
