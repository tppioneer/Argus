//go:build argus_capture

package live

import (
	"argus.local/desktop/internal/agent"
	"fmt"
	"os"
	"path/filepath"
	"time"
)

// Synthetic upstream data in a disposable capture profile only. The normal
// executable has neither this binding nor these sessions.
func (s *Service) CaptureBoardSessions() ([]string, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.directory != filepath.Join(os.Getenv("ARGUS_BOARD_CAPTURE_HOME"), ".argus", "conversation") || len(s.sessions) != 0 {
		return nil, stale
	}
	project := func(name string) (Project, error) {
		dir := filepath.Join(filepath.Dir(s.directory), name)
		if err := os.MkdirAll(dir, 0700); err != nil {
			return Project{}, err
		}
		return s.register(dir)
	}
	second, err := project("GitNexus")
	if err != nil {
		return nil, err
	}
	first, err := project("Argus")
	if err != nil {
		return nil, err
	}
	type sample struct {
		title, product, summary, group string
		mins                           int
	}
	rows := []sample{
		{"用户访谈整理", "codex", "已从 12 份访谈中提炼出 4 个高频问题。", "done", 18},
		{"首页布局优化", "dsh", "正在调整窄屏下导航栏的折叠方式。", "run", 0},
		{"发布计划", "opencode", "周五直接发布，还是等灰度验证结束？", "wait", 6},
		{"支付接口联调", "agy", "已通过 8 项校验，正在验证退款回调。", "run", 1},
		{"登录方案确认", "codex", "登录过期后，是否保留当前页面？", "wait", 3},
		{"测试报告", "zcode", "42 个回归用例全部通过，报告已生成。", "done", 12},
		{"配置文件迁移", "opencode", "已完成旧版配置的兼容性检查。", "done", 21},
		{"图片上传优化", "dsh", "正在压缩附件并核对预览清晰度。", "run", 2},
		{"搜索性能分析", "opencode", "正在对比两种索引的查询耗时。", "run", 5},
		{"导出记录分页", "zcode", "正在检查末页数据和分页总数。", "run", 4},
		{"通知中心适配", "agy", "通知分组与已读状态已同步。", "done", 9},
		{"接口超时排查", "codex", "正在核对网关和上游服务的超时时间。", "run", 2},
		{"数据导入策略", "dsh", "遇到同名项目时，合并还是跳过？", "wait", 8},
		{"日志脱敏范围", "agy", "诊断包里是否保留仓库名称？", "wait", 2},
	}
	labels := []string{"接口重试策略", "合并请求检视", "主窗口布局", "搜索结果排序", "项目图标", "快捷提交", "日志导出", "重复任务处理", "默认分支", "缓存迁移", "代理设置"}
	for i := 14; i < 60; i++ {
		r := sample{fmt.Sprintf("会话恢复验证 · %02d", i+1), []string{"agy", "codex", "opencode", "dsh", "zcode"}[i%5], "已完成历史记录与执行回执的核对。", "done", 22 + i}
		if i < 18 || i >= 41 && i < 50 {
			r.group = "run"
			r.summary = "正在核对会话状态与任务记录。"
		}
		if i >= 30 && i < 41 {
			r.group = "wait"
			r.title = labels[i-30]
			r.summary = "是否沿用项目现有设置？"
			r.mins = 10 + i - 30
		}
		rows = append(rows, r)
	}
	keys := []string{}
	for i, r := range rows {
		p := first
		if i >= 12 && i < 30 {
			p = second
		}
		a := newSession()
		a.Session = Session{ID: uid(), Title: r.title, ProjectID: p.ID, Directory: p.Directory, Thread: uid(), Turn: uid(), ExecutionID: uid(), State: "running", Model: "gpt-5.4", Installation: agent.Installation{Agent: r.product, Features: agent.Features{Text: true, ReadOnly: true, Questions: true, Queue: true, Steer: true}}}
		s.sessions[a.ID] = a
		s.order = append(s.order, a.ID)
		now := time.Now().Add(-time.Duration(r.mins) * time.Minute).UnixMilli()
		key := uid()
		text := "请检查" + r.title
		if i == 4 {
			text = "帮我梳理登录态过期后的交互，先确认方案再修改。"
		}
		a.put(Item{ID: key, ExecutionID: a.ExecutionID, Role: "user", Turn: a.Turn, State: "recorded", Text: text})
		a.nativeActivity = now
		if err := s.commit(a, &Command{ID: key, Action: "new"}); err != nil {
			return nil, err
		}
		summary := r.summary
		if r.group == "wait" {
			summary = "建议保留站内页面地址，重新登录后返回原页面。未提交的表单内容可以继续保留在当前窗口。"
			ask := uid()
			since := now
			if i == 2 || i == 4 || i == 12 {
				since -= 10 * 60 * 1000
			}
			if i >= 30 {
				since = time.Now().Add(-time.Duration(41-i) * time.Minute).UnixMilli()
			}
			a.Decisions = []Decision{{ID: ask, Revision: 1, Kind: "question", State: "pending", SessionID: a.ID, ExecutionID: a.ExecutionID, Turn: a.Turn, Scope: uid(), Blocking: true, WaitingSince: since, Questions: []Question{{ID: "q", Question: r.summary, IsOther: true, Options: []Option{{Label: "保留当前页面，重新登录后返回（推荐）"}, {Label: "重新登录后回到首页"}}}}}}
			a.requests = map[string]string{ask: ask}
			a.pendingAnswer = &nativeAnswer{ask, make(chan map[string]string, 1)}
		}
		if i == 4 {
			a.put(Item{ID: uid(), Role: "assistant", Turn: a.Turn, State: "complete", Text: "已核对登录回调。目前会话过期后，用户重新登录会回到首页，正在查看的页面也会丢失。"})
			a.put(Item{ID: uid(), Role: "user", Turn: a.Turn, State: "recorded", Text: "用户正在编辑表单时，希望尽量少打断。你建议怎么处理？"})
		}
		a.put(Item{ID: uid(), Role: "assistant", Turn: a.Turn, State: "complete", Text: summary})
		if r.group == "done" {
			a.transition(a.ExecutionID, "completed")
			a.ExecutionID = ""
			a.Turn = ""
			a.State = "ready"
		}
		a.nativeActivity = now
		if err := s.commit(a, nil); err != nil {
			return nil, err
		}
		keys = append(keys, boardKey(a))
	}
	return keys, nil
}

func (s *Service) CaptureBoardProgress() error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.directory != filepath.Join(os.Getenv("ARGUS_BOARD_CAPTURE_HOME"), ".argus", "conversation") {
		return stale
	}
	for _, a := range s.sessions {
		if a.Title != "登录方案确认" || a.pendingAnswer == nil || len(a.Decisions) != 1 || a.Decisions[0].State != "submitted" {
			continue
		}
		select {
		case <-a.pendingAnswer.answers:
		default:
			return stale
		}
		a.pendingAnswer = nil
		a.Decisions[0].State = "delivered"
		a.Decisions[0].Revision++
		a.put(Item{ID: uid(), Role: "assistant", Turn: a.Turn, State: "streaming", Text: "已收到，正在更新登录后的返回逻辑。"})
		return s.commit(a, nil)
	}
	return stale
}

// CaptureOriginalBoards exercises the shipping SQLite index, projection and
// navigation with deterministic source evidence, without user credentials.
func (s *Service) CaptureOriginalBoards() error {
	s.mu.Lock()
	if s.directory != filepath.Join(os.Getenv("ARGUS_BOARD_CAPTURE_HOME"), ".argus", "conversation") || len(s.observers) > 0 {
		s.mu.Unlock()
		return stale
	}
	var p Project
	for _, item := range s.projects {
		if item.Name == "Argus" {
			p = item
		}
	}
	prefs, err := s.preferences()
	if err != nil || p.ID == "" {
		s.mu.Unlock()
		return stale
	}
	now := time.Now().UnixMilli()
	plan := &catalogPlan{p: p, cfg: subscription{Updated: now, Revision: uid()}}
	members := []string{}
	sources := map[string]*observer{}
	for i, row := range []struct {
		agent, title, status string
		sample               sample
	}{
		{"codex", "支付接口联调", "App Server 快照 · 每 10 秒更新", sampled("run", "进行中", "App Server 快照 · 原端正在执行")},
		{"opencode-acp", "发布计划", "事件流已连接 · 10 秒校正", sampled("wait", "等待回复", "请回 OpenCode 原端回答问题")},
		{"dsh", "首页布局优化", "Host 快照 · 每 10 秒更新", sampled("run", "进行中", "Host 快照 · 原端正在执行")},
		{"agy", "登录方案确认", "已收到原端事件 · 有效期 30 秒", signalSample(hookSignal{now, "activity"})},
		{"zcode", "测试报告", "已收到原端事件 · 有效期 30 秒", signalSample(hookSignal{now, "stop"})},
	} {
		token := digest([]byte(uid()))
		src := sourceScope{SubscriptionSource: SubscriptionSource{Token: token, Agent: row.agent, Label: "按目录归组", Selected: true, Count: 1}, Namespace: uid()}
		thread := uid()
		id := indexKey(src.Agent, src.Namespace, thread)
		plan.cfg.Sources = append(plan.cfg.Sources, src)
		plan.rows = append(plan.rows, indexRecord{IndexItem: IndexItem{ID: id, Agent: src.Agent, Title: row.title, Updated: now - int64(i)*60000}, Source: token, Namespace: src.Namespace, Thread: thread})
		members = append(members, "i/"+id)
		w := &observer{scope: observationScope{ObservationSource: ObservationSource{Directory: p.Directory}, namespace: src.Namespace, threads: map[string]string{thread: id}}, cancel: func() {}, readings: samples{thread: row.sample}, observed: now, status: row.status}
		if i >= 3 {
			exe, _ := os.Executable()
			w.snippet = hookConfig(src.Agent, token, exe)
		}
		sources[token] = w
	}
	err = s.persistPlans([]*catalogPlan{plan}, prefs, true)
	s.mu.Unlock()
	if err != nil {
		return err
	}
	if _, err = s.SaveBoard(Board{Name: "原端会话", View: "full", Members: members}); err != nil {
		return err
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	s.observers = sources
	s.boardCache = boardCache{}
	return nil
}

// Only in the isolated WebView2 runner. Alternate the in-memory fixture's
// execution status so the real delta reader and React paint are measured.
func (s *Service) CaptureBoardPulse(active bool) (int64, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.directory != filepath.Join(os.Getenv("ARGUS_BOARD_CAPTURE_HOME"), ".argus", "conversation") {
		return 0, stale
	}
	for _, a := range s.sessions {
		if a.Title == "用户访谈整理" {
			a.ExecutionID = ""
			a.State = "ready"
			if active {
				a.ExecutionID = uid()
				a.State = "running"
			}
			s.boardCache.seq = -1
			return time.Now().UnixMilli(), nil
		}
	}
	return 0, stale
}
