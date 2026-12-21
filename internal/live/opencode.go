package live

import (
	"argus.local/desktop/internal/agent"
	"bufio"
	"context"
	"encoding/json"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"slices"
	"strings"
	"time"
)

func external(id string) bool {
	return id == "opencode" || id == "opencode-acp" || id == "dsh" || id == "agy" || id == "zcode"
}

type openAdapter struct{}

func (openAdapter) ID() string { return "opencode" }
func (openAdapter) Discover() []agent.Installation {
	name := "opencode"
	if runtime.GOOS == "windows" {
		name += ".exe"
	}
	path, _ := exec.LookPath(name)
	home, _ := os.UserHomeDir()
	for _, p := range []string{path, filepath.Join(home, ".opencode", "bin", name), filepath.Join(os.Getenv("APPDATA"), "npm", "node_modules", "opencode-ai", "node_modules", "opencode-windows-x64", "bin", name)} {
		if !filepath.IsAbs(p) || strings.HasPrefix(p, `\\`) {
			continue
		}
		f, e := os.Stat(p)
		if e == nil && f.Mode().IsRegular() {
			return []agent.Installation{{Agent: "opencode", Path: p, Source: "本机", Transport: "run · JSON"}}
		}
	}
	return nil
}
func (openAdapter) Inspect(ctx context.Context, i agent.Installation) agent.Installation {
	run := func(args ...string) string {
		cmd := exec.CommandContext(ctx, i.Path, args...)
		prepare(cmd)
		b, e := cmd.CombinedOutput()
		if e != nil {
			return ""
		}
		return strings.TrimSpace(string(b))
	}
	i.Version = run("--version")
	help := run("run", "--help")
	if i.Version == "" || !strings.Contains(help, "--pure") || !strings.Contains(help, "--format") || !strings.Contains(help, "--model") {
		i.Reason = "当前 OpenCode 缺少独立只读运行参数"
		return i
	}
	i.Features = agent.Features{Text: true, ReadOnly: true, Interrupt: true, Resume: strings.Contains(help, "--session")}
	return i
}
func (s *Service) openCommand(c Command, a *session, info agent.Installation, source *session, batch *Batch) (string, error) {
	if c.Directory == "" || c.EditPath != "" && (c.Action != "send" || a == nil || !a.Installation.Features.Propose || !a.Installation.Features.Apply || c.ReadPath != "") {
		return "", stale
	}
	if _, e := s.bind(c.ProjectID, c.Directory); e != nil {
		return "", e
	}
	text := c.Text
	var attachment *Change
	native := c.Agent != "opencode"
	if c.ReadPath != "" {
		f := info.Features
		if a != nil {
			f = a.Installation.Features
		}
		if !f.ProjectRead || !native || c.Action != "new" && c.Action != "send" || a != nil && a.TaskID != "" {
			return "", stale
		}
		ref, e := loadChange(c.Directory, c.ReadPath, "", "")
		if e != nil {
			return "", e
		}
		if c.Agent == "agy" {
			attachment = &ref
		} else {
			text += "\n指定文件（仅供阅读） " + ref.Path + "\n" + ref.Before
		}
	}
	if c.Action == "new" {
		pref, err := s.preferences()
		if c.Agent == "agy" || c.Agent == "zcode" {
			pref.OpenModel = info.DefaultModel
			if c.Model != "" && c.Model != "auto" && slices.Contains(info.Models, c.Model) {
				pref.OpenModel = c.Model
			}
		}
		if c.Agent == "dsh" {
			pref.OpenModel = dshModel
		}
		if err != nil || pref.OpenModel == "" {
			return "", errors.New("请先设置 OpenCode 模型 provider/model")
		}
		if strings.TrimSpace(c.Text) == "" {
			return "", stale
		}
		a = newSession()
		a.Session = Session{ID: uid(), Profile: info.Agent, Program: info.Path, ProjectID: c.ProjectID, Directory: c.Directory, Installation: info, Version: info.Version, Title: string([]rune(c.Text)[:min(32, len([]rune(c.Text)))]), Model: pref.OpenModel, Provider: strings.Split(pref.OpenModel, "/")[0], State: "ready"}
		a.inherit(source)
		if batch != nil {
			current, e := batchFrom(s.db, batch.ID)
			if e != nil || current.Revision != batch.Revision {
				return "", stale
			}
			t := &batch.Tasks[batch.launch-1]
			worker, path := batch.executor(*t)
			if worker != info.Agent || path != info.Path || !batch.eligible(*t) || t.Mode != "read" && (!info.Features.Propose || !info.Features.Apply || !info.Features.Verify) {
				return "", stale
			}
			a.Workspace = t.Workspace
			a.TreeKey = t.TreeKey
			a.TaskBranch = t.Branch
			if !a.validTree() {
				return "", baselineChanged
			}
			a.Title = t.Title
			a.BatchID = batch.ID
			a.TaskID = t.ID
			a.initialBatch = batch
			t.State = "running"
			t.SessionID = a.ID
		}
		a.assignment = "OpenCode 默认"
		if c.Agent == "zcode" {
			a.assignment = "ZCode CLI"
		}
		if c.Agent == "agy" {
			a.assignment = "Antigravity CLI"
			a.Provider = "Google"
		}
		if c.Agent == "dsh" {
			a.Provider = "deepseek-official"
			a.Model = "deepseek-v4-flash"
			a.assignment = "DSH 默认"
		}
		s.sessions[a.ID] = a
		s.order = append([]string{a.ID}, s.order...)
	} else if a == nil || a.Installation.Agent != c.Agent || a.ProjectID != c.ProjectID || a.Directory != c.Directory || a.Program != c.Program {
		return "", stale
	}
	switch c.Action {
	case "steer", "promote":
		if a.State != "running" || !a.Installation.Features.Steer || a.nativeGuide == nil || a.Turn != c.Turn || a.waiting() {
			return "", stale
		}
		guide := Item{ID: c.ID, Text: c.Text}
		if c.Action == "promote" {
			i := slices.IndexFunc(a.Queue, func(q Item) bool { return q.ID == c.Target })
			if i < 0 {
				return "", stale
			}
			guide = a.Queue[i]
			a.dropQueue(c.Target)
			a.transition(guide.ExecutionID, "promoted")
		}
		if strings.TrimSpace(guide.Text) == "" {
			return "", stale
		}
		guide.Role = "guide"
		guide.State = "sending"
		guide.ExecutionID = a.ExecutionID
		guide.Turn = a.Turn
		a.put(guide)
		if e := s.commit(a, &c); e != nil {
			return "", e
		}
		a.nativeGuide <- guide
		a.nativeGuide = nil
		return a.ID, nil
	case "enqueue":
		if !a.Installation.Features.Queue || a.State != "running" && len(a.Queue) == 0 || strings.TrimSpace(c.Text) == "" {
			return "", stale
		}
		a.Queue = append(a.Queue, Item{ID: c.ID, ExecutionID: uid(), Role: "user", Text: c.Text, State: "queued"})
	case "remove":
		found := false
		for _, q := range a.Queue {
			if q.ID == c.Target {
				a.transition(q.ExecutionID, "removed")
				found = true
			}
		}
		if !found {
			return "", stale
		}
		a.dropQueue(c.Target)
	case "continue":
		if !native || len(a.Queue) == 0 || a.State != "ready" || !a.Paused {
			return "", stale
		}
		if e := s.commit(a, &c); e != nil {
			return "", e
		}
		return a.ID, s.nextNative(a)
	case "resume":
		if a.PendingNative {
			return "", errors.New("原生队列待核实")
		}
		if native && (a.Thread == "" || a.Version != info.Version || a.Installation.Protocol != info.Protocol) {
			return "", errors.New("请核对原程序、协议与线程，保留本地回看")
		}
		if a.State != "offline" {
			return "", stale
		}
		a.State = "ready"
		a.Installation = info
		a.Notice = ""
	case "close":
		if a.State != "ready" {
			return "", stale
		}
		a.disconnect("连接已关闭")
	case "stop":
		if a.State == "testing" && a.checkCancel != nil && a.ExecutionID == c.Target {
			a.checkCancel()
			break
		}
		if a.State != "running" || a.checkCancel == nil || a.Turn != c.Turn {
			return "", stale
		}
		if native {
			a.State = "stopping"
			a.Paused = len(a.Queue) > 0
			close(a.stopNative)
		} else {
			a.checkCancel()
		}
	case "new", "send":
		if a.State != "ready" || len(a.Queue) > 0 || strings.TrimSpace(c.Text) == "" {
			return "", stale
		}
		execution := uid()
		if c.EditPath != "" {
			x, e := loadChange(a.writeDir(), c.EditPath, execution, c.ID)
			if e != nil {
				return "", e
			}
			if a.TaskID != "" {
				b, e := s.editTask(a, &x)
				if e != nil {
					return "", e
				}
				a.initialBatch = b
			}
			a.Changes = append(a.Changes, x)
			text = x.request(c.Text)
		}
		a.ExecutionID = execution
		if batch != nil {
			batch.Tasks[batch.launch-1].ExecutionID = a.ExecutionID
		}
		a.Turn = uid()
		a.State = "running"
		a.Notice = ""
		a.put(Item{ID: c.ID, ExecutionID: a.ExecutionID, Role: "user", State: "complete", Assignment: batch.dispatchCard(), Text: c.Text, Turn: a.Turn})
		a.transition(a.ExecutionID, "running")
	default:
		return "", stale
	}
	if e := s.commit(a, &c); e != nil {
		return "", e
	}
	if c.Action == "new" || c.Action == "send" {
		if native {
			a.attachment = attachment
			s.startNative(a, text)
			return a.ID, nil
		}
		ctx, cancel := context.WithTimeout(context.Background(), 10*time.Minute)
		a.checkCancel = cancel
		s.wg.Add(1)
		go s.runOpen(ctx, cancel, a, c.Text)
	}
	return a.ID, nil
}
func (s *Service) runOpen(ctx context.Context, cancel context.CancelFunc, a *session, text string) {
	defer s.wg.Done()
	defer cancel()
	args := []string{"run", "--pure", "--format", "json", "--model", a.Model}
	if a.Thread != "" {
		args = append(args, "--session", a.Thread)
	}
	cmd := exec.CommandContext(ctx, a.Program, args...)
	prepare(cmd)
	cmd.WaitDelay = 2 * time.Second
	cmd.Dir = filepath.Join(filepath.Dir(s.directory), "opencode")
	e := os.MkdirAll(cmd.Dir, 0700)
	for _, v := range os.Environ() {
		if !strings.HasPrefix(strings.ToUpper(v), "OPENCODE_") {
			cmd.Env = append(cmd.Env, v)
		}
	}
	cmd.Env = append(cmd.Env, "XDG_CONFIG_HOME="+cmd.Dir, "OPENCODE_DISABLE_PROJECT_CONFIG=1", "OPENCODE_DISABLE_AUTOUPDATE=1", "OPENCODE_DISABLE_DEFAULT_PLUGINS=1", "OPENCODE_DISABLE_MODELS_FETCH=1", `OPENCODE_CONFIG_CONTENT={"permission":{"*":"deny"},"share":"disabled"}`)
	cmd.Stdin = strings.NewReader(text)
	parts, ok, failed, limited := 0, false, false, false
	if e == nil {
		pipe, err := cmd.StdoutPipe()
		e = err
		if e == nil {
			e = cmd.Start()
		}
		if e == nil {
			release, err := supervise(cmd)
			if err != nil {
				cancel()
			} else {
				defer release()
			}
			sc := bufio.NewScanner(pipe)
			sc.Buffer(nil, 2<<20)
			for sc.Scan() {
				var frame struct {
					SessionID, Type string
					Part            struct{ Text, Reason string }
				}
				if json.Unmarshal(sc.Bytes(), &frame) != nil {
					continue
				}
				if frame.Type == "error" {
					failed = true
					limited = strings.Contains(sc.Text(), "429")
					continue
				}
				if frame.SessionID == "" {
					continue
				}
				s.mu.Lock()
				if s.closed || s.broken || a.Thread != "" && a.Thread != frame.SessionID {
					s.mu.Unlock()
					cancel()
					break
				}
				a.Thread = frame.SessionID
				if frame.Type == "text" && frame.Part.Text != "" {
					parts++
					a.put(Item{ID: uid(), Role: "assistant", Text: frame.Part.Text, Turn: a.Turn, ExecutionID: a.ExecutionID, State: "complete"})
					if s.commit(a, nil) != nil {
						cancel()
					}
				}
				if frame.Type == "step_finish" && frame.Part.Reason == "stop" {
					ok = true
				}
				s.mu.Unlock()
			}
			if sc.Err() != nil {
				failed = true
				cancel()
			}
			e = cmd.Wait()
		}
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	a.checkCancel = nil
	if s.closed || s.broken {
		return
	}
	a.LimitReason = ""
	state := "completed"
	if ctx.Err() != nil {
		state = "stopped"
		a.Notice = "运行已结束"
	} else if !ok || failed || e != nil || parts == 0 {
		state = "failed"
		a.Notice = "未取得完整回答，请在设置中核对 OpenCode 登录与模型"
		if limited {
			a.limited = a.ExecutionID
			a.limitNote = "429"
			a.Notice = "429 · 可切换执行者"
		}
	}
	a.transition(a.ExecutionID, state)
	a.State = "ready"
	a.ExecutionID = ""
	a.Turn = ""
	s.commit(a, nil)
}

func onlyAnalysis(id string) bool { return external(id) && id != "opencode-acp" && id != "dsh" }
func (a *session) canPropose() bool {
	f := a.Installation.Features
	return external(a.Installation.Agent) && f.Propose && f.Apply && f.Verify
}
func (s *Service) continueProposal(a *session, c Command, id, execution, label, text string) error {
	a.ExecutionID = execution
	a.State = "running"
	a.Turn = uid()
	a.Notice = ""
	a.put(Item{ID: id, Turn: a.Turn, State: "complete", ExecutionID: execution, Role: "user", Text: label})
	a.transition(execution, "running")
	if e := s.commit(a, &c); e != nil {
		return e
	}
	s.startNative(a, text)
	return nil
}
