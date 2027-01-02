package live

import (
	"context"
	"encoding/json"
	"os"
	"os/exec"
	"strings"
	"testing"
	"testing/synctest"
	"time"

	"argus.local/desktop/internal/agent"
)

// Exercise one uninterrupted conversation. Virtual time allows a multi-minute
// tool operation and continued output without slowing down the Windows suite.
func TestAgyContinuousProgress(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		var trace promptTrace
		ctx, cancel := trace.turnContext(true)
		defer cancel()
		trace.progress("submit")
		for _, kind := range []string{"agent_message_chunk", "tool_call", "tool_call_update", "agent_thought_chunk", "agent_message_chunk"} {
			time.Sleep(3 * time.Minute)
			trace.progress(kind)
		}
		synctest.Wait()
		if ctx.Err() != nil || trace.main.TextChunks != 2 || trace.main.ToolEvents != 2 || *trace.main.LastTextMs != (15*time.Minute).Milliseconds() {
			t.Fatal("lost ongoing generation")
		}
	})
}

func TestAgyOrdinaryConversation(t *testing.T) {
	if scenario := os.Getenv("ARGUS_AGY_ORDINARY"); scenario != "" {
		ordinaryPeer(scenario)
		os.Exit(0)
	}
	root := t.TempDir()
	t.Setenv("HOME", root)
	t.Setenv("USERPROFILE", root)
	s, err := open(root, []string{})
	if err != nil {
		t.Fatal(err)
	}
	defer Close(s)
	s.connection = func(ctx context.Context, n *nativeTurn) *exec.Cmd {
		cmd := exec.CommandContext(ctx, os.Args[0], "-test.run=^TestAgyOrdinaryConversation$")
		cmd.Dir = n.root
		cmd.Env = append(os.Environ(), "ARGUS_AGY_ORDINARY="+n.text)
		return cmd
	}
	s.catalog = agent.New(agyFixture{})
	cmd := Command{Program: os.Args[0], Agent: "agy", Action: "new", Directory: s.directory, ProjectID: useDefaultProject(t, s).ID}
	for i, scenario := range []string{"short", "stream", "tools"} {
		cmd.ID, cmd.Text = uid(), scenario
		id, e := s.Dispatch(cmd)
		if e != nil {
			t.Fatal(e)
		}
		cmd.Session, cmd.Action = id, "send"
		for end := time.Now().Add(10 * time.Second); ; {
			snap, e := s.Snapshot()
			if e != nil {
				t.Fatal(e)
			}
			a := snap.Sessions[0]
			if a.State == "ready" {
				if scenario == "tools" {
					last := a.Messages[len(a.Messages)-3:]
					if last[0].Role != "assistant" || last[0].Text != strings.Repeat("progress ", 20) || last[0].State != "complete" || last[1].Role != "tool" || last[1].Text != "Read completed" || last[2].Role != "assistant" || last[2].Text != strings.Repeat("progress ", 380) || last[2].State != "complete" {
						t.Fatal("tool and reply order")
					}
				}
				var r *promptReceipt
				prompts := 0
				for _, item := range a.Messages {
					if item.Role == "user" {
						prompts++
						r = item.ACPReceipt
					}
				}
				if a.Thread != "ordinary" || prompts != i+1 || r == nil || r.Reason != "end_turn" || r.StopReason != "end_turn" || r.Source != "remote" || r.Process != "cleanup" || r.FirstTextMs == nil || r.LastTextMs == nil || *r.FirstTextMs > *r.LastTextMs || r.TotalMs < *r.LastTextMs || r.TextChunks != []int{1, 4, 20}[i] || r.ToolEvents != []int{0, 0, 2}[i] {
					t.Fatalf("turn %d: %s %+v", i+1, a.Notice, r)
				}
				t.Logf("turn %d: first=%dms last=%dms total=%dms chunks=%d tools=%d stop=%s process=%s", i+1, *r.FirstTextMs, *r.LastTextMs, r.TotalMs, r.TextChunks, r.ToolEvents, r.StopReason, r.Process)
				break
			}
			if time.Now().After(end) {
				t.Fatal(a.State, a.Notice)
			}
			time.Sleep(20 * time.Millisecond)
		}
	}
}

func ordinaryPeer(scenario string) {
	dec, enc := json.NewDecoder(os.Stdin), json.NewEncoder(os.Stdout)
	var m struct {
		ID     int
		Method string
		Params struct{ SessionID string }
	}
	receive := func(method string) {
		if dec.Decode(&m) != nil || m.Method != method {
			os.Exit(1)
		}
	}
	reply := func(result object) { enc.Encode(object{"jsonrpc": "2.0", "id": m.ID, "result": result}) }
	update := func(data object) {
		enc.Encode(object{"jsonrpc": "2.0", "method": "session/update", "params": object{"sessionId": "ordinary", "update": data}})
	}
	receive("initialize")
	reply(object{"protocolVersion": 1, "agentInfo": object{"name": "Antigravity ACP Server"}, "agentCapabilities": object{"sessionCapabilities": object{"resume": object{}}}})
	if scenario == "short" {
		receive("session/new")
	} else {
		receive("session/resume")
		if m.Params.SessionID != "ordinary" {
			os.Exit(2)
		}
	}
	reply(object{"sessionId": "ordinary", "configOptions": []object{{"id": "model", "currentValue": "fixture"}}})
	receive("session/prompt")
	if m.Params.SessionID != "ordinary" {
		os.Exit(3)
	}
	count := map[string]int{"short": 1, "stream": 4, "tools": 20}[scenario]
	for i := 0; i < count; i++ {
		if scenario == "tools" && i == 1 {
			update(object{"sessionUpdate": "tool_call", "toolCallId": "inspect", "title": "Read", "status": "in_progress"})
			update(object{"sessionUpdate": "tool_call_update", "toolCallId": "inspect", "status": "completed"})
		}
		update(object{"sessionUpdate": "agent_message_chunk", "content": object{"type": "text", "text": strings.Repeat("progress ", count)}})
		time.Sleep(10 * time.Millisecond)
	}
	reply(object{"stopReason": "end_turn"})
}
