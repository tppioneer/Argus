package live

import (
	"argus.local/desktop/internal/agent"
	"context"
	"encoding/json"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"slices"
	"strings"
	"time"
)

func isolatedEnv(keys ...string) []string {
	var env []string
outer:
	for _, v := range os.Environ() {
		for _, k := range keys {
			if strings.HasPrefix(strings.ToUpper(v), k) {
				continue outer
			}
		}
		env = append(env, v)
	}
	return env
}
func cliOutput(ctx context.Context, path string, args ...string) string {
	cmd := agentCommand(ctx, path, args...)
	prepare(cmd)
	cmd.WaitDelay = time.Second
	b, e := cmd.CombinedOutput()
	if e != nil || len(b) > 65536 {
		return ""
	}
	return strings.TrimSpace(string(b))
}

func openACPCommand(ctx context.Context, path, root string) *exec.Cmd {
	cmd := agentCommand(ctx, path, "acp", "--pure", "--cwd", root)
	cmd.Dir = root
	cmd.Env = append(isolatedEnv("OPENCODE_", "XDG_CONFIG_HOME="), "XDG_CONFIG_HOME="+filepath.Join(root, "config"), "OPENCODE_DISABLE_PROJECT_CONFIG=1", "OPENCODE_DISABLE_AUTOUPDATE=1", "OPENCODE_DISABLE_DEFAULT_PLUGINS=1", "OPENCODE_DISABLE_MODELS_FETCH=1", "OPENCODE_DISABLE_CLAUDE_CODE=1", "OPENCODE_DISABLE_EXTERNAL_SKILLS=1", "OPENCODE_DISABLE_LSP_DOWNLOAD=1", `OPENCODE_CONFIG_CONTENT={"permission":{"*":"deny"},"mcp":{},"share":"disabled","autoupdate":false}`)
	return cmd
}
func inspectOpenACP(ctx context.Context, i agent.Installation) agent.Installation {
	i.Version = cliOutput(ctx, i.Path, "--version")
	i.Reason = "请安装支持 acp --pure 的 OpenCode CLI"
	if i.Version == "" || !openV2(i.Version) && !strings.Contains(cliOutput(ctx, i.Path, "acp", "--help"), "--pure") {
		return i
	}
	dir, e := os.MkdirTemp("", "argus-probe-")
	if e != nil {
		return i
	}
	defer os.RemoveAll(dir)
	cmd, e := openPolicyCommand(ctx, i.Path, dir, i.Version, false)
	if e != nil {
		i.Reason = e.Error()
		return i
	}
	h, e := probeACP(ctx, cmd)
	if e != nil || !strings.EqualFold(h.AgentInfo.Name, "OpenCode") {
		return i
	}
	i.Protocol = "ACP v1"
	i.Features = agent.Features{Image: h.AgentCapabilities.PromptCapabilities.Image, Text: true, ReadOnly: true, Queue: true, Interrupt: true, Resume: h.resume() || h.AgentCapabilities.LoadSession, Stream: true, ProjectRead: true, Propose: true, Apply: true, Verify: true}
	i.Features.ModelSwitch = i.Features.Resume
	i.Features.WorkerTools = h.AgentCapabilities.MCPCapabilities.HTTP
	i.Tools = "原生权限 · 会话内确认"
	if i.Features.WorkerTools {
		i.Tools = "原生权限 · 支持任务工具"
	}
	i.Reason = ""
	return i
}

type nativeTurn struct {
	controller *coordinator
	command    string
	effort     string
	access     string
	yolo       bool

	nativeWorkspace                                     bool
	private                                             bool
	prior                                               []Item
	botTask, worker, write                              bool
	version, turn                                       string
	attempt                                             *resumeAttempt
	cwd, namespace, expected                            string
	files                                               []Attachment
	identity, thread, model, root, program, agent, text string
	attachment                                          *Change
	guide                                               guideSlot
	trace                                               promptTrace
	stop                                                chan struct{}
	promptSent                                          bool
}

func (s *Service) startNative(a *session, text string, files []Attachment, attempt *resumeAttempt) {
	n := nativeTurn{botTask: a.TaskID != "", controller: a.coordinator, effort: a.turnPreference(), nativeWorkspace: a.NativeWorkspace, attempt: attempt, worker: a.WorkerAccess != "" && !a.shipping() && a.change() == nil, write: a.WorkerWrite, version: a.Version, turn: a.Turn,
		cwd: a.writeDir(), namespace: a.Namespace, files: files, identity: a.ExecutionID,
		thread: a.Thread, model: a.Model, program: a.Program, agent: a.Installation.Agent,
		root: filepath.Join(filepath.Dir(s.directory), "sessions", a.ID),
		text: text, attachment: a.attachment, guide: guideSlot{offer: make(chan Item, 1)}, stop: make(chan struct{}),
	}
	for j := len(a.Items) - 1; j >= 0; j-- {
		it := &a.Items[j]
		if it.ExecutionID != n.identity || it.Role != "user" {
			continue
		}
		for _, r := range it.References {
			if r.Kind == "command" && r.Scope == "原生" {
				n.command = r.Name
			}
		}
		if len(it.References) > 0 && text != it.Text {
			it.NativeTextHash = digest([]byte(strings.TrimSpace(text)))
			a.dirty[j] = true
		}
		break
	}
	ordinary := !a.Planner && a.TaskID == "" && a.BatchID == "" && a.WorkerAccess == "" && a.coordinator == nil && !a.shipping() && a.change() == nil
	ctx, cancel := n.trace.turnContext(n.agent == "agy" && ordinary)
	a.checkCancel = cancel
	if ordinary && allowsAccess(a.Installation, a.accessChoice) {
		n.access = a.accessChoice
	}
	if n.agent == "zcode" {
		n.private = a.Planner || a.TaskID != "" || a.BatchID != "" || a.Isolated || a.WorkerAccess != "" || a.Workspace != "" || a.Thread != "" && a.Namespace == ""
		if !n.private && n.thread != "" {
			n.prior = dialogue(a.Items)
			if l := len(n.prior); l > 0 && n.prior[l-1].ExecutionID == n.identity {
				n.prior = n.prior[:l-1]
			}
		}
	}
	if a.Thread != "" {
		n.expected = a.Model
		if a.PreviousModel != nil {
			n.expected = a.PreviousModel.Model
		}
	}
	if m := n.controller; m != nil && m.analysis {
		n.text += "\nReturn JSON only matching this schema: " + string(encode(summarySchema()))
	} else if m != nil {
		p := object{}
		m.instructions(p)
		n.text = p["baseInstructions"].(string) + "\n" + p["developerInstructions"].(string) + "\n" + n.text
		if m.report != nil {
			n.text += "\nReturn JSON only, matching this schema: " + string(encode(goalSchema()))
		}
	}
	a.attachment = nil
	a.stopNative = n.stop
	s.wg.Add(1)
	go func() {
		defer s.wg.Done()
		defer cancel()
		speak := channelFor(n.agent).sessions.speak
		if m := n.controller; m != nil {
			defer s.controllerCleanup(a, m)()
		}
		state, err := n.runController(ctx, func() (string, error) {
			if speak == nil {
				return "", unavailable
			}
			return speak(s, ctx, cancel, a, &n)
		})
		s.mu.Lock()
		defer s.mu.Unlock()
		if s.closed || s.broken || a.ExecutionID != n.identity {
			return
		}
		a.checkCancel = nil
		a.nativeGuide = nil
		a.expireRequests()
		a.pendingAnswer = nil
		a.NativeRequest = ""
		a.stopNative = nil
		if n.agent == "agy" {
			state, err = a.finishAgy(ctx, &n, state, err)
		}
		if err != nil || state == "" {
			state = "failed"
			if n.agent == "agy" {
				a.Notice = agyTurnNotice(ctx, err, n.namespace != "") + "未自动重发。"
				if n.namespace == "" && s.catalog != nil {
					s.catalog.Invalidate(a.Installation)
				}
			} else {
				a.Notice = "未取得完整回执，请核对本机登录、模型和会话。未自动重发。"
				var rpc *rpcFailure
				if errors.As(err, &rpc) {
					a.Notice = rpc.Error()
				}
				if err != nil && (strings.Contains(err.Error(), "模型") || errors.Is(err, errZPermission) || isZNotice(err)) {
					a.Notice = err.Error()
				}
			}
		} else if state == "stopped" {
			a.Notice = "已确认停止"
		} else {
			a.Installation.Reply = "已收到模型回复"
			a.Installation.Account = "当前会话可用"
		}
		if errors.Is(err, errGroupChild) || errors.Is(err, errEffortReceipt) {
			a.Notice = err.Error()
		}
		if errors.Is(err, errAccessReceipt) {
			a.accessChoice = ""
			a.Access = nil
			a.Notice = errAccessReceipt.Error()
		}
		if n.attempt != nil {
			reason := "未能恢复原线程，请核对登录、模型和原安装"
			if isZNotice(err) || errors.Is(err, errAccessReceipt) || errors.Is(err, errEffortReceipt) {
				reason = err.Error()
			}
			a.failRestore(reason)
			s.commit(a, nil)
			n.attempt.resolve(reason) // ResumeAndSend adds the draft and delivery status.
			return
		}
		// A refused restore or pre-send ownership check must not extend
		// the local transcript used to verify the next ZCode continuation.
		if n.agent == "zcode" && err != nil && !n.promptSent {
			a.markUnsent()
		}
		if x := a.change(); x != nil && x.State == "planning" {
			if state == "completed" {
				a.finishSelection(state)
				a.proposal(x)
				s.commit(a, nil)
				return
			}
			x.State = "not_applied"
		}
		sourceTurn := a.Turn
		a.transition(a.ExecutionID, state)
		a.ExecutionID = ""
		a.Turn = ""
		a.State = "ready"
		if n.agent == "dsh" && n.promptSent && state == "failed" {
			a.PendingNative = true
			a.State = "offline"
			a.Notice = "DSH 原生队列待核实。保留历史，未重新派发。"
		}
		if state != "completed" {
			a.Paused = len(a.Queue) > 0
		}
		if s.commit(a, nil) != nil {
			return
		}
		s.offerPrediction(a, sourceTurn)
		if len(a.Queue) > 0 && !a.Paused && a.State == "ready" {
			s.nextNative(a)
		}
	}()
}
func (s *Service) nextNative(a *session) error {
	if err := a.checkIsolation(); err != nil {
		a.Paused = true
		a.Notice = err.Error()
		return s.commit(a, nil)
	}
	it := a.Queue[0]
	if !a.validRefs(it.References) {
		a.Paused = true
		a.Notice = refsChanged.Error()
		return s.commit(a, nil)
	}
	a.Queue = a.Queue[1:]
	a.Paused = false
	a.ExecutionID = it.ExecutionID
	a.Turn = uid()
	a.State = "running"
	a.Notice = ""
	it.Turn = a.Turn
	it.State = "complete"
	files := it.Files
	it.Files = fileLabels(files)
	a.put(it)
	if e := s.commit(a, nil); e != nil {
		return e
	}
	s.startNative(a, withTextFiles(referenceText(it.Text, it.References), files), files, nil)
	return nil
}
func (s *Service) speakACP(ctx context.Context, kill context.CancelFunc, a *session, n *nativeTurn) (string, error) {
	if err := os.MkdirAll(n.root, 0700); err != nil {
		return "", err
	}
	if s.prepareProvider != nil {
		s.prepareProvider(n.root)
	}
	// Execution keeps the native profile. Discovery and prompt-free probes
	// may use temporary environments, never a replacement permission policy.
	newOpenThread := n.thread == ""
	spec := channelFor(n.agent).link
	if spec.command == nil {
		return "", stale
	}
	var cmd *exec.Cmd
	var space string
	var e error
	if n.controller != nil {
		cmd, e = n.controller.command(ctx, n)
	} else {
		cmd, space, e = spec.command(ctx, n.program, n.root, n.cwd)
	}
	if e != nil {
		return "", e
	}
	if n.namespace != "" && (n.thread == "" || space != n.namespace) {
		return "", stale
	}
	cmd.Dir = n.cwd
	if n.controller == nil && s.prepareProvider != nil && n.agent == "opencode-acp" {
		cmd.Env = append(isolatedEnv("XDG_CONFIG_HOME="), "XDG_CONFIG_HOME="+filepath.Join(n.root, "config"))
	}
	if n.botTask {
		if err := restrictDelegation(cmd, n); err != nil {
			return "", err
		}
	}
	if n.agent == "agy" && n.attachment != nil {
		name := filepath.Join(n.root, "source-"+uid()+filepath.Ext(n.attachment.Path))
		if e := os.WriteFile(name, []byte(n.attachment.Before), 0600); e != nil {
			return "", e
		}
		defer os.Remove(name)
		n.text += "\n用户选择的源码 " + n.attachment.Path + "（本次附带副本 " + name + "）"
	}
	var access *SessionAccess
	if n.controller == nil && n.agent == "dsh" {
		access, e = dshAccess(ctx, cmd, n.program, n.access)
		if e != nil {
			return "", e
		}
	}
	if n.agent == "agy" && n.access == "yolo" {
		if n.worker || n.controller != nil {
			return "", errAccessReceipt
		}
		access, e = agyYOLOAccess(ctx, cmd, n.program, s.connection != nil)
		if e != nil {
			return "", e
		}
		n.yolo = true
	}
	if s.connection != nil {
		cmd = s.connection(ctx, n)
	}
	if n.botTask && n.agent == "opencode-acp" && newOpenThread {
		n.thread, e = s.prepareOpenGroup(ctx, a)
		if e != nil {
			return "", e
		}
	}
	c, e := startACP(cmd)
	if e != nil {
		return "", e
	}
	c.forms = n.agent == "agy"
	if n.agent == "agy" {
		defer n.trace.closeACP(ctx, c)
	} else {
		defer c.close()
	}
	h, e := c.initialize()
	if e != nil {
		return "", e
	}
	params := object{"cwd": n.cwd, "mcpServers": []object{}}
	if m := n.controller; m != nil {
		if !h.AgentCapabilities.MCPCapabilities.HTTP || !strings.EqualFold(h.AgentInfo.Name, spec.name) {
			return "", stale
		}
		params["mcpServers"] = []object{m.server()}
	}
	if n.worker && h.AgentCapabilities.MCPCapabilities.HTTP {
		server, closeTools, err := s.workerEndpoint(ctx, a, n)
		if err != nil {
			return "", err
		}
		defer closeTools()
		params["mcpServers"] = []object{server}
	}
	if n.namespace != "" {
		if !strings.EqualFold(h.AgentInfo.Name, spec.name) {
			return "", stale
		}
		params["cwd"] = n.cwd
	}
	start := "session/new"
	if n.thread != "" {
		params["sessionId"] = n.thread
		if h.resume() {
			start = "session/resume"
		} else if h.AgentCapabilities.LoadSession {
			start = "session/load"
		} else {
			return "", stale
		}
	}
	var data acpSession
	var initialID string
	var commands []inputCommand
	if !n.worker && (n.agent == "opencode-acp" || n.agent == "agy") {
		c.onCommands = func(id string, rows []inputCommand) {
			if n.thread == "" {
				initialID, commands = id, rows
				return
			}
			if id == n.thread {
				s.mu.Lock()
				if a.ExecutionID == n.identity {
					a.inputCommands = rows
				}
				s.mu.Unlock()
			}
		}
	}
	if e = c.call(start, params, &data); e != nil {
		return "", e
	}
	if n.thread == "" {
		n.thread = data.SessionID
	}
	if n.thread == "" || data.SessionID != "" && data.SessionID != n.thread {
		return "", stale
	}
	if n.controller != nil {
		n.controller.ready.Store(true)
	}
	if n.access != "" && !strings.EqualFold(h.AgentInfo.Name, spec.name) {
		return "", errAccessReceipt
	}
	var binding agent.Installation
	var provider string
	if n.agent == "dsh" {
		binding, provider, e = c.chooseDSH(&data, n.thread, n.model)
		if e != nil {
			return "", e
		}
	} else if n.model != "" {
		if e = data.selectModel(c, n.thread, n.model); e != nil {
			return "", e
		}
	}
	if e = data.selectEffort(c, n.thread, n.effort); e != nil {
		return "", e
	}
	switch n.agent {
	case "agy":
		if n.access != "yolo" {
			access, e = data.applyAgy(c, n.thread, n.access)
			if e != nil {
				return "", e
			}
		}
	case "opencode-acp":
		access = openAccess(n.access)
	}
	if access == nil {
		access = data.access()
	}
	s.mu.Lock()
	if s.closed || s.broken || a.ExecutionID != n.identity {
		s.mu.Unlock()
		return "", stale
	}
	a.Thread = n.thread
	if initialID != "" && initialID == n.thread {
		a.inputCommands = commands
	}
	if n.agent == "opencode-acp" && a.Namespace == "" && a.RenameSpace == "" && newOpenThread {
		a.RenameSpace = space
	}
	a.Access = access
	setLevels(&a.Installation, n.model, data.effort().levels)
	if n.agent == "agy" {
		hadYolo := slices.Contains(a.Installation.AccessModes, "yolo")
		_, _, modes := data.agyModes()
		if hadYolo && !slices.Contains(modes, "yolo") {
			modes = append(modes, "yolo")
		}
		a.Installation.AccessModes = modes
		a.Installation.Features.SessionAccess = len(modes) > 1 || hadYolo
	}
	if binding.SessionModels {
		a.Provider = provider
		applySessionModels(&a.Installation, binding)
		a.PreviousModel = nil
	}
	if a.State == "stopping" {
		s.mu.Unlock()
		return "stopped", nil
	}
	e = s.commit(a, nil)
	s.mu.Unlock()
	if e != nil {
		return "", e
	}
	var reply acpText
	tools := acpTools{}
	c.promptSent = func() { n.promptSent = true }
	c.written = func(key string) { s.nativeWritten(a, key) }
	c.event = func(method string, id, p json.RawMessage) any {
		if len(id) > 0 && (method == "session/request_permission" || method == "elicitation/create") {
			if n.controller != nil {
				return nil
			}
			var ref struct{ SessionID string }
			if json.Unmarshal(p, &ref) == nil && ref.SessionID == n.thread {
				s.mu.Lock()
				if !s.closed && !s.broken && a.ExecutionID == n.identity {
					reply.finish(a)
				}
				s.mu.Unlock()
			}
			reply := s.nativeRequest(ctx, a, n, method, id, p)
			if n.agent == "agy" && reply != nil {
				n.trace.progress("answer")
			}
			if reply == nil && method == "session/request_permission" {
				s.mu.Lock()
				if !s.closed && !s.broken && a.ExecutionID == n.identity {
					a.Notice = "此原生授权请求无法在当前连接转发，未替你选择"
					s.commit(a, nil)
				}
				s.mu.Unlock()
			}
			return reply
		}
		var u struct {
			SessionID string
			Update    struct {
				SessionUpdate, ToolCallID, Status, Title, MessageID string
				Used                                                *int64
				Size                                                int64
				acpSession
				Content struct{ Type, Text string }
			}
		}
		if method != "session/update" || json.Unmarshal(p, &u) != nil || u.SessionID != n.thread {
			return nil
		}
		if n.agent == "agy" {
			switch u.Update.SessionUpdate {
			case "agent_message_chunk", "agent_thought_chunk":
				if u.Update.Content.Type == "text" && u.Update.Content.Text != "" {
					n.trace.progress(u.Update.SessionUpdate)
				}
			case "tool_call", "tool_call_update":
				if u.Update.ToolCallID != "" {
					n.trace.progress(u.Update.SessionUpdate)
				}
			}
		}
		s.mu.Lock()
		defer s.mu.Unlock()
		if s.closed || s.broken || a.ExecutionID != n.identity {
			return nil
		}
		switch u.Update.SessionUpdate {
		case "usage_update":
			if !a.setUsage(u.Update.Used, u.Update.Size) {
				return nil
			}
		case "config_option_update":
			_, current, _ := u.Update.model()
			_, expected, _ := data.model()
			if current == "" || current != expected {
				return nil
			}
			setLevels(&a.Installation, n.model, u.Update.effort().levels)
		case "agent_message_chunk":
			if u.Update.Content.Type != "text" {
				return nil
			}
			reply.append(a, u.Update.MessageID, u.Update.Content.Text)
		case "tool_call", "tool_call_update":
			tool, first := tools.update(u.Update.ToolCallID, u.Update.Title, u.Update.Status)
			if first {
				reply.finish(a)
			}
			tool.Turn = a.Turn
			a.put(*tool)
		default:
			return nil
		}
		a.NativeCursor++
		if s.commit(a, nil) != nil {
			kill()
		}
		return nil
	}
	done := make(chan struct{})
	defer close(done)
	go func() {
		select {
		case <-done:
			return
		case <-n.stop:
		}
		timeout := time.AfterFunc(4*time.Second, kill)
		defer timeout.Stop()
		c.cancel(n.thread)
		<-done
	}()
	var result struct{ StopReason string }
	n.submitPrompt()
	params = object{"sessionId": n.thread, "prompt": promptParts(n.text, n.files, false)}
	if n.agent == "agy" {
		result.StopReason, e = s.agyPrompts(ctx, c, a, n, params)
	} else {
		e = c.call("session/prompt", params, &result)
	}
	if e != nil {
		return "", e
	}
	// This process is per turn. Flush DSH's durable log before c.close
	// terminates the child or a queued turn resumes the same session.
	if n.agent == "dsh" && declares(h.AgentCapabilities.SessionCapabilities.Close) {
		if e = c.call("session/close", object{"sessionId": n.thread}, nil); e != nil {
			return "", e
		}
	}
	if result.StopReason == "cancelled" {
		return "stopped", nil
	}
	if n.agent == "agy" && result.StopReason == "end_turn" && reply.count == 0 {
		return "", errAgyEmpty
	}
	if result.StopReason != "end_turn" || reply.count == 0 {
		return "", errors.New("未收到完整模型答复")
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	reply.finish(a)
	if reply.count > 1 {
		s.eventLog("acp.turn segments=%d order=%s", reply.count, acpOrder(a.Items, nil))
	}
	return "completed", nil
}
