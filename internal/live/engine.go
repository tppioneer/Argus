package live

import (
	"argus.local/desktop/internal/agent"
	"database/sql"
	"errors"
	"slices"
	"strings"
	"time"
)

type action struct {
	method, id string
	params     object
}
type object map[string]any

// Dispatch validates against current state, commits the intent, then releases it to
// this session's private writer. Never hold the service mutex during pipe I/O.
func (s *Service) Dispatch(c Command) (string, error) {
	if c.Origin != "" && c.Action != "new" {
		return "", stale
	}
	c.entered = time.Now()
	if c.Action == "send" {
		if c.EditPath != "" {
			if err := s.prepareTaskEdit(c); err != nil {
				return "", err
			}
		}
		if err := s.prepareNativeSend(&c); err != nil {
			return "", err
		}
	}
	s.reportStage(&c, "submit")
	return s.dispatch(c, nil)
}
func (s *Service) dispatch(c Command, batch *Batch) (string, error) {
	if c.Isolated && c.Action != "new" {
		return "", stale
	}
	if err := c.validateFiles(); err != nil {
		return "", err
	}
	var info agent.Installation
	if c.Action == "new" || c.Action == "resume" {
		// Do not suspend other threads while the selected CLI exports its schema.
		var probeErr error
		id := "codex"
		if c.Agent != "" {
			id = c.Agent
		}
		info, probeErr = s.InspectAgent(id, c.Program, false)
		if probeErr != nil {
			return "", probeErr
		}
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return "", unavailable
	}
	if r := c.analysis; r != nil {
		h := s.helpers[r.project]
		if h == nil || h.run != r || !assistantHost(info) || !sameHostProgram(info.Path, r.config.Program) || info.Agent != r.config.Agent || !validBotModel(r.config.Model) {
			return "", missingAssistant
		}
	}
	if batch != nil && !s.claimValid(*batch) {
		return "", stale
	}
	if batch != nil && batch.controller != nil {
		m := batch.controller
		b, e := s.bot(m.bot)
		if e != nil || b.ToolRevision != m.owner.ToolRevision || b.hostID() != info.Agent || !sameHostProgram(info.Path, b.Program) {
			return "", stale
		}
	}
	if len(c.ID) < 8 || len(c.ID) > 100 || len(c.Text) > 256000 {
		return "", errors.New("消息过长或操作标识无效")
	}
	var existing, hash string
	err := s.db.QueryRow("SELECT session,digest FROM live_operations WHERE id=?", c.ID).Scan(&existing, &hash)
	if err == nil {
		if hash != digest(encode(c)) {
			return "", stale
		}
		return existing, nil
	}
	if err != sql.ErrNoRows {
		return "", unavailable
	}
	a := s.sessions[c.Session]
	if a != nil && a.checking && a.BotOwner != "" {
		return "", stale
	}
	if err := s.checkDraftEvidence(c); err != nil {
		return "", err
	}
	if c.coordination != nil && !s.validCoordination(a, c) {
		return "", assistantStale
	}
	if c.follow != nil {
		if _, err := s.confirmFollow(*c.follow); err != nil {
			return "", err
		}
		if a.checking || a.State != "ready" || c.attempt == nil && a.seq != c.ObservedSeq {
			return "", assistantStale
		}
	}
	if err := s.validateInput(a, c, batch); err != nil {
		return "", err
	}
	if a != nil && a.link != nil && a.link.accessReply != nil {
		return "", errors.New("正在核对权限，请稍候")
	}
	ordinaryNew := c.analysis == nil && c.Action == "new" && c.Session == "" && batch == nil && c.Origin == "" && !c.advice
	var profile ProductModels
	if ordinaryNew || (a != nil && a.TaskID == "" && a.BatchID == "" && !a.InstallAdvice && (c.Action == "send" || c.Action == "enqueue")) {
		prefs, pe := s.preferences()
		if pe != nil {
			return "", pe
		}
		profile = prefs.Products[productID(c.Agent)]
		c.capturePreferences(profile)
	}
	effectiveAccess := c.Access
	if ordinaryNew {
		if effectiveAccess == "" {
			if saved := profile.DefaultAccess; saved != "" {
				if !allowsAccess(info, saved) {
					return "", errors.New("当前安装不支持已保存的默认权限，请在「设置 → Agent 与模型」调整或为本次选择其他权限")
				}
				effectiveAccess = saved
			}
		} else if effectiveAccess == "native" {
			effectiveAccess = ""
		} else if !allowsAccess(info, effectiveAccess) {
			return "", errors.New("当前会话不支持此权限选择")
		}
	} else if c.Access != "" {
		return "", errors.New("当前会话不支持此权限选择")
	}
	if c.warmSeq != 0 && (!canWarm(a) || a.seq != c.warmSeq) {
		return "", stale
	}
	if c.warmSeq != 0 {
		// Browsing the sidebar must not leave a CLI running for every row.
		preparing := 0
		for _, candidate := range s.sessions {
			if candidate.link != nil && candidate.link.warm {
				preparing++
			}
		}
		if preparing >= 2 {
			return "", stale
		}
	}
	if a != nil && a.Namespace != "" && c.Agent == "codex" && (c.Action == "resume" || c.Action == "send") {
		prefs, e := s.preferences()
		if e != nil || prefs.Products["codex"].Disconnected {
			return "", stale
		}
		if c.Action == "resume" && c.warmSeq != 0 && !info.Usable() {
			return "", stale
		}
		if c.Action == "send" && a.link != nil && c.ObservedSeq != 0 && c.ObservedSeq < a.link.addedAt {
			return "", errors.New("原会话有新消息，请先阅读后再发送")
		}
	}
	if c.verified != 0 && (a == nil || a.seq != c.verified || a.State != "ready" || a.checking || a.waiting() || a.PendingNative) {
		return "", stale
	}
	if c.attempt != nil && (a == nil || a.seq != c.attempt.revision || a.State != "ready" || a.PendingNative || a.waiting() || a.unconfirmed() || len(a.Queue) > 0) {
		return "", stale
	}
	if a != nil && a.InstallAdvice && c.Action != "stop" && c.Action != "interrupt" {
		return "", errors.New("安装方案仅供查阅，请从工具与技能重新发起")
	}
	if a != nil && a.Planner {
		return "", stale
	}
	if c.Action == "resume" && a != nil && a.Installation.Agent == info.Agent {
		if a.Namespace != "" {
			info = historyInstallation(info)
		}
		applySessionModels(&info, a.Installation)
	}
	if c.expectedTask != "" {
		if a == nil || a.TaskID != c.expectedTask {
			return "", stale
		}
		b, e := batchFrom(s.db, a.BatchID)
		if e != nil || b.Revision != c.expectedRevision {
			return "", stale
		}
	}
	if a != nil && a.TaskID != "" && (c.Action == "send" || c.Action == "resume" || c.Action == "steer" || c.Action == "enqueue" || c.Action == "continue") && !s.currentWorker(a) {
		return "", errors.New("原任务执行配置已变更，请核对后重新派发")
	}
	if b := c.restoreTask; b != nil {
		t := b.Tasks[b.launch-1]
		if a == nil || a.BatchID != b.ID || a.ID != t.SessionID || t.Handoff == nil || t.Handoff.Stage != "restoring" || t.Handoff.Session != a.ID || a.State != "ready" || a.Model != t.Handoff.OldModel || a.ModelChoice != "" || !b.eligible(t) || !s.claimValid(*b) || !a.validTree() || a.PendingNative || a.waiting() || a.observing || a.Thread == "" {
			return "", stale
		}
	} else if a != nil && a.TaskID != "" && (c.Action == "send" || c.Action == "steer" || c.Action == "enqueue") {
		if c.EditPath == "" {
			if err := s.reviewWorker(a, c); err != nil {
				return "", err
			}
			if c.Action == "send" {
				b, e := batchFrom(s.db, a.BatchID)
				if e != nil {
					return "", e
				}
				for _, t := range b.Tasks {
					if t.ID == a.TaskID && !canExplain(t) {
						return "", errors.New("请在 Bot 核对任务结果和范围后再继续")
					}
				}
			}
		}
	}
	if a != nil && a.TaskID == "" && (c.Effort != "" || len(c.defaults) > 0) && (c.Action == "send" || c.Action == "enqueue" || c.Action == "steer") && s.catalog != nil {
		s.catalog.RefreshEfforts(&a.Installation)
	}
	if a != nil && a.archiving {
		return "", errors.New("正在同步会话信息，请稍后重试")
	}
	if a != nil && a.State == "waiting_model" {
		if c.Action != "stop" || c.Target != a.ExecutionID {
			return "", stale
		}
		a.disconnect("已取消排队，消息未发送")
		return a.ID, s.commit(a, &c)
	}
	if a != nil && a.shipping() && c.Action != "stop" {
		return "", errors.New("请等待本轮交付回执")
	}
	if c.Action == "new" || c.Action == "resume" {
		if info.Reason != "" {
			return "", errors.New(info.Reason)
		}
		if !info.Features.Text || !info.Features.ReadOnly {
			return "", errors.New("无法确认本机程序的只读对话能力")
		}
		if c.Action == "resume" && (a == nil || a.Program != c.Program || !info.Features.Resume) {
			return "", errors.New("无法用当前安装恢复原线程，历史记录仍可查看")
		}
	}
	source, e := s.transferFrom(c)
	if e != nil {
		return "", e
	}
	if a != nil && (a.Imported && (a.Namespace == "" || a.Detached || a.Thread == "" || c.Action == "new" || c.EditPath != "" || c.ReadPath != "") || a.Archived) {
		return "", stale
	}
	if a != nil && a.Isolated {
		switch c.Action {
		case "resume", "send", "enqueue", "steer", "promote", "continue":
			if err := a.checkIsolation(); err != nil {
				return "", err
			}
		}
	}
	id := c.Agent
	if id == "" {
		id = "codex"
	} // Empty channel belongs only to legacy App Server commands.
	ch := channelFor(id)
	if ch.sessions.command == nil || a != nil && a.Installation.Agent != "" && a.Installation.Agent != id {
		return "", stale
	}
	if batch != nil && (batch.launch != 0 && !ch.bot.worker || !ch.sessions.appServer && batch.launch == 0 && (!batch.discussion || batch.controller == nil)) {
		return "", stale
	}
	if c.Action == "editQueued" || c.Action == "moveQueued" {
		if a == nil || a.TaskID != "" || a.ProjectID != c.ProjectID || a.Directory != c.Directory || a.Program != c.Program {
			return "", stale
		}
		if err := a.changeQueued(c); err != nil {
			return "", err
		}
		return a.ID, s.commit(a, &c)
	}
	return ch.sessions.command(s, c, a, info, source, batch, effectiveAccess)
}

func (s *Service) codexCommand(c Command, a *session, info agent.Installation, source *session, batch *Batch, effectiveAccess string) (string, error) {
	var err error
	if c.Action == "resume" && (a == nil || a.Thread == "" || a.NativeState == "deleted" || a.State != "offline") {
		return "", stale
	}
	if c.Action == "new" {
		project, err := s.bind(c.ProjectID, c.Directory)
		if err != nil {
			return "", err
		}
		if strings.TrimSpace(c.Text) == "" {
			return "", stale
		}
		title := []rune(strings.TrimSpace(c.Text))
		a = newSession()
		a.Session = Session{SteerOnEnter: c.steerOnEnter && info.Features.Steer, ProjectID: project, ID: uid(), Title: string(title[:min(32, len(title))]), Directory: c.Directory, Program: c.Program}

		if c.advice {
			if info.Agent != "codex" || !info.Features.ReadOnly || batch != nil || c.Access != "" || source != nil {
				return "", stale
			}
			a.InstallAdvice = true
			a.Title = "安装方案 · 只读"
		}
		a.inherit(source, c)
		a.requestFull = effectiveAccess == "full"
		if err = s.allocateNew(a, c.Model, info, batch); err != nil {
			return "", err
		}
		if c.Isolated {
			if err := s.requestTree(a, info, batch, source, c.References...); err != nil {
				return "", err
			}
		}
		if batch != nil {
			if batch.launch == 0 && !batch.discussion && !info.Features.StructuredEdit {
				return "", errors.New("当前 Codex 不支持结构化规划")
			}
			if batch.Revision > 0 {
				current, e := batchFrom(s.db, batch.ID)
				if e != nil || current.Revision != batch.Revision {
					return "", stale
				}
			}
			a.BatchID = batch.ID
			if batch.launch == 0 {
				if c.ReadPath != "" || c.EditPath != "" || c.Isolated || source != nil || !info.Features.ReadOnly || !info.Features.Text || info.Agent != "codex" {
					return "", stale
				}
				a.Planner = true
				if batch.discussion {
					a.Discussion = batch.ConversationID
					a.coordinator = batch.controller
					a.coordinator.run = a.ID
				}
				a.Directory = ""
				batch.PlannerID = a.ID
			} else {
				t := &batch.Tasks[batch.launch-1]
				worker, path := batch.executor(*t)
				if worker != "codex" || path != c.Program || t.Mode != "read" && batch.Contract != 1 && !info.Features.StructuredEdit {
					return "", stale
				}
				a.TaskID = t.ID
				s.bindBotGroup(a, batch)
				a.MaterialAnalysis = t.Mode == "read" && t.MaterialOnly
				if err := s.bindExecution(a, batch, t, info); err != nil {
					return "", err
				}
				a.Workspace = t.Workspace
				a.TreeKey = t.TreeKey
				a.TaskBranch = t.Branch
				if !a.validTree() {
					return "", baselineChanged
				}
				a.Title = t.Title
				t.SessionID = a.ID
				t.State = "running"
			}
			a.initialBatch = batch
		}
	} else if a == nil || a.Planner {
		return "", stale
	}
	if c.Action != "new" && (c.ProjectID != "" && c.ProjectID != a.ProjectID || c.Directory != "" && c.Directory != a.Directory) {
		return "", stale
	}
	switch c.Action {
	case "resume", "send", "enqueue", "steer", "promote", "continue":
		if a.ProjectID == "" {
			return "", stale
		}
		if _, err := s.bind(a.ProjectID, a.Directory); err != nil {
			return "", err
		}
	}
	text := strings.TrimSpace(c.Text)
	idx := slices.IndexFunc(a.Queue, func(it Item) bool { return it.ID == c.Target })
	card, instruction := batch.workerInput(a, c.Text)
	it := Item{GoalReview: c.goalReview, References: c.References, Effort: c.Effort, EffortModel: c.EffortModel, Files: c.Files, ID: c.ID, Role: "user", Text: instruction, Assignment: card}
	if c.Action == "new" || c.Action == "send" || c.Action == "enqueue" {
		it.ExecutionID = uid()
		if batch != nil && batch.launch != 0 {
			batch.Tasks[batch.launch-1].ExecutionID = it.ExecutionID
		}
	}
	var change Change

	if c.EditPath != "" {
		features := a.Installation.Features
		if c.Action == "new" {
			features = info.Features
		}
		if !features.StructuredEdit || !(c.Action == "new" || c.Action == "send") {
			return "", errors.New("当前连接仅支持只读对话")
		}
		change, err = a.proposedChange(c.EditPath, it.ExecutionID, c.ID)
		if err != nil {
			return "", err
		}
	}
	var call action
	var start bool
	switch c.Action {
	case "new", "resume":
		if a.link != nil {
			return "", errors.New("原 Codex 安装不可用，请核对安装目录")
		}
		a.Installation = info
		if c.Action == "resume" {
			a.usage = nil
			a.NativeState, a.NativeReason = "", ""
		}
		if a.State == "waiting_model" {
			if change.Path != "" {
				a.Changes = append(a.Changes, change)
			}
			return s.waitForModel(a, c, it, "")
		}
		if c.analysis != nil {
			s.attachAnalysis(a, c.analysis)
		}
		a.State = "connecting"
		a.Notice = ""
		start = true
		if c.Action == "new" {
			s.sessions[a.ID] = a
			if c.analysis == nil {
				s.order = append([]string{a.ID}, s.order...)
			}
			if change.Path != "" {
				a.Changes = append(a.Changes, change)
			}
			a.ExecutionID = it.ExecutionID
			a.transition(it.ExecutionID, "connecting")
			it.applyDefault(a.Model, c.defaults)
			it.State = "prepared"
			a.put(it)
		}
	case "close":
		if a.link == nil || a.State != "ready" {
			return "", stale
		}
		a.disconnect("连接已关闭，历史已保留")
	case "send":
		if text == "" || a.State != "ready" || len(a.Queue) > 0 || a.unconfirmed() {
			return "", stale
		}
		if change.Path != "" {
			if a.TaskID != "" {
				b, e := s.editTask(a, &change)
				if e != nil {
					return "", e
				}
				a.initialBatch = b
			}
			a.Changes = append(a.Changes, change)
		}
		if err = s.routeContinuation(a); err != nil {
			if change.Path != "" {
				a.Changes = a.Changes[:len(a.Changes)-1]
			}
			if s.commit(a, nil) != nil {
				return "", unavailable
			}
			return "", err
		}
		if b := c.restoreTask; b != nil {
			a.initialBatch = b
			b.Tasks[b.launch-1].ExecutionID = it.ExecutionID
			b.Tasks[b.launch-1].State = "running"
			it.Assignment = b.dispatchCard()
		} else if a.TaskID != "" && change.Path == "" {
			b, e := s.linkAfterReply(a, it.ExecutionID, c.correction, c.goalReview)
			if e != nil {
				return "", e
			}
			a.initialBatch = b
		}
		if a.State == "waiting_model" {
			return s.waitForModel(a, c, it, "")
		}
		it.applyDefault(a.Model, c.defaults)
		call = a.start(it)
	case "enqueue":
		if text == "" || !(a.State == "running" || a.State == "starting" || len(a.Queue) > 0) {
			return "", stale
		}
		it.applyDefault(a.Model, c.defaults)
		it.State = "queued"
		a.Queue = append(a.Queue, it)
	case "remove":
		if idx < 0 || a.Queue[idx].State != "queued" {
			return "", stale
		}
		a.transition(a.Queue[idx].ExecutionID, "removed")
		a.Queue = slices.Delete(a.Queue, idx, idx+1)
		if len(a.Queue) == 0 {
			a.Paused = false
		}
	case "continue":
		if a.State != "ready" || len(a.Queue) == 0 || a.unconfirmed() {
			return "", stale
		}
		a.Paused = false
		call = a.claim()
	case "steer", "promote":
		if !a.Installation.Features.Steer {
			return "", errors.New("当前会话不支持引导，请使用排队")
		}
		if a.State != "running" || a.Turn == "" || a.Turn != c.Turn || a.unconfirmed() || a.waiting() {
			return "", stale
		}
		if c.Action == "promote" {
			if idx < 0 || a.Queue[idx].State != "queued" {
				return "", stale
			}
			if len(a.Queue[idx].References) > 0 {
				return "", errors.New("包含原生引用，请使用排队发送")
			}
			a.Queue[idx].State = "sending"
			it = a.Queue[idx]
			a.transition(it.ExecutionID, "promoted")
		} else if text == "" {
			return "", stale
		}
		it.State = "sending"
		it.Role = "guide"
		it.ExecutionID = a.ExecutionID
		it.Turn = a.Turn
		call = action{"turn/steer", it.ID, a.input(it)}
		it.Files = fileLabels(it.Files)
		a.put(it)
		call.params["expectedTurnId"] = a.Turn
	case "stop":
		if a.State == "testing" && a.checkCancel != nil && a.ExecutionID == c.Target {
			a.checkCancel()
			break
		}
		if !a.Installation.Features.Interrupt {
			return "", errors.New("当前会话不支持中断")
		}
		if a.State != "running" || a.Turn == "" || a.Turn != c.Turn {
			return "", stale
		}
		a.State = "stopping"
		a.Paused = len(a.Queue) > 0
		call = action{"turn/interrupt", "", object{"threadId": a.Thread, "turnId": a.Turn}}
	case "review":
		i, ok := a.index[c.Target]
		if !ok || a.Items[i].State != "unknown" || a.State != "ready" {
			return "", stale
		}
		it = a.Items[i]
		it.State = "reviewed"
		a.put(it)
		a.dropQueue(it.ID)
	default:
		return "", stale
	}
	if err = s.commit(a, &c); err != nil {
		return "", err
	}
	if !c.entered.IsZero() && (c.Action == "new" || c.Action == "send") {
		var hostMs int64
		if c.ClientStartMs > 0 {
			hostMs = max(0, c.entered.UnixMilli()-c.ClientStartMs)
		}
		a.timing = turnTiming{entered: c.entered, execution: it.ExecutionID, TurnLatency: TurnLatency{Command: c.ID, CheckPath: c.checkPath, CheckMs: c.checkMs, HostMs: hostMs, PreparedMs: time.Since(c.entered).Milliseconds()}}
	}
	if c.Action == "send" && a.link != nil {
		a.link.warm = false
	}
	if start {
		s.connectFirst(a)
		a.link.warm = c.warmSeq != 0
	} else if call.method != "" {
		a.post(call)
	}
	return a.ID, nil
}

func (a *session) input(it Item) object {
	parts := promptParts(withTextFiles(referenceText(it.Text, it.References), it.Files), it.Files, true)
	for _, r := range it.References {
		if r.Kind != "skill" {
			continue
		}
		parts = append(parts, object{"type": r.Kind, "name": r.Name, "path": r.Path})
	}
	return object{"threadId": a.Thread, "clientUserMessageId": it.ID, "input": parts}
}
func (a *session) start(it Item) action {
	a.threadUsage = nil
	if it.ExecutionID == "" {
		it.ExecutionID = uid()
	}
	a.ExecutionID = it.ExecutionID
	a.transition(it.ExecutionID, "starting")
	a.State = "starting"
	a.Notice = ""
	a.Turn = ""
	it.State = "sending"
	request := it
	if a.TaskID != "" && it.Assignment == nil && a.change() == nil && (a.Ship == nil || a.Ship.Execution != it.ExecutionID) {
		if a.WorkerAccess != "" {
			if !a.correcting(it.ExecutionID) && (it.GoalReview == "" || !a.WorkerWrite) {
				request.Text = it.Text + explainScope
			}
		} else {
			request.Text = analysisFollow(it.Text)
		}
	}
	params := a.input(request)
	if a.Isolated {
		params["cwd"] = a.protocolDirectory()
	}
	if level := a.declaredEffort(a.preference(it)); level != "" {
		params["effort"] = level
	}
	it.Files = fileLabels(it.Files)
	a.put(it)
	if a.restrictedContext() {
		params["environments"] = []string{}
	}
	if a.PreviousModel != nil && a.Model != "" {
		if a.Model != a.PreviousModel.Model {
			a.usage = nil
		}
		params["model"] = a.Model
	}
	if x := a.change(); x != nil && x.State == "planning" {
		x.plan(params)
	}
	if a.Planner {
		if a.analysis != nil {
			params["outputSchema"] = summarySchema()
		} else if a.Discussion == "" {
			params["outputSchema"] = planSchema()
		} else if a.coordinator != nil && a.coordinator.report != nil {
			params["outputSchema"] = goalSchema()
		}
	}
	for _, r := range it.References {
		if r.Kind != "command" {
			continue
		}
		switch r.Name {
		case "compact":
			return action{"thread/compact/start", it.ID, object{"threadId": a.Thread}}
		case "review":
			target := object{"type": "uncommittedChanges"}
			if msg := strings.TrimSpace(it.Text); msg != "" && msg != "/review" {
				target = object{"type": "custom", "instructions": msg}
			}
			return action{"review/start", it.ID, object{"threadId": a.Thread, "target": target, "delivery": "inline"}}
		}
	}
	return action{"turn/start", it.ID, params}
}
func (a *session) dropQueue(id string) {
	a.Queue = slices.DeleteFunc(a.Queue, func(it Item) bool { return it.ID == id })
	if len(a.Queue) == 0 {
		a.Paused = false
	}
}
func (a *session) claim() action {
	if len(a.Queue) == 0 || a.Paused || a.State != "ready" || a.unconfirmed() {
		return action{}
	}
	if err := a.checkIsolation(); err != nil {
		a.Paused = true
		a.Notice = err.Error()
		return action{}
	}
	it := a.Queue[0]
	if it.State != "queued" {
		return action{}
	}
	if !a.validRefs(it.References) {
		a.Paused = true
		a.Notice = "队列中的引用已变化，请重新选择"
		return action{}
	}
	a.Queue = a.Queue[1:]
	return a.start(it)
}
func (a *session) unconfirmed() bool {
	for _, it := range a.Items {
		if it.State == "sending" || it.State == "unknown" || it.State == "accepted" {
			return true
		}
	}
	return false
}
func (a *session) settle() {
	for _, it := range a.Items {
		switch it.State {
		case "prepared":
			it.State = "unsent"
		case "sending", "accepted":
			it.State = "unknown"
		case "streaming":
			it.State = "partial"
		default:
			continue
		}
		a.put(it)
	}
	if a.unconfirmed() && len(a.Queue) > 0 {
		a.Paused = true
	}
}
func (a *session) disconnect(msg string) {
	a.accessChoice = ""
	a.clearProcessAccess()
	if a.Installation.Agent == "dsh" && a.ExecutionID != "" && a.State == "running" {
		a.PendingNative = true
		msg = "DSH 原生队列待核实，未重新派发"
	}
	if a.link != nil {
		if a.link.idle != nil {
			a.link.idle.Stop()
		}
		a.link.cancel()
		a.link = nil
	}
	if a.checkCancel != nil {
		a.checkCancel()
	}
	for i := range a.Decisions {
		d := &a.Decisions[i]
		if d.Kind != "question" && d.State == "pending" {
			d.State = "expired"
			d.Revision++
		}
	}
	if x := a.change(); x != nil {
		x.State = "unverified"
	}
	a.transition(a.ExecutionID, "disconnected")
	a.ExecutionID = ""
	a.expireRequests()
	a.State = "offline"
	a.Notice = msg
	a.Turn = ""
	a.Paused = len(a.Queue) > 0
	a.settle()
}
func (a *session) post(call action) {
	if call.method == "" || a.link == nil {
		return
	}
	select {
	case a.link.out <- call:
	default:
		a.link.cancel()
	}
}
