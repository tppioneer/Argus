package live

import (
	"argus.local/desktop/internal/agent"
	"bufio"
	"context"
	"encoding/json"
	"errors"

	"slices"
	"strings"
	"time"
)

func external(id string) bool {
	driver := channelFor(id).sessions
	return driver.command != nil && !driver.appServer
}

func inspectOpen(ctx context.Context, i agent.Installation) agent.Installation {
	run := func(args ...string) string {
		cmd := agentCommand(ctx, i.Path, args...)
		prepare(cmd)
		b, e := cmd.CombinedOutput()
		if e != nil {
			return ""
		}
		return strings.TrimSpace(string(b))
	}
	i.Version = run("--version")
	help := run("run", "--help")
	if i.Version == "" || !strings.Contains(help, "--format") || !strings.Contains(help, "--model") {
		i.Reason = "当前 OpenCode 缺少运行参数"
		return i
	}
	i.Features = agent.Features{Text: true, ReadOnly: true, Interrupt: true, Resume: strings.Contains(help, "--session")}
	i.Features.ModelSwitch = i.Features.Resume
	i.SupportsVariant = strings.Contains(help, "--variant") || openV2(i.Version) && strings.Contains(help, "#variant")
	if slices.Contains(strings.Fields(help), "--auto") {
		i.AccessModes = []string{"default", "auto"}
	}
	return i
}
func (s *Service) openCommand(c Command, a *session, info agent.Installation, source *session, batch *Batch, effectiveAccess string) (string, error) {
	if c.Directory == "" || c.EditPath != "" && (c.Action != "send" || a == nil || !a.Installation.Features.Propose || !a.Installation.Features.Apply || c.ReadPath != "") {
		return "", stale
	}
	if _, e := s.bind(c.ProjectID, c.Directory); e != nil {
		return "", e
	}
	features := info.Features
	if a != nil {
		features = a.Installation.Features
	}
	for _, file := range c.Files {
		if file.MIME != "text/plain" && !features.Image {
			return "", errors.New("当前 Agent 未声明图片输入能力，请切换至支持图片的 Agent 或移除图片")
		}
	}
	text := withTextFiles(referenceText(c.Text, c.References), c.Files)
	var card *DispatchCard
	instruction := c.Text
	var attachment *Change
	native := channelFor(c.Agent).sessions.speak != nil
	if c.ReadPath != "" {
		if !features.ProjectRead || !native || c.Action != "new" && c.Action != "send" || a != nil && a.TaskID != "" {
			return "", stale
		}
	}
	if c.Action == "new" {
		if strings.TrimSpace(c.Text) == "" {
			return "", stale
		}
		a = newSession()
		if effectiveAccess == "default" && !channelFor(info.Agent).permission.keepDefault {
			effectiveAccess = ""
		}
		a.accessChoice = effectiveAccess
		a.Session = Session{SteerOnEnter: c.steerOnEnter && info.Features.Steer, ID: uid(), Profile: info.Agent, Program: info.Path, ProjectID: c.ProjectID, Directory: c.Directory, Installation: info, Version: info.Version, Title: string([]rune(c.Text)[:min(32, len([]rune(c.Text)))]), State: "ready"}
		if info.Agent == "opencode" {
			if data, err := openCodeData(); err == nil {
				a.RenameSpace = digest(encode([]string{"opencode", data}))
			}
		}
		a.inherit(source, c)
		if err := s.allocateNew(a, c.Model, info, batch); err != nil {
			return "", err
		}
		a.Provider = strings.Split(a.Model, "/")[0]
		if c.Isolated {
			if err := s.requestTree(a, info, batch, source, c.References...); err != nil {
				return "", err
			}
		}
		if batch != nil && batch.discussion {
			if !native || batch.controller == nil || source != nil || c.ReadPath != "" || c.Isolated || a.State == "waiting_model" {
				return "", errors.New("主控不可用或暂无空闲模型")
			}
			a.Planner = true
			a.Discussion = batch.ConversationID
			a.coordinator = batch.controller
			a.coordinator.run = a.ID
			a.Directory = ""
			a.initialBatch = batch
			batch.PlannerID = a.ID
		} else if batch != nil {
			current, e := batchFrom(s.db, batch.ID)
			if e != nil || current.Revision != batch.Revision {
				return "", stale
			}
			t := &batch.Tasks[batch.launch-1]
			worker, path := batch.executor(*t)
			if worker != info.Agent || path != info.Path || !batch.eligible(*t) || t.Mode != "read" && !(batch.Contract == 1 && info.Features.WorkerTools) && (!info.Features.Propose || !info.Features.Apply || !info.Features.Verify) {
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
			s.bindBotGroup(a, batch)
			if batch.Contract == 1 && info.Features.WorkerTools && !t.MaterialOnly {
				a.WorkerAccess = t.Mandate.ID
				a.WorkerWrite = t.Mode != "read" && t.Lease != nil && t.Lease.State == "ready"
			}
			card, instruction = batch.workerInput(a, c.Text)
			text = withTextFiles(referenceText(instruction, c.References), c.Files)
			a.initialBatch = batch
			t.State = "running"
			t.SessionID = a.ID
		}
	} else if a == nil || a.Installation.Agent != c.Agent || a.ProjectID != c.ProjectID || a.Directory != c.Directory || a.Program != c.Program {
		return "", stale
	}
	if c.ReadPath != "" {
		ref, e := loadChange(a.writeDir(), c.ReadPath, "", "")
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
		if c.Agent == "agy" {
			a.Provider = "Google"
		}
		if a.State == "waiting_model" {
			a.attachment = attachment
			return s.waitForModel(a, c, Item{GoalReview: c.goalReview, References: c.References, Effort: c.Effort, EffortModel: c.EffortModel, ID: c.ID, ExecutionID: uid(), Role: "user", Text: instruction, Assignment: card, Files: c.Files}, text)
		}
		s.sessions[a.ID] = a
		if c.analysis != nil {
			s.attachAnalysis(a, c.analysis)
		} else {
			s.order = append([]string{a.ID}, s.order...)
		}
	}
	switch c.Action {
	case "steer", "promote":
		if a.Installation.Agent == "agy" && a.nativeGuide == nil {
			return "", errors.New("当前轮次无法继续引导，请选择排队")
		}
		if a.State != "running" || !a.Installation.Features.Steer || a.nativeGuide == nil || a.Turn != c.Turn || a.waiting() {
			return "", stale
		}
		guide := Item{ID: c.ID, Text: c.Text, Files: c.Files}
		if c.Action == "promote" {
			i := slices.IndexFunc(a.Queue, func(q Item) bool { return q.ID == c.Target })
			if i < 0 {
				return "", stale
			}
			guide = a.Queue[i]
			if len(guide.References) > 0 {
				return "", errors.New("带引用的消息请保留在队列中")
			}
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
		outgoing := guide
		guide.Files = fileLabels(guide.Files)
		a.put(guide)
		if e := s.commit(a, &c); e != nil {
			return "", e
		}
		a.nativeGuide.item = guide
		a.nativeGuide.sent = time.Now()
		a.nativeGuide.offer <- outgoing
		a.nativeGuide = nil
		return a.ID, nil
	case "enqueue":
		if !a.Installation.Features.Queue || a.State != "running" && len(a.Queue) == 0 || strings.TrimSpace(c.Text) == "" {
			return "", stale
		}
		it := Item{GoalReview: c.goalReview, References: c.References, Effort: c.Effort, EffortModel: c.EffortModel, ID: c.ID, ExecutionID: uid(), Role: "user", Text: c.Text, Files: c.Files, State: "queued"}
		it.applyDefault(a.Model, c.defaults)
		a.Queue = append(a.Queue, it)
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
		a.accessChoice = ""
		a.clearProcessAccess()
		a.Installation = info
		a.usage = nil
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
			x, e := a.proposedChange(c.EditPath, execution, c.ID)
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
			text = x.request(text)
		}
		if c.Action == "send" {
			if b := c.restoreTask; b != nil {
				a.initialBatch = b
				b.Tasks[b.launch-1].ExecutionID = execution
				b.Tasks[b.launch-1].State = "running"
				card = b.dispatchCard()
			} else if a.TaskID != "" && c.EditPath == "" {
				if a.WorkerAccess == "" {
					text = analysisFollow(text)
				} else {
					if c.correction == "" && (c.goalReview == "" || !a.WorkerWrite) {
						text += explainScope
					}
				}
				b, e := s.linkAfterReply(a, execution, c.correction, c.goalReview)
				if e != nil {
					return "", e
				}
				a.initialBatch = b
			}
			if err := s.routeContinuation(a); err != nil {
				if c.EditPath != "" {
					a.Changes = a.Changes[:len(a.Changes)-1]
				}
				if s.commit(a, nil) != nil {
					return "", unavailable
				}
				return "", err
			}
			if a.State == "waiting_model" {
				a.attachment = attachment
				return s.waitForModel(a, c, Item{GoalReview: c.goalReview, References: c.References, Effort: c.Effort, EffortModel: c.EffortModel, ID: c.ID, ExecutionID: execution, Role: "user", Text: c.Text, Files: c.Files}, text)
			}
		}
		a.ExecutionID = execution
		if batch != nil && batch.launch > 0 {
			batch.Tasks[batch.launch-1].ExecutionID = a.ExecutionID
		}
		a.Turn = uid()
		a.State = "running"
		a.Notice = ""
		it := Item{GoalReview: c.goalReview, References: c.References, Effort: c.Effort, EffortModel: c.EffortModel, ID: c.ID, ExecutionID: a.ExecutionID, Role: "user", State: "complete", Assignment: card, Text: instruction, Files: fileLabels(c.Files), Turn: a.Turn}
		it.applyDefault(a.Model, c.defaults)
		a.put(it)
		a.transition(a.ExecutionID, "running")
	default:
		return "", stale
	}
	if e := s.commit(a, &c); e != nil {
		return "", e
	}
	if c.Action == "new" || c.Action == "send" {
		a.attachment = attachment
		if c.attempt != nil {
			c.attempt.receipt = make(chan sendOutcome, 1)
		}
		s.sendExternal(a, text, c.Files, c.attempt)
	}
	return a.ID, nil
}
func (s *Service) runOpen(ctx context.Context, cancel context.CancelFunc, a *session, text string, attempt *resumeAttempt, auto bool, effort string) {
	defer s.wg.Done()
	defer cancel()
	args := []string{"run", "--format", "json", "--model", a.Model}
	if effort != "" {
		if openV2(a.Version) {
			args[len(args)-1] += "#" + effort
		} else {
			args = append(args, "--variant", effort)
		}
	}
	if auto {
		args = append(args, "--auto")
	}
	thread, groupErr := s.prepareOpenGroup(ctx, a)
	if thread != "" {
		args = append(args, "--session", thread)
	}
	cmd := agentCommand(ctx, a.Program, args...)
	prepare(cmd)
	cmd.WaitDelay = 2 * time.Second
	cmd.Dir = a.writeDir()
	// OpenCode Run constructs its internal SDK with PWD before consulting cwd.
	// Windows may inherit the launching shell's directory even with cmd.Dir set.
	cmd.Env = append(cmd.Environ(), "PWD="+cmd.Dir)
	if a.TaskID != "" {
		restrictOpenTasks(cmd, a.Version)
	}
	e := groupErr
	cmd.Stdin = strings.NewReader(text)
	parts, ok, failed, limited := 0, false, false, false
	if e == nil {
		pipe, err := cmd.StdoutPipe()
		e = err
		if e == nil {
			e = cmd.Start()
			if e == nil {
				if auto {
					s.mu.Lock()
					a.Access = &SessionAccess{Source: "run", Native: "auto"}
					s.mu.Unlock()
				}
				attempt.resolve("")
			}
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
					Part            struct {
						Text, Reason string
						Tokens       openTokens
					}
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
				if frame.Type == "step_finish" {
					a.openUsage(frame.Part.Tokens)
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
	if attempt != nil && cmd.Process == nil {
		a.failRestore("无法启动原 OpenCode 安装")
		s.commit(a, nil)
		attempt.resolve(a.Notice)
		return
	}
	a.checkCancel = nil
	if s.closed || s.broken {
		return
	}
	a.LimitReason = ""
	state := "completed"
	if ctx.Err() != nil {
		state = "stopped"
		a.Notice = "运行已结束"
	} else if groupErr != nil {
		state = "failed"
		a.Notice = errGroupChild.Error()
	} else if !ok || failed || e != nil || parts == 0 {
		state = "failed"
		a.Notice = "未取得完整回答，请核对登录和模型。Run 不支持交互授权，需要确认时请使用 OpenCode ACP。"
		if limited {
			a.limited = a.ExecutionID
			a.limitNote = "429"
			a.Notice = "429 · 可切换执行者"
		}
	}
	sourceTurn := a.Turn
	a.transition(a.ExecutionID, state)
	a.State = "ready"
	a.ExecutionID = ""
	a.Turn = ""
	if s.commit(a, nil) == nil {
		s.offerPrediction(a, sourceTurn)
	}
}

func onlyAnalysis(id string) bool { return external(id) && !channelFor(id).bot.changes }
func (a *session) canPropose() bool {
	f := a.Installation.Features
	return external(a.Installation.Agent) && (a.WorkerAccess != "" && a.WorkerWrite || f.Propose && f.Apply && f.Verify)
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
	s.startNative(a, text, nil, nil)
	return nil
}
