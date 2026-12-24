package live

import (
	"context"
	"errors"
	"time"
)

type SyncPreference struct{ Scope, Source string }
type SyncRow struct {
	Token, Title, State, Reason string
	Origin                      CodexOrigin
}
type SyncPreview struct {
	Scope   string
	Rows    []SyncRow
	Origins []CodexOrigin
	Warning string
}
type SyncRequest struct {
	Project, Program, Mode, Scope string
	Tokens                        []string
}

// Auto-sync is opt-in per project, scoped to the last verified identity.
// Settings saves never overwrite this preference.
func (s *Service) SetCodexSync(project, scope, source string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	p, e := s.preferences()
	if e != nil {
		return e
	}
	if scope == "" {
		delete(p.CodexSync, project)
	} else {
		if s.syncScopes[project] != scope {
			return stale
		}
		if p.CodexSync == nil {
			p.CodexSync = map[string]SyncPreference{}
		}
		p.CodexSync[project] = SyncPreference{scope, source}
	}
	_, e = s.db.Exec("UPDATE agent_preferences SET data=?", string(encode(p)))
	return e
}

func (s *Service) SyncCodex(req SyncRequest) (SyncPreview, error) {
	out := SyncPreview{Rows: []SyncRow{}}
	s.mu.Lock()
	var project Project
	for _, p := range s.projects {
		if p.ID == req.Project {
			project = p
			break
		}
	}
	prefs, e := s.preferences()
	if e != nil || project.ID == "" || project.Hidden || !project.Available || prefs.Products["codex"].Disconnected {
		s.mu.Unlock()
		return out, errors.New("请先接入 Codex 并选择可用项目")
	}
	if s.syncProjects[project.ID] != nil {
		s.mu.Unlock()
		return out, errors.New("此项目正在同步")
	}
	if s.syncProjects == nil {
		s.syncProjects = map[string]context.CancelFunc{}
		s.syncScopes = map[string]string{}
	}
	if _, e = s.bind(project.ID, project.Directory); e != nil {
		s.mu.Unlock()
		return out, e
	}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Minute)
	defer cancel()
	s.syncProjects[project.ID] = cancel
	s.wg.Add(1)
	s.mu.Unlock()
	defer func() { s.mu.Lock(); delete(s.syncProjects, project.ID); s.mu.Unlock(); s.wg.Done() }()
	info, e := s.InspectAgent("codex", req.Program, false)
	if e != nil || info.Path != req.Program || !info.Usable() || !info.Features.ReadOnly || !info.Features.Resume {
		return out, errors.New("请检测支持原线程恢复的 Codex CLI")
	}
	auto := req.Mode == "auto"
	if req.Mode != "preview" && req.Mode != "apply" && !auto {
		return out, stale
	}
	e = withCodexHistory(ctx, info, project, func(call codexRPC, ns, profile string) error {
		scope := digest(encode([]string{project.ID, project.key, info.Path, ns, profile}))
		choice := SyncPreference{Scope: scope}
		if auto {
			choice = prefs.CodexSync[project.ID]
		}
		if auto && choice.Scope != scope || req.Mode == "apply" && req.Scope != scope {
			return errors.New("原账号、项目或安装已变化，请重新预览")
		}
		out.Scope = scope
		// Threads created here are already managed by the workbench.
		s.mu.Lock()
		owned := map[string]bool{}
		for _, a := range s.sessions {
			if !a.Imported && a.Installation.Agent == "codex" && a.Thread != "" {
				owned[a.Thread] = true
			}
		}
		s.mu.Unlock()
		want := map[string]bool{}
		for _, k := range req.Tokens {
			want[k] = true
		}
		seen := map[string]bool{}
		catalog := listOrigins(call, info.Features.NativeProjects, []Project{project})
		if choice.Source != "" && catalog == nil {
			return errors.New("无法区分来源项目，已暂停自动同步，请重新预览")
		}
		for _, origin := range catalog {
			out.Origins = append(out.Origins, origin)
		}
		token := func(thread, source string) string { return digest(encode([]string{scope, thread, source})) }
		err := walkCodex(call, info, []Project{project}, ns, profile, catalog, func(r nativeRow, why string) bool {
			if ctx.Err() != nil {
				return false
			}
			if choice.Source != "" && r.origin.Key != choice.Source {
				return true
			}
			k := token(r.thread, r.sourceID)
			if seen[r.thread] || owned[r.thread] {
				return true
			}
			seen[r.thread] = true
			if req.Mode == "apply" && !want[k] {
				return true
			}
			delete(want, k)
			title := []rune(r.title)
			if len(title) == 0 {
				title = []rune(r.thread)
			}
			row := SyncRow{k, string(title[:min(90, len(title))]), "skip", why, r.origin}
			if why == "" {
				row.Reason = readCodex(call, &r)
			}
			if row.Reason == "" {
				row.State, row.Reason = s.syncProjectRow(r, req.Mode, choice)
			}
			out.Rows = append(out.Rows, row)
			return true
		})
		if ctx.Err() != nil {
			err = errors.New("同步超时或已停止")
		}
		if err != nil {
			out.Warning = err.Error() + "，结果不完整，请重新预览"
			return nil
		}
		for k := range want {
			out.Rows = append(out.Rows, SyncRow{k, "原会话", "skip", "已归档、不可访问或不在当前项目与来源范围", CodexOrigin{}})
		}
		s.mu.Lock()
		defer s.mu.Unlock()
		if req.Mode != "apply" && choice.Source == "" {
			for _, a := range s.sessions {
				if a.ProjectID == project.ID && a.Imported && !a.Archived && !a.Detached && a.Installation.Agent == "codex" && a.Namespace == ns && !seen[a.Thread] {
					out.Rows = append(out.Rows, SyncRow{token(a.Thread, ""), a.Title, "skip", "原端未列出，可能已归档或账号不匹配，已保留本地记录", CodexOrigin{}})
				}
			}
		}
		s.syncScopes[project.ID] = scope
		return nil
	})
	return out, e
}

// No IO to Codex under the service lock. Compare the current local prefix
// again at commit time, including any work done since the preview.
func (s *Service) syncProjectRow(r nativeRow, mode string, choice SyncPreference) (string, string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	prefs, e := s.preferences()
	if e != nil || prefs.Products["codex"].Disconnected || mode == "auto" && prefs.CodexSync[r.project.ID] != choice {
		return "skip", "同步已停用"
	}
	state, id, seq := "new", "", int64(0)
	for _, a := range s.sessions {
		if a.Thread != r.thread || a.Installation.Agent != "codex" && a.Profile != "local-index" {
			continue
		}
		if !a.Imported {
			return "skip", "Argus 自建线程由原会话管理"
		}
		if a.Archived || a.Detached || a.ProjectID != r.project.ID || a.archiving || a.PendingNative || a.checking || a.ExecutionID != "" || len(a.Queue) > 0 || a.State != "offline" && a.State != "ready" {
			return "skip", "本地会话正忙、已归档、已解除关联或项目不同"
		}
		legacy := a.Profile == "local-index"
		if !legacy && (a.Namespace != r.namespace || a.Profile != r.profile || a.Program != r.info.Path || a.Provider != r.provider) {
			return "skip", "账号、安装或来源不一致"
		}
		prior, next := dialogue(a.Items), dialogue(r.items)
		if len(prior) > len(next) || legacy && len(prior) == 0 {
			return "skip", "无法核对已有记录"
		}
		for j, v := range prior {
			if !sameMessage(v, next[j]) {
				return "skip", "历史内容有变化，保留本地记录"
			}
		}
		if !legacy && len(prior) == len(next) {
			return "same", ""
		}
		state, id, seq = "update", a.ID, a.seq
		break
	}
	if mode != "preview" {
		if _, e := s.bindNative(r, id, seq); e != nil {
			return "skip", e.Error()
		}
	}
	return state, ""
}
