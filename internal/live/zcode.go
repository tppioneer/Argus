package live

import (
	"argus.local/desktop/internal/agent"
	"context"
	"encoding/json"
	"errors"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"slices"

	"strings"
	"sync"
	"time"
)

// ZCode uses strict NDJSON envelopes. Only the child lifecycle is shared
// with ACP. A jsonrpc property would invalidate a ZCode request.
var errZPermission = errors.New("ZCode 无法转发本次授权，未替你做出决定")

type zPeer struct {
	botTask      bool
	effort       string
	access       string
	native       bool
	desktop      bool
	beforeSwitch func(string) error
	worker       object
	hostTools    []string
	permit       func(json.RawMessage, json.RawMessage) any
	pipe         *acpClient
	event        func(zEvent) error
	ask          func(string, json.RawMessage, json.RawMessage) any
	written      func(string)
}
type zSnapshot struct {
	Messages []zMessage
	Protocol struct {
		Name    string
		Version int
	}
	Session struct {
		SessionID, Mode, Status string
		Workspace               struct{ WorkspacePath, WorkspaceKey string }
	}
	Settings struct {
		Permission struct{ Mode string }
		Model      struct {
			Current   zModel
			Available []zOption
		}
	}
	Usage struct {
		ContextWindow *struct {
			UsedTokens *int64
			MaxTokens  int64
		}
	}
	Runtime struct {
		ContextUsage *struct {
			Used *int64
			Size int64
		}
		EventSeq, StateRevision int64
		ActiveTurnID            string
	}
}

func (s *zSnapshot) active() bool {
	return s.Runtime.ActiveTurnID != "" || s.Session.Status == "running" || s.Session.Status == "waiting" || s.Session.Status == "paused"
}

type zEvent struct {
	EventID, SessionID, TurnID, Type string
	Seq                              int64
	Payload                          struct {
		Kind, Delta, Field, Response, ResultType string
		ContextWindow                            int64
		Usage                                    struct{ TotalTokens *int64 }
		ToolCallID, ToolName                     string
		Error                                    json.RawMessage
	}
}

func zLayout(path string) bool {
	if zDesktopLayout(path) {
		return true
	}
	dir := filepath.Dir(filepath.Dir(path))
	var pkg struct{ Name, Version string }
	b, e := os.ReadFile(filepath.Join(dir, "package.json"))
	return e == nil && json.Unmarshal(b, &pkg) == nil && pkg.Name == "zcode-runtime" && pkg.Version != "" && regularProgram(filepath.Join(dir, "agent", "zcode.cjs")) && filepath.Base(filepath.Dir(path)) == "bin" && filepath.Base(path) == "zcode.mjs"
}
func zCommand(ctx context.Context, path, dir string) *exec.Cmd {
	cmd := agentCommand(ctx, path, "app-server", "--stdio")
	cmd.Dir = dir
	home, _ := os.UserHomeDir()
	base := os.Getenv("ZCODE_DATA_BASE_DIR")
	if base == "" || !localPath(base) {
		base = home
		legacy := filepath.Join(home, ".argus", "zcode")
		// Keep installations with an existing Argus-only provider working.
		if !regularProgram(filepath.Join(home, ".zcode", "v2", "provider_config.json")) && regularProgram(filepath.Join(legacy, ".zcode", "v2", "provider_config.json")) {
			base = legacy
		}
	}
	cmd.Env = append(isolatedEnv("ZCODE_", "NODE_OPTIONS=", "NODE_PATH="), "ZCODE_DATA_BASE_DIR="+base)
	return cmd
}
func (p *zPeer) write(v object) error {
	p.pipe.mu.Lock()
	defer p.pipe.mu.Unlock()
	return json.NewEncoder(p.pipe.in).Encode(v)
}
func (p *zPeer) read(id string, result any) error {
	for p.pipe.out.Scan() {
		var f frame
		if json.Unmarshal(p.pipe.out.Bytes(), &f) != nil {
			return stale
		}
		if f.Method == "session/event" {
			var ev zEvent
			if json.Unmarshal(f.Params, &ev) != nil {
				return stale
			}
			if p.event != nil {
				if e := p.event(ev); e != nil {
					return e
				}
			}
			if id == "" {
				return nil
			}
			continue
		}
		if f.Method != "" {
			if len(f.ID) == 0 {
				continue
			}
			// A host cipher RPC can be incidental (e.g. MCP discovery). As in
			// ZC-01.5, decline it by ID, without parsing the credential payload,
			// acknowledging a user decision or abandoning the original call.
			if f.Method == "interaction/requestCredentialCipher" {
				if err := p.write(object{"id": f.ID, "error": object{"code": -32601, "message": "unsupported"}}); err != nil {
					return err
				}
				continue
			}
			var answer any
			if f.Method == "interaction/requestPermission" {
				if p.permit != nil {
					answer = p.permit(f.ID, f.Params)
				}
				if answer == nil {
					return errZPermission
				}
			}
			if p.ask != nil && f.Method == "interaction/requestUserInput" {
				answer = p.ask(f.Method, f.ID, f.Params)
			}
			m := object{"id": f.ID}
			if answer == nil {
				m["error"] = object{"code": -32601, "message": "unsupported"}
			} else {
				m["result"] = answer
			}
			if e := p.write(m); e != nil {
				return e
			}
			if p.written != nil {
				p.written(string(f.ID))
			}
			continue
		}
		if id == "" || string(f.ID) != string(encode(id)) {
			continue
		}
		if len(f.Error) > 0 && string(f.Error) != "null" {
			if zCredentialFailure(f.Error) {
				return errZCredential
			}
			return zNotice("ZCode 请求未完成，请核对原生会话和所选模型")
		}
		return json.Unmarshal(f.Result, result)
	}
	return io.ErrUnexpectedEOF
}

// Match only known terminal error codes. A host callback is not proof
// of a model authorization failure. Never surface free-form error text.
func zCredentialFailure(raw json.RawMessage) bool {
	var e struct {
		Code json.RawMessage
		Data json.RawMessage
	}
	if json.Unmarshal(raw, &e) != nil {
		return false
	}
	var data struct{ Code json.RawMessage }
	_ = json.Unmarshal(e.Data, &data)
	for _, v := range []json.RawMessage{e.Code, data.Code} {
		var code string
		if json.Unmarshal(v, &code) != nil {
			continue
		}
		switch code {
		case "CREDENTIAL_SECURE_STORAGE_UNAVAILABLE", "ZCODE_CREDENTIAL_DECRYPT_FAILED", "ZCODE_CREDENTIAL_STORE_CHANGED", "CREDENTIAL_CIPHER_INVALID_PAYLOAD":
			return true
		}
	}
	return false
}

func (p *zPeer) call(method string, params object, r any) error {
	id := uid()
	if e := p.write(object{"method": method, "id": id, "params": params}); e != nil {
		return e
	}
	return p.read(id, r)
}
func (p *zPeer) connect(dir, thread, expected, want string) (zSnapshot, error) {
	var snap zSnapshot
	method := "session/create"
	args := object{"workspace": object{"workspacePath": dir, "workspaceKey": digest([]byte(dir))}, "mcpServers": []string{}, "toolAllowlist": []string{"ArgusNoTools"}, "dynamicWorkflowEnabled": false, "offPeakToolEnabled": false}
	if p.desktop {
		args["workspace"] = zWorkspace(dir)
	}
	if p.native {
		args = object{"workspace": args["workspace"]}
		if p.worker != nil {
			args["mcpServers"] = []object{p.worker}
		}
	}
	if p.botTask || p.worker != nil {
		args["dynamicWorkflowEnabled"] = false
	}
	if len(p.hostTools) > 0 {
		args["toolAllowlist"] = p.hostTools
		args["dynamicWorkflowEnabled"] = false
		args["offPeakToolEnabled"] = false
		if thread == "" {
			args["mode"] = "guarded"
		}
	}
	if thread == "" {
		if !p.native {
			args["mode"] = "guarded"
		}
		if p.desktop && p.worker == nil {
			if !p.native {
				args["mode"] = "plan"
			}
			args["persistence"] = "deferred"
		}
		args["titleGenerationEnabled"] = false
	} else {
		method = "session/resume"
		args["sessionId"] = thread
	}
	if e := p.call(method, args, &snap); e != nil {
		return snap, e
	}
	if thread == "" {
		thread = snap.Session.SessionID
	}
	permission := snap.Settings.Permission.Mode
	valid := func() bool {
		if permission == "" || snap.Settings.Permission.Mode != permission || !p.native && permission != "guarded" && !p.desktop {
			return false
		}
		return snap.Protocol.Name == "ZCode Protocol" && snap.Protocol.Version == 1 && thread != "" && snap.Session.SessionID == thread && samePath(snap.Session.Workspace.WorkspacePath, dir) && snap.Runtime.ActiveTurnID == ""
	}
	if snap.active() {
		return snap, errZActive
	}
	if !valid() {
		return snap, stale
	}
	// Only create/resume includes the full registry. Mutation and subscribe
	// snapshots can deliberately contain just the current model.
	catalog := snap.Settings.Model.Available
	current := snap.Settings.Model.Current.id()
	if expected != "" && current != expected {
		return snap, errors.New("ZCode 原端模型已变化，请核对后再发送")
	}
	if p.effort != "" && !slices.ContainsFunc(catalog, func(o zOption) bool { return o.Ref.id() == want && slices.Contains(o.levels(), p.effort) }) {
		p.effort = ""
	}
	if want != "" && (want != current || p.effort != "" && snap.Settings.Model.Current.Options.ReasoningLevel != p.effort) {
		if p.beforeSwitch != nil {
			if err := p.beforeSwitch("切换模型前"); err != nil {
				return snap, err
			}
		}
		var err error
		snap, err = p.switchModel(snap, want)
		if err != nil {
			return snap, err
		}
		if !valid() {
			return snap, stale
		}
	}
	// The new mode may live only in this runtime until session/send. Change
	// it on the sending connection and verify that connection's subscription.
	if p.access != "" && p.access != permission {
		if p.beforeSwitch != nil {
			if err := p.beforeSwitch("切换权限前"); err != nil {
				return snap, err
			}
		}
		revision := snap.Runtime.StateRevision
		model := snap.Settings.Model.Current.id()
		var changed zSnapshot
		if err := p.call("session/setMode", object{"sessionId": thread, "mode": p.access, "expectedRevision": revision}, &changed); err != nil {
			if errors.Is(err, errZCredential) {
				return snap, err
			}
			return snap, errAccessReceipt
		}
		snap = changed
		permission = p.access
		if !valid() || snap.Runtime.StateRevision <= revision || snap.Settings.Model.Current.id() != model {
			return snap, errAccessReceipt
		}
	}
	// Event numbers are local to the freshly materialized runtime.
	after := snap.Runtime.EventSeq
	var sub struct {
		SessionID string
		EventSeq  int64
		Events    []zEvent
		Snapshot  *zSnapshot
	}
	e := p.call("session/subscribe", object{"sessionId": thread, "afterSeq": after, "includeSnapshot": true, "deliveryKind": "desktop-continuous"}, &sub)
	if e != nil {
		return snap, e
	}
	if sub.SessionID != thread || sub.Snapshot == nil || sub.EventSeq < after {
		return snap, stale
	}
	snap = *sub.Snapshot
	if snap.active() {
		return snap, errZActive
	}
	if p.access != "" && !valid() {
		return snap, errAccessReceipt
	}
	if !valid() {
		return snap, stale
	}
	if want != "" && (snap.Settings.Model.Current.id() != want || p.effort != "" && snap.Settings.Model.Current.Options.ReasoningLevel != p.effort) {
		return snap, errors.New("ZCode 订阅未确认目标模型或推理档位，消息未发送")
	}
	// A completed local transcript is authoritative. Ignore replay before
	// the subscription watermark, never attribute it to the new turn.
	if len(catalog) > 0 {
		snap.Settings.Model.Available = catalog
	}
	snap.Runtime.EventSeq = sub.EventSeq
	return snap, nil
}

// Verify session/setMode and session/subscribe permission snapshots on an
// isolated deferred probe session without sending prompts or running tools.
func (p *zPeer) probeAccessModes(dir string, snap zSnapshot) ([]string, string) {
	thread := snap.Session.SessionID
	initial := snap.Settings.Permission.Mode
	if snap.Protocol.Name != "ZCode Protocol" || snap.Protocol.Version != 1 || thread == "" || initial == "" || !samePath(snap.Session.Workspace.WorkspacePath, dir) {
		return nil, "无法确认 ZCode 会话权限协议，暂不支持开启完全访问（YOLO）"
	}
	switchMode := func(target string, cur zSnapshot) (zSnapshot, bool) {
		rev := cur.Runtime.StateRevision
		var changed zSnapshot
		if err := p.call("session/setMode", object{"sessionId": thread, "mode": target, "expectedRevision": rev}, &changed); err != nil {
			return cur, false
		}
		if changed.Session.SessionID != thread || changed.Settings.Permission.Mode != target || changed.Runtime.StateRevision <= rev {
			return cur, false
		}
		var sub struct {
			SessionID string
			EventSeq  int64
			Snapshot  *zSnapshot
		}
		if err := p.call("session/subscribe", object{"sessionId": thread, "afterSeq": changed.Runtime.EventSeq, "includeSnapshot": true, "deliveryKind": "desktop-continuous"}, &sub); err != nil {
			return cur, false
		}
		if sub.SessionID != thread || sub.Snapshot == nil || sub.Snapshot.Settings.Permission.Mode != target || sub.EventSeq < changed.Runtime.EventSeq {
			return cur, false
		}
		return *sub.Snapshot, true
	}
	afterYolo, ok := switchMode("yolo", snap)
	if !ok {
		return nil, "当前 ZCode 版本未确认完全访问（YOLO）权限切换，已保持原端默认权限"
	}
	restore := "build"
	if initial == "build" || initial == "guarded" || initial == "plan" {
		restore = initial
	}
	if _, ok = switchMode(restore, afterYolo); !ok {
		return nil, "当前 ZCode 版本未确认恢复默认权限，暂不支持切换权限"
	}
	return []string{"default", "build", "guarded", "plan", "yolo"}, ""
}
func inspectZ(ctx context.Context, i agent.Installation) agent.Installation {
	if zDesktopLayout(i.Path) {
		return inspectZDesktop(ctx, i)
	}
	i.Reason = "请选择 ZCode.exe 或独立包 bin/zcode.mjs 并检查 Node.js"
	_, e := exec.LookPath("node")
	if e != nil || !zLayout(i.Path) {
		return i
	}
	i.Version = cliOutput(ctx, i.Path, "--version")
	if i.Version == "" {
		return i
	}
	i.Reason = "无法核对 ZCode Protocol 1 快照和模型"
	dir, e := os.MkdirTemp("", "argus-zcode-")
	if e != nil {
		return i
	}
	defer os.RemoveAll(dir)
	cmd := zCommand(ctx, i.Path, dir)
	// The independent CLI defaults to the user's home for the session DB,
	// even with ZCODE_DATA_BASE_DIR set for its configuration.
	cmd.Env = append(cmd.Env, "ZCODE_SESSION_DB_PATH="+filepath.Join(dir, "probe.sqlite"))
	c, e := startACP(cmd)
	if e != nil {
		return i
	}
	defer c.close()
	z := zPeer{pipe: c}
	snap, e := z.connect(dir, "", "", "")
	if e != nil {
		return i
	}
	i.Protocol = "ZCode Protocol 1 · NDJSON"
	i.Tools = "独立配置 · 原生执行权限"
	catalog := snap.catalog()
	if catalog.DefaultModel == "" {
		i.MissingModel = ctx.Err() == nil
		if i.MissingModel {
			i.Reason = "ZCode 尚未配置默认模型"
		}
		return i
	}
	i.DefaultModel, i.ModelSource, i.Models = catalog.DefaultModel, catalog.ModelSource, catalog.Models
	i.Account = "当前模型 · " + i.DefaultModel
	i.Reason = "此独立包的工具清单待核验，仅提供诊断"
	if !zWorkerSupported(i.Version, false) {
		return i
	}
	i.Tools = "原生权限 · 支持任务工具"
	i.Features = agent.Features{WorkerTools: true, ModelSwitch: catalog.Features.ModelSwitch, Text: true, Stream: true, ReadOnly: true, Resume: true, Interrupt: true, Questions: true, Queue: true}
	i.AccessModes, i.AccessIssue = z.probeAccessModes(dir, snap)
	applyCapabilities(&i, catalog)
	i.Reason = ""
	return i
}

func zWorkerSupported(version string, desktop bool) bool {
	return version == "4.2.0" || desktop && version == "4.2.1"
}

var zThreadOwners sync.Map

func (s *Service) speakZ(ctx context.Context, kill context.CancelFunc, a *session, n *nativeTurn) (string, error) {
	if err := os.MkdirAll(n.root, 0700); err != nil {
		return "", err
	}
	var cmd *exec.Cmd
	workspace := n.root
	desktop := zDesktopLayout(n.program)
	personal := desktop && !n.private
	var profile zDesktop
	if desktop {
		var err error
		profile, err = zDesktopProfile(n.program)
		if err != nil {
			return "", err
		}
		if personal {
			workspace = n.cwd
			if !localPath(workspace) {
				return "", errZDirectory
			}
			if n.namespace != "" && profile.space() != n.namespace {
				return "", errZSource
			}
			if n.thread != "" {
				key := profile.space() + "/" + n.thread
				if _, busy := zThreadOwners.LoadOrStore(key, true); busy {
					return "", errZLocal
				}
				defer zThreadOwners.Delete(key)
				if err = s.checkZ(ctx, profile, "恢复原会话前", n.thread, workspace, 0, n.prior); err != nil {
					return "", err
				}
			}
			cmd = profile.command(ctx, n.root, "")
		} else {
			if n.namespace != "" {
				return "", stale
			}
			// Keep the native profile and isolate only the worker's session database.
			cmd = profile.command(ctx, n.root, "")
			private := profile
			private.base = n.root
			for j, v := range cmd.Env {
				if strings.HasPrefix(v, "ZCODE_SESSION_DB_PATH=") {
					cmd.Env[j] = "ZCODE_SESSION_DB_PATH=" + private.dbPath()
				}
			}
		}
	} else if n.namespace != "" {
		linked, space, e := linkedZ(ctx, n.program, n.root)
		if e != nil || n.thread == "" || space != n.namespace {
			return "", stale
		}
		cmd = linked
		workspace = n.cwd
	} else {
		cmd = zCommand(ctx, n.program, n.root)
	}
	if desktop || n.thread == "" || n.namespace != "" || n.nativeWorkspace {
		cmd.Dir = n.cwd
		workspace = n.cwd
	}
	if s.connection != nil {
		cmd = s.connection(ctx, n)
	} else if !zLayout(n.program) {
		return "", stale
	}
	c, e := startACP(cmd)
	if e != nil {
		return "", e
	}
	if desktop {
		defer closeZDesktop(c)
	} else {
		defer c.close()
	}
	z := zPeer{pipe: c, botTask: n.botTask, desktop: desktop, native: true, access: n.access, effort: n.effort}
	if personal && n.thread != "" {
		z.beforeSwitch = func(phase string) error {
			return s.checkZ(ctx, profile, phase, n.thread, workspace, c.proc.Process.Pid, nil)
		}
	}
	if m := n.controller; m != nil {
		z.worker = m.server()
		z.worker["isolation"] = "session"
		z.worker["alwaysLoad"] = true
		for name := range m.tools {
			z.hostTools = append(z.hostTools, "mcp__argus__"+name)
		}
	}
	if n.worker {
		if !zWorkerSupported(n.version, desktop) || n.namespace != "" {
			return "", stale
		}
		server, stop, err := s.workerEndpoint(ctx, a, n)
		if err != nil {
			return "", err
		}
		defer stop()
		server["isolation"] = "session"
		server["alwaysLoad"] = true
		z.worker = server

	}
	snap, e := z.connect(workspace, n.thread, n.expected, n.model)
	if e == nil && n.controller != nil {
		n.controller.ready.Store(true)
	}
	if e != nil {
		if personal && n.thread != "" && errors.Is(e, stale) {
			return "", errZSnapshot
		}
		return "", e
	}
	if personal && n.thread != "" {
		if e = s.checkZ(ctx, profile, "提交消息前", n.thread, workspace, c.proc.Process.Pid, n.prior); e != nil {
			return "", e
		}
	}
	n.thread = snap.Session.SessionID
	s.mu.Lock()
	if s.closed || s.broken || a.ExecutionID != n.identity {
		s.mu.Unlock()
		return "", stale
	}
	a.Provider = snap.Settings.Model.Current.ProviderID
	applySessionModels(&a.Installation, snap.catalog())
	if a.usage == nil && n.expected == n.model {
		if w := snap.Usage.ContextWindow; w != nil {
			a.setUsage(w.UsedTokens, w.MaxTokens)
		} else if u := snap.Runtime.ContextUsage; u != nil {
			// Legacy snapshots may still carry a stale projection capacity.
			size := a.Installation.ContextWindows[n.model]
			if size == 0 {
				size = u.Size
			}
			a.setUsage(u.Used, size)
		}
	}
	a.PreviousModel = nil // The native session has persisted this choice even if generation later fails.
	if a.State == "stopping" {
		s.mu.Unlock()
		return "stopped", nil
	}
	if personal {
		a.Namespace = profile.space()
		a.Profile = a.Namespace
		a.Coverage = "full"
		for j := len(a.Items) - 1; j >= 0; j-- {
			it := &a.Items[j]
			if it.ExecutionID == n.identity && it.Role == "user" {
				if it.Text != n.text {
					it.NativeTextHash = digest([]byte(strings.TrimSpace(n.text)))
					a.dirty[j] = true
				}
				break
			}
		}
	}
	a.NativeWorkspace = samePath(workspace, n.cwd)
	a.Thread = n.thread
	if a.BotOwner != "" && desktop && n.private {
		a.GroupState = "private"
	}
	a.Access = nativeAccess(snap.Settings.Permission.Mode)
	if n.access != "" {
		a.accessChoice = ""
	}
	a.NativeCursor = snap.Runtime.EventSeq
	e = s.commit(a, nil)
	s.mu.Unlock()
	if e != nil {
		return "", e
	}
	var turn, terminal, stream string
	toolNames := map[string]string{}
	z.permit = func(id, raw json.RawMessage) any {
		var q struct {
			SessionID, TurnID, ToolName, Reason, ToolCallID string
			Input                                           json.RawMessage
			Options                                         []struct {
				Kind, Name, Description string
				Response                object
			}
		}
		if json.Unmarshal(raw, &q) != nil || q.SessionID != n.thread || q.TurnID != "" && q.TurnID != turn || turn == "" || q.ToolCallID == "" {
			return nil
		}
		if n.controller != nil {
			return nil
		}
		opts := permissionPrompt("授权 "+q.ToolName, q.Reason+"\n"+permissionInput(q.Input))
		for _, o := range q.Options {
			if o.Response != nil {
				opts.add(o.Name, o.Kind+" "+o.Description, o.Response)
			}
		}
		if len(opts.replies) == 0 {
			return nil
		}
		result := s.awaitAnswer(ctx, a, n, string(id), []Question{opts.question}, true)
		if v := opts.replies[result["permission"]]; v != nil {
			return v
		}
		return nil
	}
	var body strings.Builder
	item := uid()
	z.event = func(ev zEvent) error {
		s.mu.Lock()
		defer s.mu.Unlock()
		if s.closed || s.broken || a.ExecutionID != n.identity {
			return stale
		}
		if ev.SessionID != n.thread || ev.Seq <= a.NativeCursor {
			return nil
		}
		if ev.EventID == "" || ev.Seq != a.NativeCursor+1 {
			return stale
		}
		a.NativeCursor = ev.Seq
		if ev.Type == "turn.started" && turn == "" {
			turn = ev.TurnID
		}
		if turn != "" && turn == ev.TurnID {
			switch ev.Type {
			case "session.updated":
				// Only a model step carrying its context window represents occupancy.
				// turn.completed can report totals across several model calls.
				a.setUsage(ev.Payload.Usage.TotalTokens, ev.Payload.ContextWindow)
			case "tool.updated":
				key := ev.Payload.ToolCallID
				if key != "" {
					if ev.Payload.ToolName != "" {
						toolNames[key] = ev.Payload.ToolName
					}
					label := map[string]string{"scheduled": "等待执行", "started": "执行中", "result": "已返回", "error": "执行失败"}[ev.Payload.Kind]
					if label != "" {
						a.put(Item{ID: digest(encode([]string{n.identity, key})), Role: "tool", Turn: a.Turn, State: "recorded", Text: strings.TrimSpace(toolNames[key] + " " + label)})
					}
				}
			case "part.delta", "model.streaming":
				if (ev.Payload.Field == "text" || ev.Payload.Kind == "text_delta") && ev.Payload.Delta != "" && (stream == "" || stream == ev.Type) {
					stream = ev.Type
					body.WriteString(ev.Payload.Delta)
					a.put(Item{ID: item, Role: "assistant", Text: body.String(), Turn: a.Turn, State: "streaming"})
				}
			case "turn.failed":
				if zCredentialFailure(ev.Payload.Error) {
					return errZCredential
				}
				return zNotice("ZCode 模型未完成本轮对话，请核对所选模型与原端状态。未自动重发")
			case "turn.completed":
				if ev.Payload.ResultType == "cancelled" {
					terminal = "stopped"
					break
				}
				if ev.Payload.ResultType != "success" || ev.Payload.Response == "" {
					return stale
				}
				terminal = "completed"
				reply := Item{ID: item, Native: turn, Role: "assistant", Text: ev.Payload.Response, Turn: a.Turn, State: "complete"}
				if personal && a.change() != nil {
					reply.NativeTextHash = digest([]byte(strings.TrimSpace(reply.Text)))
				}
				a.put(reply)
			}
		}
		return s.commit(a, nil)
	}
	z.ask = func(_ string, id, p json.RawMessage) any {
		var req struct {
			SessionID, TurnID, RequestID string
			Questions                    []struct {
				Header, Question string
				Options          []Option
				MultiSelect      bool
			}
		}
		decline := object{"action": "decline"}
		if json.Unmarshal(p, &req) != nil || req.SessionID != n.thread || req.TurnID != "" && req.TurnID != turn || req.RequestID == "" || len(req.Questions) == 0 {
			return decline
		}
		var qs []Question
		for _, q := range req.Questions {
			if q.MultiSelect || len(q.Options) == 0 || q.Question == "" {
				return decline
			}
			qs = append(qs, Question{ID: q.Question, Header: q.Header, Question: q.Question, Options: q.Options})
		}
		answers := s.awaitAnswer(ctx, a, n, string(id), qs, false)
		if answers == nil {
			return decline
		}
		return object{"action": "accept", "content": object{"answers": answers}}
	}
	z.written = func(key string) { s.nativeWritten(a, key) }
	done := make(chan struct{})
	defer close(done)
	go func() {
		select {
		case <-done:
			return
		case <-n.stop:
		}
		timer := time.AfterFunc(5*time.Second, kill)
		defer timer.Stop()
		z.write(object{"id": uid(), "method": "session/stop", "params": object{"sessionId": n.thread}})
		<-done
	}()
	var ack struct {
		SessionID string
		Accepted  bool
	}
	// After this point a transport failure cannot prove non-delivery.
	n.promptSent = true
	attempt := n.attempt
	n.attempt = nil
	if n.command == "goal" || n.command == "compact" {
		var reply struct {
			Response    string
			Snapshot    zSnapshot
			StartedTurn bool
			Compact     struct{ State string }
		}
		args := object{"sessionId": n.thread, "inputId": n.identity}
		body := strings.TrimSpace(strings.TrimPrefix(n.text, "/"+n.command))
		if n.command == "goal" {
			args["action"] = "show"
			if body != "" {
				args["action"] = "set"
				args["objective"] = body
			}
		} else if body != "" {
			args["instructions"] = body
		}
		e = z.call("session/"+n.command, args, &reply)
		if e != nil || reply.Snapshot.Session.SessionID != n.thread {
			attempt.finish(sendOutcome{uncertain: true})
			if e != nil {
				return "", e
			}
			return "", stale
		}
		attempt.resolve("")
		s.mu.Lock()
		if a.ExecutionID == n.identity {
			for j := len(a.Items) - 1; j >= 0; j-- {
				it := a.Items[j]
				if it.ExecutionID == n.identity && it.Role == "user" {
					it.Role = "tool"
					a.put(it)
					break
				}
			}
			if reply.Response != "" {
				a.put(Item{ID: uid(), Role: "tool", State: "recorded", Turn: a.Turn, Text: reply.Response, ExecutionID: n.identity})
			}
			if reply.Compact.State != "" {
				a.Notice = "ZCode 已受理压缩，请以原端进度为准"
				if !reply.StartedTurn && len(a.Queue) > 0 {
					a.Paused = true
				}
			}
		}
		s.mu.Unlock()
		if !reply.StartedTurn {
			return "completed", nil
		}
		ack.Accepted = true
		ack.SessionID = n.thread
	} else {
		e = z.call("session/send", object{"sessionId": n.thread, "content": n.text, "inputId": n.identity}, &ack)
	}
	if e != nil || !ack.Accepted || ack.SessionID != n.thread {
		attempt.finish(sendOutcome{uncertain: true})
		if e != nil {
			return "", e
		}
		return "", stale
	}
	attempt.resolve("")
	for terminal == "" {
		if e = z.read("", nil); e != nil {
			return "", e
		}
	}
	return terminal, nil
}
