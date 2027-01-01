package live

import (
	"os"
	"path/filepath"
	"testing"
	"time"

	"argus.local/desktop/internal/agent"
)

func TestAssistantSyncedReferences(t *testing.T) {
	s, e := open(t.TempDir(), nil)
	if e != nil {
		t.Fatal(e)
	}
	defer Close(s)
	p := useDefaultProject(t, s)
	item := nativeRow{project: p, info: agent.Installation{Agent: "opencode-acp", Path: "fixture"}, namespace: "store", profile: "profile", thread: "ordinary", coverage: "full", title: "窗口尺寸", items: []Item{{ID: "m1", Role: "user", State: "recorded", Text: "在哪里改窗口尺寸？"}, {ID: "m2", Role: "assistant", State: "complete", Text: "在设置中心选择启动窗口。"}}}
	id, e := s.bindNative(item, "", 0)
	if e != nil {
		t.Fatal(e)
	}
	c := AssistantConfig{Enabled: true, ContextVersion: 1, IncludeSynced: true, Mode: "demand"}
	r := &assistantRun{project: p.ID, config: c}
	res, e := s.contextSessions(r, "search_sessions", contextArgs{Query: "启动窗口"})
	if e != nil {
		t.Fatal(e)
	}
	hits := res["items"].([]object)
	if len(hits) != 1 || hits[0]["source"] != "synced" || hits[0]["session"] != id || hits[0]["message"] != "m2" || r.refs[0].Phase != "同步历史" {
		t.Fatal(hits)
	}
	t.Log("synced reference", hits[0]["source"], hits[0]["message"])
}

func TestAssistantGitWorktree(t *testing.T) {
	repo := t.TempDir()
	wt := filepath.Join(t.TempDir(), "checkout")
	git := func(args ...string) {
		if _, err := gitAt(repo, args...); err != nil {
			t.Fatal(err)
		}
	}
	git("init", "-b", "main")
	git("config", "user.name", "Argus")
	git("config", "user.email", "test@example.invalid")
	if err := os.WriteFile(filepath.Join(repo, "ui.go"), []byte("package ui\nfunc PickWindow() {}\n"), 0600); err != nil {
		t.Fatal(err)
	}
	git("add", "ui.go")
	git("commit", "-m", "UI-42 · Add PickWindow")
	git("worktree", "add", "-b", "view", wt)
	page, e := readContextPage(Project{Directory: wt}, &projectLibrary{}, "git_history", contextArgs{Path: "ui.go", Symbol: "PickWindow"})
	if e != nil || len(page.items) != 1 || page.items[0].Excerpt != "UI-42 · Add PickWindow" {
		t.Fatal(e, page)
	}
}

func TestProjectAssistantToolCheck(t *testing.T) {
	s, p, _, _ := assistantFixture(t, func(_ string, n int) object {
		if n == 1 {
			return object{"type": "function_call", "namespace": "mcp__argus", "name": "list_files", "call_id": "call_list", "arguments": `{"query":"README"}`}
		}
		return object{"findings": []object{{"kind": "fact", "text": "已读取目录", "refs": []int{1}}}}
	})
	defer Close(s)
	cfg := AssistantConfig{Enabled: true, ContextVersion: 1, Agent: "codex", Program: os.Getenv("ARGUS_TEST_CODEX"), Model: "gpt-5.4", Mode: "demand"}
	if _, e := s.SaveProjectWithAssistant(p, "", "订单系统", "orbit", cfg); e != nil {
		t.Fatal(e)
	}
	if _, e := s.AskProjectAssistant(p, 1, toolCheckQuestion); e != nil {
		t.Fatal(e)
	}
	for start := time.Now(); time.Since(start) < 25*time.Second; time.Sleep(60 * time.Millisecond) {
		v, e := s.ReadProjectAssistant(p)
		if e != nil || v.Problem != "" {
			t.Fatal(e, v.Problem)
		}
		if v.Busy {
			continue
		}
		if len(v.Activity) != 1 || v.Activity[0].VerifiedReads != 1 {
			t.Fatal(v)
		}
		return
	}
	t.Fatal("未收到只读工具结果")
}

// Resume a previously saved receipt and complete one user-requested review.
func TestProjectAssistantResumeReview(t *testing.T) {
	s, p, root, calls := assistantFixture(t)
	exe := os.Getenv("ARGUS_TEST_CODEX")
	cfg := AssistantConfig{Enabled: true, ContextVersion: 1, Agent: "codex", Program: exe, Model: "gpt-5.4", Mode: "demand"}
	if _, e := s.SaveProjectWithAssistant(p, "", "订单系统", "orbit", cfg); e != nil {
		t.Fatal(e)
	}
	sid, e := s.Dispatch(Command{Action: "new", ID: uid(), Program: exe, Agent: "codex", ProjectID: p, Directory: s.directory, Model: cfg.Model, Text: "修复支付回调后运行单元测试。"})
	if e != nil {
		t.Fatal(e)
	}
	for start := time.Now(); ; time.Sleep(50 * time.Millisecond) {
		v, err := s.ReadProjectAssistant(p)
		if err != nil || time.Since(start) > 25*time.Second {
			t.Fatal(err)
		}
		if len(v.Sessions) == 1 && v.Sessions[0].Phase == "已回复" {
			break
		}
	}
	if e = s.SetAssistantMode(p, "assist", 1); e != nil {
		t.Fatal(e)
	}
	s.mu.Lock()
	x := s.subject(s.sessions[sid], p)
	tx, e := s.db.Begin()
	if e == nil {
		e = queueReview(tx, p, pendingReview{sid, x.execution, 2})
		if e == nil {
			e = tx.Commit()
		} else {
			tx.Rollback()
		}
	}
	s.mu.Unlock()
	if e != nil {
		t.Fatal(e)
	}
	Close(s)
	s, e = open(root, []string{exe})
	if e != nil {
		t.Fatal(e)
	}
	defer Close(s)
	v, e := s.ReadProjectAssistant(p)
	if e != nil || v.Pending != 1 || v.Busy || calls.Load() != 0 {
		t.Fatal(e, v)
	}
	if e = s.RetryProjectReviews(p, 2); e != nil {
		t.Fatal(e)
	}
	for start := time.Now(); ; time.Sleep(50 * time.Millisecond) {
		v, e = s.ReadProjectAssistant(p)
		if e != nil || v.Problem != "" || time.Since(start) > 25*time.Second {
			t.Fatal(e, v.Problem)
		}
		if !v.Busy {
			break
		}
	}
	if v.Pending != 0 || len(v.Activity) != 1 || v.Activity[0].Level != "action" || calls.Load() != 1 {
		t.Fatal(v, calls.Load())
	}
}

func TestAssistantQuietCopyEdit(t *testing.T) {
	s, e := open(t.TempDir(), nil)
	if e != nil {
		t.Fatal(e)
	}
	defer Close(s)
	p := useDefaultProject(t, s)
	a := newSession()
	x := &subjectEvidence{goal: "请润色这句文案，保留含义，30字以内。「按需响应时，提问后才会调用模型。」仅输出文案，不做其他操作。", answer: "按需响应模式下，仅在提问时调用模型。", execution: uid()}
	x.ID = uid()
	a.put(Item{ID: uid(), ExecutionID: x.execution, Role: "user", State: "recorded", Text: x.goal})
	a.put(Item{ID: uid(), ExecutionID: x.execution, Role: "assistant", State: "complete", Text: x.answer})
	s.helpers[p.ID] = &projectHelper{config: AssistantConfig{Enabled: true, ContextVersion: 1, Mode: "assist", Revision: 1}}
	if !localEdit(a, x) {
		t.Fatal("未识别简短文字编辑")
	}
	if err := s.quietEdit(p.ID, x, 1); err != nil {
		t.Fatal(err)
	}
	if s.AssistantBadges()[p.ID].Unread {
		t.Fatal("静默记录产生未读提醒")
	}
}
