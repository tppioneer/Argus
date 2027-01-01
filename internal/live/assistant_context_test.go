package live

import (
	"fmt"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

// Official App Server, isolated temp repository and scripted Responses. Each
// following request must contain the previous call's real result.
func TestProjectAssistantContext(t *testing.T) {
	steps := []struct {
		name string
		args object
		want string
	}{
		{"list_files", object{}, "policy.go"},
		{"search_code", object{"query": "choosePolicy"}, "choosePolicy()"},
		{"read_file", object{"path": "policy.go", "line": 2}, "KeepExisting"},
		{"git_history", object{"path": "policy.go"}, "retain policy"},
	}
	s, id, _, _ := assistantFixture(t, func(body string, n int) object {
		if n > 1 && n <= len(steps)+1 && !strings.Contains(body, steps[n-2].want) {
			t.Errorf("missing %s result", steps[n-2].name)
		}
		if n <= len(steps) {
			step := steps[n-1]
			return object{"type": "function_call", "namespace": "mcp__argus", "name": step.name, "call_id": fmt.Sprint("call_read_", n), "arguments": string(encode(step.args))}
		}
		return object{"findings": []object{{"kind": "fact", "text": "沿用既有策略。", "refs": []int{2, 3}}}}
	})
	defer Close(s)
	for _, args := range [][]string{{"init", "-b", "main"}, {"config", "user.name", "Argus"}, {"config", "user.email", "test@example.invalid"}} {
		if _, e := gitAt(s.directory, args...); e != nil {
			t.Fatal(e)
		}
	}
	if e := os.WriteFile(filepath.Join(s.directory, "policy.go"), []byte("package policy\nfunc choosePolicy() string {\n return \"KeepExisting\"\n}\n"), 0600); e != nil {
		t.Fatal(e)
	}
	for _, args := range [][]string{{"add", "policy.go"}, {"commit", "-m", "retain policy"}} {
		if _, e := gitAt(s.directory, args...); e != nil {
			t.Fatal(e)
		}
	}
	cfg := AssistantConfig{Enabled: true, ContextVersion: 1, Agent: "codex", Program: os.Getenv("ARGUS_TEST_CODEX"), Model: "gpt-5.4", Mode: "demand"}
	if _, e := s.SaveProjectWithAssistant(id, "", "订单系统", "orbit", cfg); e != nil {
		t.Fatal(e)
	}
	if _, e := s.AskProjectAssistant(id, 1, "项目如何选择策略？"); e != nil {
		t.Fatal(e)
	}
	for start := time.Now(); time.Since(start) < 30*time.Second; time.Sleep(80 * time.Millisecond) {
		v, e := s.ReadProjectAssistant(id)
		if e != nil || v.Problem != "" {
			t.Fatal(e, v.Problem)
		}
		if v.Busy {
			continue
		}
		if len(v.Activity) != 1 || len(v.Activity[0].Reads) != 4 || len(v.Activity[0].Sources) != 2 || len(v.Activity[0].Findings) != 1 {
			t.Fatal(v.Activity)
		}
		t.Log(v.Activity[0].Reads)
		return
	}
	t.Fatal("等待项目答复")
}

// Read only the original turns owned by this project through the live MCP channel.
func TestProjectAssistantConversationTools(t *testing.T) {
	var thread atomic.Value
	steps := []string{"list_sessions", "list_active_tasks", "search_sessions", "get_session_context", "read_session"}
	s, p, _, _ := assistantFixture(t, func(body string, n int) object {
		if n > 1 && !strings.Contains(body, "call_thread_") {
			t.Error("missing tool response")
		}
		if n <= len(steps) {
			name := steps[n-1]
			args := object{}
			switch name {
			case "read_session", "get_session_context":
				args["session"] = thread.Load().(string)
			case "search_sessions":
				args["query"] = "支付回调"
			}
			return object{"type": "function_call", "namespace": "mcp__argus", "name": name, "call_id": fmt.Sprint("call_thread_", n), "arguments": string(encode(args))}
		}
		if !strings.Contains(body, `\"role\":\"user\"`) || !strings.Contains(body, `\"role\":\"assistant\"`) {
			t.Error("missing conversation page")
		}
		return object{"findings": []object{{"kind": "fact", "text": "项目会话提到支付回调。", "refs": []int{1}}}}
	})
	defer Close(s)
	cfg := AssistantConfig{Enabled: true, ContextVersion: 1, Agent: "codex", Program: os.Getenv("ARGUS_TEST_CODEX"), Model: "gpt-5.4", Mode: "demand"}
	if _, e := s.SaveProjectWithAssistant(p, "", "订单系统", "orbit", cfg); e != nil {
		t.Fatal(e)
	}
	sid, e := s.Dispatch(Command{Action: "new", ID: uid(), ProjectID: p, Directory: s.directory, Agent: "codex", Program: cfg.Program, Model: cfg.Model, Text: "核对支付回调的幂等实现"})
	if e != nil {
		t.Fatal(e)
	}
	thread.Store(sid)
	asked := false
	for start := time.Now(); time.Since(start) < 35*time.Second; time.Sleep(80 * time.Millisecond) {
		v, e := s.ReadProjectAssistant(p)
		if e != nil || v.Problem != "" {
			t.Fatal(e, v.Problem)
		}
		if !asked && len(v.Sessions) == 1 && v.Sessions[0].Phase == "已回复" {
			if _, e = s.AskProjectAssistant(p, 1, "查找关联任务及原始要求。"); e != nil {
				t.Fatal(e)
			}
			asked = true
			continue
		}
		if asked && !v.Busy {
			if len(v.Activity) != 1 || !slices.Equal(v.Activity[0].Reads, steps) || len(v.Activity[0].Findings) != 1 || v.Activity[0].Findings[0].Refs[0].SessionID != sid {
				t.Fatal(v.Activity)
			}
			t.Log(v.Activity[0].Reads)
			return
		}
	}
	t.Fatal("等待会话来源")
}
