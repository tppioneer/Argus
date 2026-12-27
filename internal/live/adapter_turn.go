package live

import (
	"argus.local/desktop/internal/agent"
	"context"
	"encoding/json"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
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
	i.Tools = "工具关闭 · 仅附加用户指定的源码"
	if i.Features.WorkerTools {
		i.Tools = "普通会话仅指定源码 · Bot 任务专用仓库工具"
	}
	i.Reason = ""
	return i
}

type nativeTurn struct {
	private                                             bool
	prior                                               []Item
	worker, write                                       bool
	version, turn                                       string
	attempt                                             *resumeAttempt
	cwd, namespace, expected                            string
	files                                               []Attachment
	identity, thread, model, root, program, agent, text string
	attachment                                          *Change
	guide                                               chan Item
	stop                                                chan struct{}
	promptSent                                          bool
}

func (s *Service) startNative(a *session, text string, files []Attachment, attempt *resumeAttempt) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Minute)
	a.checkCancel = cancel
	n := nativeTurn{attempt: attempt, worker: a.WorkerAccess != "" && !a.shipping() && a.change() == nil, write: a.WorkerWrite, version: a.Version, turn: a.Turn,
		cwd: a.Directory, namespace: a.Namespace, files: files, identity: a.ExecutionID,
		thread: a.Thread, model: a.Model, program: a.Program, agent: a.Installation.Agent,
		root: filepath.Join(filepath.Dir(s.directory), "sessions", a.ID),
		text: text, attachment: a.attachment, guide: make(chan Item, 1), stop: make(chan struct{}),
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
	a.attachment = nil
	a.stopNative = n.stop
	s.wg.Add(1)
	go func() {
		defer s.wg.Done()
		defer cancel()
		speak := s.speakACP
		if n.agent == "zcode" {
			speak = s.speakZ
		}
		state, err := speak(ctx, cancel, a, &n)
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
				if err != nil && (strings.Contains(err.Error(), "模型") || errors.Is(err, errZBusy) || errors.Is(err, errZChanged)) {
					a.Notice = err.Error()
				}
			}
		} else if state == "stopped" {
			a.Notice = "已确认停止"
		} else {
			a.Installation.Reply = "已收到模型回复"
			a.Installation.Account = "当前会话可用"
		}
		if n.attempt != nil {
			reason := "未能恢复原线程，请核对登录、模型和原安装"
			if errors.Is(err, errZBusy) || errors.Is(err, errZChanged) {
				reason = err.Error()
			}
			a.failRestore(reason)
			s.commit(a, nil)
			n.attempt.resolve(a.Notice)
			return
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
		if len(a.Queue) > 0 && !a.Paused && a.State == "ready" {
			s.nextNative(a)
		}
	}()
}
func (s *Service) nextNative(a *session) error {
	it := a.Queue[0]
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
	s.startNative(a, withTextFiles(it.Text, files), files, nil)
	return nil
}
func (s *Service) speakACP(ctx context.Context, kill context.CancelFunc, a *session, n *nativeTurn) (string, error) {
	if err := os.MkdirAll(n.root, 0700); err != nil {
		return "", err
	}
	if s.prepareProvider != nil {
		s.prepareProvider(n.root)
	}
	var cmd *exec.Cmd
	if n.agent == "opencode-acp" && n.namespace == "" {
		var err error
		cmd, err = openPolicyCommand(ctx, n.program, n.root, n.version, n.worker)
		if err != nil {
			return "", err
		}
	}
	if n.namespace != "" {
		spec, ok := linkedAgents[n.agent]
		if !ok || n.thread == "" {
			return "", stale
		}
		linked, namespace, e := spec.command(ctx, n.program, n.root, n.cwd)
		if e != nil {
			return "", e
		}
		if namespace != n.namespace {
			return "", stale
		}
		cmd = linked
	} else if n.agent == "agy" {
		if n.worker {
			if n.write {
				return "", stale
			}
			var err error
			cmd, err = agyWorkerCommand(ctx, n.program, n.root)
			if err != nil {
				return "", agyProfileChanged
			}
		} else {
			if e := agySettings(false); e != nil {
				return "", agyProfileChanged
			}
			cmd = agyCommand(ctx, n.program, n.root)
		}
		if n.attachment != nil {
			name := filepath.Join(n.root, "source-"+uid()+filepath.Ext(n.attachment.Path))
			if e := os.WriteFile(name, []byte(n.attachment.Before), 0600); e != nil {
				return "", e
			}
			defer os.Remove(name)
			n.text += "\n本轮可申请读取用户选择的源码副本 " + name
		}
	}
	if n.agent == "dsh" && n.namespace == "" {
		if !dshBundles(n.program) {
			return "", stale
		}
		var err error
		cmd, err = dshCommand(ctx, n.program, n.root)
		if err != nil {
			return "", err
		}
	}
	if s.connection != nil {
		cmd = s.connection(ctx, n)
	}
	c, e := startACP(cmd)
	if e != nil {
		return "", e
	}
	defer c.close()
	c.forms = n.agent == "agy"
	h, e := c.initialize()
	if e != nil {
		return "", e
	}
	params := object{"cwd": n.root, "mcpServers": []object{}}
	if n.worker {
		if !h.AgentCapabilities.MCPCapabilities.HTTP {
			return "", stale
		}
		server, closeTools, err := s.workerEndpoint(ctx, a, n)
		if err != nil {
			return "", err
		}
		defer closeTools()
		params["mcpServers"] = []object{server}
	}
	if n.namespace != "" {
		if !strings.EqualFold(h.AgentInfo.Name, linkedAgents[n.agent].name) {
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
	if e = c.call(start, params, &data); e != nil {
		return "", e
	}
	if n.thread == "" {
		n.thread = data.SessionID
	}
	if n.thread == "" || data.SessionID != "" && data.SessionID != n.thread {
		return "", stale
	}
	var binding agent.Installation
	var provider string
	if n.agent == "dsh" {
		binding, provider, e = c.chooseDSH(data, n.thread, n.model)
		if e != nil {
			return "", e
		}
	} else if n.model != "" {
		if e = data.selectModel(c, n.thread, n.model); e != nil {
			return "", e
		}
	}
	s.mu.Lock()
	if s.closed || s.broken || a.ExecutionID != n.identity {
		s.mu.Unlock()
		return "", stale
	}
	a.Thread = n.thread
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
	var b strings.Builder
	item := uid()
	c.promptSent = func() { n.promptSent = true }
	c.written = func(key string) { s.nativeWritten(a, key) }
	c.event = func(method string, id, p json.RawMessage) any {
		if len(id) > 0 && n.agent == "agy" && (n.namespace == "" || method == "elicitation/create") {
			return s.nativeRequest(ctx, a, n, method, id, p)
		}
		var u struct {
			SessionID string
			Update    struct {
				SessionUpdate, ToolCallID, Status, Title string
				Content                                  struct{ Type, Text string }
			}
		}
		if method != "session/update" || json.Unmarshal(p, &u) != nil || u.SessionID != n.thread {
			return nil
		}
		s.mu.Lock()
		defer s.mu.Unlock()
		if s.closed || s.broken || a.ExecutionID != n.identity {
			return nil
		}
		switch u.Update.SessionUpdate {
		case "agent_message_chunk":
			if u.Update.Content.Type != "text" {
				return nil
			}
			b.WriteString(u.Update.Content.Text)
			a.put(Item{ID: item, Role: "assistant", Turn: a.Turn, Text: b.String(), State: "streaming"})
		case "tool_call", "tool_call_update":
			a.put(Item{ID: digest(encode([]string{a.ExecutionID, u.Update.ToolCallID})), Role: "tool", Text: strings.TrimSpace(u.Update.Title + " " + u.Update.Status), State: "recorded", Turn: a.Turn})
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
	if n.agent == "agy" && n.namespace == "" {
		c.promptSent = func() { s.mu.Lock(); a.nativeGuide = n.guide; s.mu.Unlock() }
		go func() {
			select {
			case <-done:
				return
			case it := <-n.guide:
				err := c.send(object{"id": it.ID, "method": "session/prompt", "params": object{"sessionId": n.thread, "prompt": promptParts(withTextFiles(it.Text, it.Files), it.Files, false)}})
				s.mu.Lock()
				defer s.mu.Unlock()
				if a.ExecutionID == n.identity && !s.closed && !s.broken {
					it.Files = fileLabels(it.Files)
					it.State = "recorded"
					if err != nil {
						it.State = "unconfirmed"
					}
					a.put(it)
					s.commit(a, nil)
				}
			}
		}()
	}
	var result struct{ StopReason string }
	n.submitPrompt()
	e = c.call("session/prompt", object{"sessionId": n.thread, "prompt": promptParts(n.text, n.files, false)}, &result)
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
	if result.StopReason != "end_turn" || b.Len() == 0 {
		return "", errors.New("未收到完整模型答复")
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	a.put(Item{ID: item, Role: "assistant", Turn: a.Turn, Text: b.String(), State: "complete"})
	return "completed", nil
}
