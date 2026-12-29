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

// Reuse the isolated board walkthrough's sessions after its ordinary board
// journey. No agent, program or scheduler is started by this capture.
func (s *Service) CaptureBotBoard() (string, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.directory != filepath.Join(os.Getenv("ARGUS_BOARD_CAPTURE_HOME"), ".argus", "conversation") || len(s.order) < 42 {
		return "", stale
	}
	b := ProjectBot{ID: uid(), Name: "研发问题跟进", ProjectID: s.sessions[s.order[0]].ProjectID, Revision: 1, Limit: 3}
	tx, err := s.db.Begin()
	if err != nil {
		return "", err
	}
	defer tx.Rollback()
	if _, err = tx.Exec("INSERT INTO project_bots VALUES(?,?,1,?)", b.ID, b.ProjectID, string(encode(b))); err != nil {
		return "", err
	}
	board, err := ensureBotBoard(tx, b)
	if err != nil {
		return "", err
	}
	now := time.Now().UnixMilli()
	for i, topic := range []struct {
		title    string
		children []int
	}{
		{"上线准备", []int{0, 1, 2, 3, 5}},
		{"桌面端体验优化", []int{6, 7, 8}},
		{"灰度策略讨论", nil},
		{"版本回归巡检", []int{9, 10, 11, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29}},
		{"登录体验", []int{4}},
		{"历史工单清理", []int{30, 41}},
	} {
		stamp := now - int64(i)*600000
		id, batch := uid(), uid()
		if _, err = tx.Exec("INSERT INTO bot_conversations(id,bot,title,active) VALUES(?,?,?,?)", id, b.ID, topic.title, stamp); err != nil {
			return "", err
		}
		if len(topic.children) == 0 {
			continue
		}
		record := Batch{ID: batch, BotID: b.ID, ConversationID: id, ProjectID: b.ProjectID, Revision: 1, State: "completed"}
		if _, err = tx.Exec("INSERT INTO bot_batches VALUES(?,?,1,?)", batch, b.ID, string(encode(record))); err != nil {
			return "", err
		}
		if _, err = tx.Exec("INSERT INTO bot_links VALUES(?,?)", batch, id); err != nil {
			return "", err
		}
		for _, index := range topic.children {
			a := s.sessions[s.order[index]]
			a.BatchID, a.TaskID = batch, uid()
			a.Activity = stamp
			if a.observation.At > 0 {
				a.observation.At = stamp
			}
			for j := range a.Decisions {
				a.Decisions[j].WaitingSince = stamp
			}
		}
	}
	return board, tx.Commit()
}
