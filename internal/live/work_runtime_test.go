package live

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

// Exercise the installed App Server, native MCP configuration and both sides of
// the local relay. The Responses endpoint and the ticket provider are fixtures.
func TestWorkingBotRuntime(t *testing.T) {
	exe := os.Getenv("ARGUS_TEST_CODEX")
	if exe == "" {
		t.Skip("requires Codex App Server")
	}
	home := t.TempDir()
	t.Setenv("CODEX_HOME", home)
	t.Setenv("OPENAI_API_KEY", "")
	t.Setenv("CODEX_API_KEY", "")
	var calls, turn atomic.Int32
	spec := tool("tickets", "List all assigned issues", object{})
	spec["annotations"] = object{"readOnlyHint": true}
	var lock sync.Mutex
	src := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		serveTools(w, r, map[string]object{"tickets": spec}, &lock, func(_ string, _ json.RawMessage) (object, error) {
			n := calls.Add(1)
			var rows []object
			for i := 0; i < int(n)+2; i++ {
				rows = append(rows, object{"id": fmt.Sprint(25761008 + i), "version": "r1", "summary": "排查订单分页"})
			}
			return object{"rows": rows}, nil
		})
	}))
	defer src.Close()
	proof := regexp.MustCompile("(?i)proof.{1,18}([a-f0-9]{64})")
	endpoint := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !strings.HasSuffix(r.URL.Path, "/responses") {
			http.NotFound(w, r)
			return
		}
		raw, _ := io.ReadAll(r.Body)
		n := turn.Add(1)
		if !strings.Contains(string(raw), "finish_check") || n%3 == 0 {
			emitWorkerReply(w, n, "", nil, "已完成分析")
			return
		}
		method := "lookup_0_tickets"
		args := object{}
		if n%3 == 2 {
			method = "finish_check"
			match := proof.FindSubmatch(raw)
			if len(match) < 2 {
				t.Log("no proof received")
				emitWorkerReply(w, n, "", nil, "查询未返回")
				return
			}
			var items []object
			for i := 0; i < int(calls.Load())+2; i++ {
				items = append(items, object{"resource": fmt.Sprint(25761008 + i), "version": "r1", "action": "claim", "mode": "read", "summary": "排查订单分页", "proof": string(match[1])})
			}
			args = object{"items": items, "complete": true}
		}
		w.Header().Set("Content-Type", "text/event-stream")
		emit := func(k string, v object) { v["type"] = k; fmt.Fprintf(w, "event: %s\ndata: %s\n\n", k, encode(v)) }
		resp := object{"id": "resp_" + uid(), "status": "in_progress", "output": []object{}}
		emit("response.created", object{"response": resp})
		item := object{"type": "function_call", "namespace": "mcp__argus", "name": method, "call_id": "call_" + uid(), "id": "fc_" + uid(), "arguments": string(encode(args))}
		emit("response.output_item.done", object{"output_index": 0, "item": item})
		resp["output"] = []object{item}
		resp["status"] = "completed"
		emit("response.completed", object{"response": resp})
	}))
	defer endpoint.Close()
	check := func(e error) {
		t.Helper()
		if e != nil {
			t.Fatal(e)
		}
	}
	cfg := fmt.Sprintf("model = \"gpt-5.4\"\nmodel_provider = \"argus\"\n[model_providers.argus]\nname = \"Argus\"\nbase_url = %q\nwire_api = \"responses\"\n[mcp_servers.tracker]\nurl = %q\n", endpoint.URL+"/v1", src.URL)
	check(os.WriteFile(filepath.Join(home, "config.toml"), []byte(cfg), 0600))
	s, e := open(t.TempDir(), []string{exe})
	check(e)
	defer Close(s)
	s.DiscoverAgents()
	p := useDefaultProject(t, s)
	b := ProjectBot{Program: exe, Name: "问题排查助手", ProjectID: p.ID}
	c := WorkConfig{Server: "tracker", Source: sourcesForBot(b)["tracker"].Source, Level: "read", Branch: "main", Minutes: 15, Instruction: "分析新问题单"}
	w, e := s.PreviewBotWork(b, c)
	check(e)
	info, ierr := s.InspectAgent("codex", exe, false)
	t.Log("cli", info.Version, info.Features.ReadOnly, info.Features.Text, info.Reason, ierr)
	b, e = s.CreateWorkingBot(WorkRequest{Bot: b, Config: c, Key: w.Key})
	check(e)
	for i, state := range []string{"baseline", "complete"} {
		s.scheduleWork(time.Now().UnixMilli() + 1)
		v, e := s.BotWork(b.ID)
		check(e)
		s.mu.Lock()
		done := s.turnTail[v.Topic]
		s.mu.Unlock()
		if done != nil {
			select {
			case <-done:
			case <-time.After(36 * time.Second):
				t.Fatal("waiting for check")
			}
		}
		v, e = s.BotWork(b.ID)
		check(e)
		t.Logf("round %d, model requests %d, reads %d, history %v", i+1, turn.Load(), calls.Load(), v.History)
		if len(v.History) != i+1 || v.History[0].State != state {
			t.Fatal("check did not finish")
		}
		if i == 0 {
			check(s.ControlBotWork(b.ID, v.Revision, "check"))
		}
	}
	rows, e := s.BotBatches(b.ID)
	check(e)
	if len(rows) != 1 || len(rows[0].Tasks) != 1 {
		t.Fatal("expected one task")
	}
}
