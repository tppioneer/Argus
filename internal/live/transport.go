package live

import (
	"bufio"
	"context"
	"encoding/json"
	"os"
	"os/exec"
	"path/filepath"

	"sync/atomic"
	"time"
)

type frame struct {
	ID                    json.RawMessage
	Method                string
	Params, Result, Error json.RawMessage
}
type link struct {
	forecast          atomic.Pointer[predictionThread]
	predictionBlocked atomic.Bool
	accessReply       chan threadPolicy
	submitted         string // most recent turn/start written to this pipe, under Service.mu
	warm              bool
	idle              *time.Timer
	added             bool
	addedAt           int64
	ready             chan struct{}
	probes            chan *readQuery
	recovery          *threadRecovery

	private string
	stopped chan struct{}
	pid     atomic.Int64
	cancel  context.CancelFunc
	out     chan action
}
type waiting struct {
	started time.Time
	action
	timeout *time.Timer
}

func (s *Service) run(ctx context.Context, a *session, l *link, program, dir string) {
	defer s.wg.Done()
	if m := a.coordinator; m != nil {
		defer s.controllerCleanup(a, m)()
	}
	defer l.cancel()
	reason := "Codex 连接已断开，请核对本机安装和登录状态"
	defer func() {
		s.mu.Lock()
		defer s.mu.Unlock()
		if a.link == l && !s.closed && !s.broken {
			a.disconnect(reason)
			s.commit(a, nil)
		}
	}()
	defer close(l.stopped)
	// A coordinator has no project cwd. Its private directory is destroyed
	// after process shutdown, including when the handshake fails.
	if a.restrictedContext() {
		private, err := os.MkdirTemp("", "argus-coordinator-*")
		if err != nil {
			reason = "无法建立隔离的主控环境"
			return
		}
		defer os.RemoveAll(private)
		dir = private
		s.mu.Lock()
		l.private = dir
		s.mu.Unlock()
	}
	cmd := codexServer(ctx, program, dir)
	if a.materialAnalysis && a.Thread == "" {
		cmd.Args = append(cmd.Args, "-c", "project_doc_max_bytes=0", "-c", "features.memories=false", "-c", "features.js_repl=false", "-c", "features.tool_search=false", "-c", "features.view_image=false")
	} else if !a.restrictedContext() {
		cmd = agentCommand(ctx, program, "app-server", "--listen", "stdio://")
		cmd.Dir = a.protocolDirectory()
		if a.TaskID != "" {
			// Native child threads would not carry Argus execution bindings.
			cmd.Args = append(cmd.Args, "-c", "features.multi_agent=false", "-c", "features.multi_agent_v2=false")
		}
		prepare(cmd)
	}
	if a.restrictedContext() {
		cmd.Args = append(cmd.Args, "-c", "project_doc_max_bytes=0", "-c", "features.memories=false", "-c", "features.js_repl=false")
	}
	if m := a.coordinator; m != nil {
		for _, key := range []string{"goals", "view_image", "default_mode_request_user_input", "tool_search"} {
			cmd.Args = append(cmd.Args, "-c", "features."+key+"=false")
		}
		stop, e := m.listen(ctx, cmd)
		if e != nil {
			reason = "无法建立内置编排服务"
			return
		}
		defer stop()
	}
	in, err := cmd.StdinPipe()
	if err != nil {
		return
	}
	out, err := cmd.StdoutPipe()
	if err != nil {
		return
	}
	// EOF asks Codex to finish its local rollout before the job is reclaimed.
	cmd.Cancel = in.Close
	cmd.WaitDelay = 3 * time.Second
	if l.recovery != nil {
		l.recovery.exe, _ = os.Stat(program)
	}
	if err = cmd.Start(); err != nil {
		return
	}
	release, err := supervise(cmd)
	if err != nil {
		cmd.Process.Kill()
		cmd.Wait()
		return
	}
	// Release only after cmd.Wait. A forced Job close can lose the last metadata write.
	defer func() { l.cancel(); in.Close(); cmd.Wait(); release() }()
	l.pid.Store(int64(cmd.Process.Pid))
	frames := make(chan frame, 32)
	go func() {
		defer close(frames)
		sc := bufio.NewScanner(out)
		sc.Buffer(make([]byte, 65536), 32<<20)
		for sc.Scan() {
			var f frame
			if json.Unmarshal(sc.Bytes(), &f) != nil {
				return
			}
			select {
			case frames <- f:
			case <-ctx.Done():
				return
			}
		}
	}()
	tools := make(chan frame, 8)
	if a.WorkerAccess != "" {
		s.wg.Add(1)
		go func() {
			defer s.wg.Done()
			for {
				select {
				case <-ctx.Done():
					return
				case f := <-tools:
					response := s.workerCall(ctx, a, l, f)
					select {
					case <-ctx.Done():
						return
					case l.out <- response:
					}
				}
			}
		}()
	}
	queries := map[string]*readQuery{}
	var grouping codexGroupStart
	pending := map[string]waiting{}
	var timedOut atomic.Bool
	defer func() {
		for _, w := range pending {
			if w.method != "account/read" {
				continue
			}
			kind := "process_exit"
			if timedOut.Load() {
				kind = "host_timeout"
			}
			s.mu.Lock()
			if a.link == l && !s.closed && !s.broken {
				reason = a.accountIssue(w, kind, nil)
			}
			s.mu.Unlock()
		}
	}()
	defer func() {
		for _, w := range pending {
			w.timeout.Stop()
		}
	}()
	send := func(c action) bool {
		if c.method == "@reply" {
			return json.NewEncoder(in).Encode(object{"id": json.RawMessage(c.id), "result": c.params}) == nil
		}
		if c.method == "turn/start" || c.method == "review/start" || c.method == "thread/compact/start" {
			s.mu.Lock()
			if c.id == a.timing.Command && a.link == l && !a.timing.entered.IsZero() {
				a.timing.SubmitMs = time.Since(a.timing.entered).Milliseconds()
			}
			s.mu.Unlock()
		}
		msg := object{"method": c.method, "params": c.params}
		if c.method != "initialized" {
			id := uid()
			msg["id"] = id
			pending[id] = waiting{time.Now(), c, time.AfterFunc(60*time.Second, func() { timedOut.Store(true); l.cancel() })}
		}
		if json.NewEncoder(in).Encode(msg) != nil {
			return false
		}
		if c.method == "turn/start" || c.method == "review/start" || c.method == "thread/compact/start" {
			s.mu.Lock()
			l.submitted = c.id
			s.mu.Unlock()
		}
		return true
	}
	if !send(action{"initialize", "", object{"clientInfo": object{"name": "argus", "title": "Argus", "version": "0.6.0.160"}, "capabilities": object{"experimentalApi": true}}}) {
		return
	}
	for {
		select {
		case <-ctx.Done():
			return
		case q := <-l.probes:
			if q.method == "" {
				delete(queries, q.id)
				continue
			}
			queries[q.id] = q
			if json.NewEncoder(in).Encode(object{"method": q.method, "params": q.params, "id": q.id}) != nil {
				return
			}
		case c := <-l.out:
			if !send(c) {
				return
			}
		case f, ok := <-frames:
			if !ok {
				return
			}
			if t := l.forecast.Load(); t != nil && t.receive(f) {
				if len(f.ID) > 0 && json.NewEncoder(in).Encode(object{"id": f.ID, "error": object{"code": -32601, "message": "unsupported"}}) != nil {
					return
				}
				continue
			}
			var request waiting
			var c action
			if f.Method == "item/tool/call" && len(f.ID) > 0 && a.WorkerAccess != "" {
				select {
				case tools <- f:
				default:
					reason = "子会话工具队列繁忙，请核对任务"
					return
				}
				continue
			}
			if f.Method != "" && len(f.ID) > 0 && f.Method != "item/tool/requestUserInput" && !isApproval(f.Method) {
				reason = "收到未支持的 Codex 授权或提问，已停止连接，未代为确认"
				return
			}
			if f.Method == "" {
				var id string
				if json.Unmarshal(f.ID, &id) != nil {
					continue
				}
				if q := queries[id]; q != nil {
					delete(queries, id)
					q.response <- f
					continue
				}
				w, ok := pending[id]
				if !ok {
					continue
				}
				w.timeout.Stop()
				delete(pending, id)
				request = w
				c = w.action
				if c.method == "initialize" && len(f.Error) == 0 {
					if !send(action{"initialized", "", object{}}) {
						return
					}
				}
			}
			s.mu.Lock()
			if a.link != l || s.closed || s.broken {
				s.mu.Unlock()
				return
			}
			if l.recovery != nil && c.method == "initialize" {
				var hello result
				if json.Unmarshal(f.Result, &hello) == nil {
					l.recovery.home = hello.CodexHome
					l.recovery.auth, _ = os.Stat(filepath.Join(hello.CodexHome, "auth.json"))
				}
			}
			before, sourceTurn := a.Installation.Features, a.Turn
			next, changed, why := grouping.receive(s, a, c, f)
			if isApproval(f.Method) && changed && why == "" && len(a.Decisions) > 0 {
				a.Decisions[len(a.Decisions)-1].Origin = s.permissionOrigin(a)
			}
			if c.method == "account/read" && len(f.Error) > 0 {
				why = a.accountIssue(request, "rpc", f.Error)
			}
			if before != a.Installation.Features {
				s.catalog.Restrict(a.Installation)
			}
			if why != "" {
				a.disconnect(why)
				changed = true
			}
			if changed {
				err = s.commit(a, nil)
				if err == nil && f.Method == "turn/completed" {
					s.offerPrediction(a, sourceTurn)
				}
				if err == nil && a.Planner && a.State == "ready" {
					l.cancel()
				}
			}
			if err == nil {
				if l.ready != nil && a.State == "ready" {
					close(l.ready)
					l.ready = nil
				}
				a.post(next)
			}
			s.mu.Unlock()
			if err != nil || why != "" {
				return
			}
		}
	}
}

func codexServer(ctx context.Context, program, dir string) *exec.Cmd {
	args := []string{"app-server", "--listen", "stdio://"}
	for _, key := range []string{"shell_tool", "unified_exec", "multi_agent", "multi_agent_v2", "hooks", "apps", "plugins", "shell_snapshot"} {
		args = append(args, "-c", "features."+key+"=false")
	}
	args = append(args, "-c", `web_search="disabled"`)
	cmd := agentCommand(ctx, program, args...)
	cmd.Dir = dir
	prepare(cmd)
	return cmd
}

func (s *Service) controllerCleanup(a *session, m *coordinator) func() {
	if m.analysis {
		return func() {}
	}
	started := time.Now()
	return func() {
		defer s.releaseTurn(m.conversation, m.done)
		if m.check != nil {
			for _, p := range m.check.Peers {
				p.close()
			}
		}
		// The process and endpoint have stopped before this deferred cleanup.
		// Keep persisted history, not live credentials, attachments or snapshots.

		s.mu.Lock()
		defer s.mu.Unlock()
		if a.coordinator == m {
			s.releaseQueries(m.grants)
			a.coordinator = nil
			if !s.closed && !s.broken {
				if m.check != nil {
					m.check.fail(s.db)
					return
				}
				label := "主控对话"
				if m.report != nil {
					label = "只读汇总"
				}
				_, _ = s.db.Exec("INSERT OR IGNORE INTO bot_messages(id,conversation,kind,body,ref) VALUES(?,?,'activity',?,?)", "release-"+a.ID, m.conversation, label+" · 已释放 · "+time.Since(started).Round(time.Millisecond).String(), a.ID)
			}
		}
	}
}
