package live

import (
	"argus.local/desktop/internal/agent"
	"context"
	"errors"
	"strings"
	"time"
)

const bindingSchema = `CREATE TABLE native_bindings(
 session TEXT PRIMARY KEY REFERENCES live_sessions(id),product TEXT NOT NULL,namespace TEXT NOT NULL,
 thread TEXT NOT NULL,project TEXT NOT NULL, UNIQUE(product,namespace,thread));`

// Never accept a directory, provider, native thread or permission from the renderer.
type NativeCandidate struct {
	Token, Project, Title, Updated, Coverage string
	Origin                                   CodexOrigin
}
type nativeRow struct {
	acpTools                                                              map[int][]*Item
	archiveKnown, archived                                                bool
	sourceID                                                              string
	origin                                                                CodexOrigin
	project                                                               Project
	info                                                                  agent.Installation
	namespace, profile, thread, title, updated, coverage, model, provider string
	items                                                                 []Item
	zBranch                                                               bool
}
type nativeSource func(context.Context, agent.Installation, []Project, string) ([]nativeRow, error)

func nativeProduct(id string) string {
	if id == "" {
		return "" // A missing history source is not a legacy Codex command.
	}
	return productID(id)
}

func (s *Service) nativeRows(agentID, path, project, thread string) ([]nativeRow, error) {
	source := channelFor(agentID).history
	if source == nil {
		return nil, errors.New("当前版本尚未开放此 Agent 的原生关联")
	}
	info, err := s.InspectAgent(agentID, path, false)
	info = historyInstallation(info)
	if err != nil || info.Path != path || info.Agent != agentID || !info.Usable() || !info.Features.Resume || !info.Features.ReadOnly {
		return nil, errors.New("请先确认原安装支持只读会话恢复")
	}
	s.mu.Lock()
	prefs, err := s.preferences()
	var scope []Project
	for _, p := range s.projects {
		if (project == "" && !p.Hidden || project == p.ID) && p.Available && identity(p.Directory) == p.key && p.key != "" {
			scope = append(scope, p)
		}
	}
	s.mu.Unlock()
	if err != nil || prefs.Products[nativeProduct(agentID)].Disconnected || len(scope) == 0 {
		return nil, errors.New("请先接入 Agent 并选择可用项目")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
	defer cancel()
	rows, e := source(ctx, info, scope, thread)
	if e != nil {
		return nil, e
	}
	for j := range rows {
		binding := rows[j].info
		rows[j].info = info
		applySessionModels(&rows[j].info, binding)
	}
	return rows, nil
}
func (s *Service) DiscoverNative(agentID, path, project string) ([]NativeCandidate, error) {
	rows, e := s.nativeRows(agentID, path, project, "")
	if e != nil {
		return nil, e
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return nil, unavailable
	}
	s.nativeCandidates = map[string]nativeRow{}
	out := []NativeCandidate{}
	seen := map[string]bool{}
	owned := map[string]bool{}
	grouped, groupErr := s.groupedThreads()
	if groupErr != nil {
		return nil, groupErr
	}
	for _, a := range s.sessions {
		if nativeProduct(a.Installation.Agent) != nativeProduct(agentID) || a.Thread == "" {
			continue
		}
		if !a.Imported {
			owned[a.Thread] = true
		} else if a.Namespace != "" && (!a.Detached || a.Removed) {
			seen[a.Namespace+"/"+a.Thread] = true
		}
	}
	for _, r := range rows {
		k := r.namespace + "/" + r.thread
		if r.thread == "" || r.namespace == "" || seen[k] || owned[r.thread] || grouped[nativeProduct(agentID)+"/"+r.thread] {
			continue
		}
		seen[k] = true
		if _, e := s.checkIndex(r); e != nil {
			continue
		}
		if r.title == "" {
			r.title = r.thread
		}
		token := uid()
		s.nativeCandidates[token] = r
		out = append(out, NativeCandidate{token, r.project.Name, string([]rune(r.title)[:min(90, len([]rune(r.title)))]), r.updated, r.coverage, r.origin})
	}
	return out, nil
}
func (s *Service) LinkNative(token string) (string, error) {
	s.mu.Lock()
	r, ok := s.nativeCandidates[token]
	s.mu.Unlock()
	if !ok {
		return "", stale
	}
	return s.syncNative(r, "", 0)
}

// DetachedNative contains only the local metadata needed to identify a hidden conversation.
type DetachedNative struct {
	ID, Title, Project, Agent string
}

func (s *Service) ListDetachedNative() ([]DetachedNative, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return nil, unavailable
	}
	rows := []DetachedNative{}
	for _, id := range s.order {
		a := s.sessions[id]
		if a.Detached && a.Namespace != "" && !a.Removed && !a.Archived && !s.projectRemoved(a.ProjectID) {
			rows = append(rows, DetachedNative{ID: a.ID, Title: a.Title, Project: a.Directory, Agent: a.Installation.Agent})
		}
	}
	return rows, nil
}

func (s *Service) RefreshNative(id string) error {
	return s.syncNativeSession(id, false)
}

func (s *Service) RestoreNative(id string) error {
	return s.syncNativeSession(id, true)
}

// Reuse the original binding and sequence. Only bindNative clears Detached
// after checking the source and reconciling the history.
func (s *Service) syncNativeSession(id string, restore bool) error {
	s.mu.Lock()
	a := s.sessions[id]
	if s.closed || s.broken || a == nil || a.Namespace == "" || a.Detached != restore || a.Removed || s.projectRemoved(a.ProjectID) ||
		a.Archived || a.archiving || a.ExecutionID != "" || a.State != "offline" && a.State != "ready" {
		s.mu.Unlock()
		return stale
	}
	r := nativeRow{info: a.Installation, thread: a.Thread, namespace: a.Namespace, project: Project{ID: a.ProjectID}, profile: a.Profile}
	seq := a.seq
	s.mu.Unlock()
	_, e := s.syncNative(r, id, seq)
	return e
}

// Check the stored source before reading a transcript with a known ID.
// The returned row is checked again by the caller before binding it.
func (s *Service) boundRows(agentID, path, project, thread, namespace, profile string) ([]nativeRow, error) {
	if agentID == "zcode" && zDesktopLayout(path) {
		i, err := zDesktopProfile(path)
		if err != nil {
			return nil, err
		}
		if namespace != i.space() || profile != namespace {
			return nil, errZSource
		}
	}
	return s.nativeRows(agentID, path, project, thread)
}

func (s *Service) syncNative(ref nativeRow, id string, seq int64) (string, error) {
	rows, err := s.boundRows(ref.info.Agent, ref.info.Path, ref.project.ID, ref.thread, ref.namespace, ref.profile)
	if err != nil {
		return "", err
	}
	for _, r := range rows {
		if r.thread == ref.thread && r.namespace == ref.namespace && r.project.ID == ref.project.ID && r.profile == ref.profile && (id != "" || r.sourceID == ref.sourceID) {
			s.mu.Lock()
			defer s.mu.Unlock()
			return s.bindNative(r, id, seq)
		}
	}
	if ref.info.Agent == "zcode" && zDesktopLayout(ref.info.Path) {
		return "", errZSource
	}
	return "", errors.New("原会话不可用或正在使用，请核对原账号、工作目录与会话状态")
}
func sameMessage(a, b Item) bool {
	if a.NativeTextHash != "" {
		return a.Role == b.Role && a.NativeTextHash == digest([]byte(strings.TrimSpace(b.Text)))
	}
	return (a.Role == b.Role || a.Role == "guide" && b.Role == "user") && (strings.TrimSpace(a.Text) == strings.TrimSpace(b.Text) || len(a.Files) > 0 && strings.HasPrefix(b.Text, a.Text))
}
func dialogue(items []Item) []Item {
	var out []Item
	for _, it := range items {
		if (it.Role == "user" || it.Role == "guide" || it.Role == "assistant") && it.State != "rejected" && it.State != "unsent" {
			out = append(out, it)
		}
	}
	return out
}

// Only append a verified suffix. Repeated identical messages at different positions are distinct.
func (s *Service) bindNative(r nativeRow, id string, seq int64) (string, error) {
	if s.closed || s.broken {
		return "", unavailable
	}
	if _, err := s.bind(r.project.ID, r.project.Directory); err != nil {
		return "", err
	}
	var a *session
	for _, x := range s.sessions {
		if x.Thread != r.thread {
			continue
		}
		if x.Namespace == r.namespace && nativeProduct(x.Installation.Agent) == nativeProduct(r.info.Agent) || x.Profile == "local-index" && r.info.Agent == "codex" {
			a = x
			break
		}
		if !x.Imported && (x.Profile == r.profile || nativeProduct(x.Installation.Agent) == nativeProduct(r.info.Agent)) {
			return "", errors.New("此会话已在 Argus 中，请打开原记录")
		}
	}
	changed := stale
	desktop := r.info.Agent == "zcode" && zDesktopLayout(r.info.Path)
	if desktop {
		changed = errZIndex
	}
	if id != "" && (a == nil || a.ID != id || a.seq != seq) {
		return "", changed
	}
	idx, err := s.checkIndex(r)
	if err != nil || (a != nil && a.Removed) {
		return "", changed
	}
	fresh := a == nil
	if fresh {
		a = newSession()
		a.Session = Session{ID: uid(), ProjectID: r.project.ID, Directory: r.project.Directory, Thread: r.thread, Title: r.title, State: "offline", Imported: true}
		a.Pinned, a.ListProjectID = idx.Pinned, idx.ListProjectID
		if idx.Alias != "" {
			a.Title = idx.Alias
		}
		if a.Title == "" {
			a.Title = r.thread
		}
	} else if a.ProjectID != r.project.ID || a.Archived || a.archiving || a.PendingNative || a.ExecutionID != "" || a.State != "offline" && a.State != "ready" || a.Namespace != "" && (a.Profile != r.profile || (a.Provider != r.provider && !desktop) || a.Program != r.info.Path) {
		return "", changed
	}
	if r.info.Agent == "codex" && a.CodexProject != "" && a.CodexProject != r.sourceID {
		return "", stale
	}
	legacy := a.Profile == "local-index"
	if r.acpTools != nil && r.coverage == "full" && !legacy && !fresh {
		if e := s.reconcileACP(a, r); e != nil {
			return "", e
		}
	}
	prior, next := dialogue(a.Items), dialogue(r.items)
	if r.coverage == "full" {
		if len(prior) > len(next) || legacy && len(prior) == 0 {
			if r.zBranch {
				return "", errZFork
			}
			return "", errors.New("原端历史尚未对齐，已保留本地记录")
		}
		for i, v := range prior {
			if !sameMessage(v, next[i]) || desktop && !sameZIdentity(v, next[i]) {
				if r.zBranch {
					return "", errZFork
				}
				return "", errors.New("原端历史有变化，请核对来源，已保留原记录")
			}
		}
	} else if legacy {
		return "", stale
	}
	if legacy {
		a.Items = nil
		a.index = map[string]int{}
	}
	if r.coverage == "full" {
		appendHistory := func(offset int, items []Item) {
			for i, it := range items {
				for _, tool := range r.acpTools[offset+i] {
					a.put(*tool)
				}
				a.put(it)
			}
			for _, tool := range r.acpTools[offset+len(items)] {
				a.put(*tool)
			}
		}
		if legacy || fresh {
			appendHistory(0, r.items)
		} else if len(next) > len(prior) {
			a.observation = turnObservation{}
			if a.link != nil {
				a.disconnect("原端已有新消息，请阅读后继续")
			}
			appendHistory(len(prior), next[len(prior):])
		}
	}
	a.mergeBoardAlias = legacy
	if r.info.Agent == "codex" {
		a.CodexProject = r.sourceID
		if a.NativeState == "missing" || a.NativeState == "unavailable" {
			a.NativeState, a.NativeReason, a.Notice = "", "", ""
		}
	}
	a.Namespace = r.namespace
	a.Detached = false
	a.Coverage = r.coverage
	a.Program = r.info.Path
	a.Installation = r.info
	a.Version = r.info.Version
	a.Profile = r.profile
	a.Provider = r.provider
	if r.model != "" && a.Model != r.model {
		a.usage = nil
		a.Model = r.model
	}
	a.nativeActivity = parseActivity(r.updated)
	if fresh || legacy {
		a.Notice = ""
	}
	if err := s.commit(a, nil); err != nil {
		return "", err
	}
	if fresh {
		s.sessions[a.ID] = a
		s.order = append(s.order, a.ID)
	}
	return a.ID, nil
}
func (s *Service) DetachNative(id string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	a := s.sessions[id]
	if s.closed || s.broken || a == nil || a.Namespace == "" || a.Removed || a.Detached || a.Archived || a.archiving ||
		a.checking || a.PendingNative || len(a.Queue) > 0 || a.ExecutionID != "" || a.State != "offline" && a.State != "ready" {
		return stale
	}
	if a.State == "ready" {
		a.disconnect("")
	}
	a.Detached = true
	return s.commit(a, nil)
}

// A single explicit send may reopen its original binding. No delayed send
// survives a failed handshake, a changed transcript, a restart or a timeout.
func (s *Service) prepareNativeSend(c *Command) error {
	s.reportStage(c, "check")
	start := time.Now()
	defer func() { c.checkMs = time.Since(start).Milliseconds() }()
	s.mu.Lock()
	a := s.sessions[c.Session]
	joining := a != nil && a.link != nil && a.link.warm && c.Agent == "codex" && (a.State == "connecting" || a.State == "ready")
	if c.attempt != nil {
		// A ready desktop binding still launches a fresh ZCode runtime per turn.
		readyDesktop := a != nil && a.State == "ready" && c.Agent == "zcode" && a.Namespace != "" && a.Program == c.Program && zDesktopLayout(a.Program)
		if a == nil || a.Planner || (!joining && !readyDesktop && a.State != "offline") || a.NativeState == "deleted" || a.NativeState == "archived" || a.NativeState == "missing" || a.NativeState == "unavailable" || a.Imported && a.Namespace == "" || a.archiving || a.ExecutionID != "" {
			s.mu.Unlock()
			return errors.New("请先核对原线程状态")
		}
		if a.PendingNative || a.unconfirmed() || a.waiting() || len(a.Queue) > 0 {
			s.mu.Unlock()
			return errors.New("请先恢复连接并核对待处理消息")
		}
		if _, err := s.bind(c.ProjectID, c.Directory); err != nil {
			s.mu.Unlock()
			return err
		}
	}
	if a == nil || a.Namespace == "" && c.attempt == nil {
		s.mu.Unlock()
		return nil
	}
	if a.Detached || a.Archived || a.Thread == "" || a.Installation.Agent != c.Agent || a.Program != c.Program || a.Directory != c.Directory || a.ProjectID != c.ProjectID || a.PendingNative || a.checking || len(a.Queue) > 0 {
		s.mu.Unlock()
		return stale
	}
	n, splits := len(a.Items), a.acpSplits
	thread, namespace := a.Thread, a.Namespace
	linked := namespace != ""
	prior := dialogue(a.Items)
	model := a.Model
	isCodex := linked && c.Agent == "codex"
	cold := a.State == "offline" || joining && a.State == "connecting"
	if isCodex {
		c.checkPath = "resume"
		prefs, e := s.preferences()
		if e != nil || prefs.Products["codex"].Disconnected {
			s.mu.Unlock()
			return stale
		}
	}
	a.checking = true
	s.mu.Unlock()
	defer func() { s.mu.Lock(); a.checking = false; s.mu.Unlock() }()
	if linked && c.Agent == "zcode" && zDesktopLayout(c.Program) {
		profile, err := zDesktopProfile(c.Program)
		if err != nil {
			return err
		}
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		if profile.space() != namespace {
			return errZSource
		}
		if err = s.checkZ(ctx, profile, "续聊预检", thread, c.Directory, 0, nil); err != nil {
			return err
		}
	}
	if linked && (!isCodex || !cold) {
		s.reportStage(c, "history")
		verified := false
		if isCodex {
			var err error
			verified, err = s.verifyConnectedCodex(a, &c.checkPath)
			if err != nil {
				return err
			}
		}
		if !verified {
			c.checkPath = "refresh"
			if err := s.RefreshNative(c.Session); err != nil {
				return err
			}
		}
	}
	s.mu.Lock()
	offline := a.State == "offline"
	// A verified split adds rows but no new content. Still stop on any
	// additional native messages or model change.
	if delta := a.acpSplits - splits; delta > 0 {
		n += delta
		if len(a.Items) == n {
			prior = dialogue(a.Items)
		}
	}
	changed := len(a.Items) != n || a.Model != model
	s.mu.Unlock()
	if !changed && (offline || cold) {
		s.reportStage(c, "restore")
	}
	if !changed && offline {
		if _, e := s.dispatch(Command{ID: uid(), Session: c.Session, Action: "resume", Agent: c.Agent, Program: c.Program, ProjectID: c.ProjectID, Directory: c.Directory}, nil); e != nil {
			return e
		}
	}
	deadline := time.Now().Add(45 * time.Second)
	for {
		s.mu.Lock()
		state, notice, count := a.State, a.Notice, len(a.Items)
		modelChanged := model != "" && model != a.Model
		var ready, stopped <-chan struct{}
		if state == "connecting" && a.link != nil {
			ready, stopped = a.link.ready, a.link.stopped
		}
		if state == "ready" && (c.attempt != nil || isCodex) {
			if a.Thread != thread || a.ProjectID != c.ProjectID || a.Program != c.Program || a.Directory != c.Directory || a.Installation.Agent != c.Agent {
				s.mu.Unlock()
				return stale
			}
			current := dialogue(a.Items)
			if len(current) != len(prior) {
				s.mu.Unlock()
				return errors.New("原会话有新消息，请先核对")
			}
			for j, it := range prior {
				if !sameMessage(it, current[j]) {
					s.mu.Unlock()
					return errors.New("原会话内容已变化，请先核对")
				}
			}
			if isCodex {
				c.verified = a.seq
			}
			if c.attempt != nil {
				c.attempt.revision = a.seq
			}
		}
		s.mu.Unlock()
		if modelChanged {
			return errors.New("原端模型已变化，请核对后再发送。草稿已保留")
		}
		if count != n {
			return errors.New("原端有新消息，请阅读后再发送。草稿已保留")
		}
		if state == "ready" {
			return nil
		}
		if state != "connecting" || time.Now().After(deadline) {
			if notice != "" {
				return errors.New(notice)
			}
			return stale
		}
		if ready != nil {
			select {
			case <-ready:
			case <-stopped:
				return stale
			case <-time.After(time.Until(deadline)):
				return stale
			}
		} else {
			time.Sleep(60 * time.Millisecond)
		}
	}
}
