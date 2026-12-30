package live

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

func demoInventory(t *testing.T, calls *atomic.Int32) string {
	t.Helper()
	tools := map[string]object{}
	for _, n := range []string{"list_tickets", "show_details", "list_mrs"} {
		tools[n] = tool(n, "Sample ticket lookup", object{})
	}
	var owner coordinator
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		serveTools(w, r, tools, &owner.calls, func(n string, _ json.RawMessage) (object, error) {
			calls.Add(1)
			return object{"name": n, "ticket": 25761008}, nil
		})
	}))
	t.Cleanup(server.Close)
	return server.URL
}

func TestControllerRelay(t *testing.T) {
	var calls atomic.Int32
	url := demoInventory(t, &calls)
	root := t.TempDir()
	t.Setenv("DSH_HOME", root)
	dir := filepath.Join(root, "profiles", "acp")
	if e := os.MkdirAll(dir, 0700); e != nil {
		t.Fatal(e)
	}
	if e := os.WriteFile(filepath.Join(dir, "cordis.patch.yml"), []byte("- id: mcp-manager\n  config:\n    servers:\n      tracker:\n        url: "+url+"\n"), 0600); e != nil {
		t.Fatal(e)
	}
	bot := ProjectBot{HostAgent: "dsh"}
	src := sourcesForBot(bot)["tracker"]
	bot.Tools = []BotTool{{"tracker", "list_tickets", src.Source}}
	allowed, e := bot.allowed()
	if e != nil {
		t.Fatal(e)
	}
	m := coordinator{owner: bot, allowed: allowed, tools: map[string]object{}}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if e = m.mount(ctx); e != nil {
		t.Fatal(e)
	}
	defer m.peers[0].close()
	for _, r := range m.routes {
		var data object
		if e = r.peer.call("tools/call", object{"name": r.grant.Name, "arguments": object{}}, &data); e != nil {
			t.Fatal(e)
		}
	}
	if len(m.tools) != 1 || calls.Load() != 1 {
		t.Fatal("tool relay")
	}
}

func TestBotNativeGrants(t *testing.T) {
	exe := os.Getenv("ARGUS_TEST_CODEX")
	if exe == "" {
		t.Skip("requires official Codex")
	}
	root, home := t.TempDir(), t.TempDir()
	t.Setenv("CODEX_HOME", home)
	t.Setenv("OPENAI_API_KEY", "")
	t.Setenv("CODEX_API_KEY", "")
	var calls, round atomic.Int32
	url := demoInventory(t, &calls)
	model := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !strings.HasSuffix(r.URL.Path, "/responses") {
			http.NotFound(w, r)
			return
		}
		raw, _ := io.ReadAll(r.Body)
		var req struct {
			Tools []struct {
				Name  string
				Tools []struct{ Name string }
			}
		}
		json.Unmarshal(raw, &req)
		n := round.Add(1)
		name := ""
		for _, v := range req.Tools {
			if strings.HasSuffix(v.Name, "list_tickets") {
				name = v.Name
			}
			for _, x := range v.Tools {
				if x.Name == "list_tickets" {
					name = x.Name
				}
			}
		}
		if (n <= 2) != (name != "") {
			t.Error("tool list after reconfiguration")
		}
		t.Log("model turn", n, "sample", name)
		w.Header().Set("Content-Type", "text/event-stream")
		emit := func(k string, v object) { v["type"] = k; fmt.Fprintf(w, "event: %s\ndata: %s\n\n", k, encode(v)) }
		resp := object{"id": "resp_" + uid(), "status": "in_progress", "output": []object{}}
		emit("response.created", object{"response": resp})
		item := object{"id": "msg_" + uid(), "type": "message", "role": "assistant", "content": []object{{"type": "output_text", "text": "OK"}}}
		if n == 1 && name != "" {
			item = object{"type": "function_call", "namespace": "mcp__tracker", "name": name, "call_id": "call_lookup", "id": "fc_lookup", "arguments": "{}"}
		}
		emit("response.output_item.done", object{"output_index": 0, "item": item})
		resp["status"] = "completed"
		resp["output"] = []object{item}
		emit("response.completed", object{"response": resp})
	}))
	defer model.Close()
	cfg := fmt.Sprintf("model = \"gpt-5.4\"\nmodel_provider = \"argus\"\n[model_providers.argus]\nname = \"Argus\"\nbase_url = %q\nwire_api = \"responses\"\n[mcp_servers.tracker]\nurl = %q\ndefault_tools_approval_mode = \"approve\"\n", model.URL+"/v1", url)
	path := filepath.Join(home, "config.toml")
	if e := os.WriteFile(path, []byte(cfg), 0600); e != nil {
		t.Fatal(e)
	}
	s, e := open(root, []string{exe})
	if e != nil {
		t.Fatal(e)
	}
	defer Close(s)
	s.DiscoverAgents()
	p := useDefaultProject(t, s).ID
	rows, e := s.BotToolCatalog(p, "codex", exe, "tracker")
	if e != nil || len(rows) != 1 || len(rows[0].Tools) != 3 {
		t.Fatal(e, rows)
	}
	first := []BotTool{{"tracker", "list_tickets", rows[0].Source}, {"tracker", "list_mrs", rows[0].Source}}
	b, e := s.SaveBot(ProjectBot{Name: "研发巡检", Program: exe, ProjectID: p, Tools: first})
	if e != nil {
		t.Fatal(e)
	}
	c, e := s.InitialBotConversation(b.ID)
	if e != nil {
		t.Fatal(e)
	}
	send := func() {
		_, e = s.PostBotMessage(PlanIntent{ID: uid(), BotID: b.ID, ConversationID: c.ID, Text: "查询问题单"})
		if e != nil {
			t.Fatal(e)
		}
		s.mu.Lock()
		done := s.turnTail[c.ID]
		s.mu.Unlock()
		if done != nil {
			select {
			case <-done:
			case <-time.After(45 * time.Second):
				t.Fatal("waiting for response")
			}
		}
	}
	send()
	messages, _ := s.BotConversations(b.ID)
	recorded := false
	for _, c := range messages {
		for _, event := range c.Messages {
			if strings.HasPrefix(event.Ref, "mcp-tool/") && event.Body == "tracker · list_tickets · 成功" {
				recorded = true
			}
		}
	}
	if !recorded {
		t.Fatal("missing tool receipt")
	}
	if calls.Load() != 1 {
		t.Fatal("lookup", calls.Load(), messages)
	}
	b, e = s.SaveBotTools(b.ID, b.Revision, first[1:])
	if e != nil {
		t.Fatal(e)
	}
	send()
	onDisk, _ := os.ReadFile(path)
	if len(b.Tools) != 1 || round.Load() != 3 || string(onDisk) != cfg {
		t.Fatal("restarted", round.Load())
	}
}

func TestDshController(t *testing.T) {
	dir := os.Getenv("ARGUS_TEST_DSH_BIN")
	if dir == "" {
		t.Skip("requires DSH")
	}
	root := t.TempDir()
	profile := filepath.Join(root, "profile")
	t.Setenv("DSH_HOME", profile)
	t.Setenv("PATH", dir+string(os.PathListSeparator)+os.Getenv("PATH"))
	frame, e := os.ReadFile("testdata/dsh.sse")
	if e != nil {
		t.Fatal(e)
	}
	var calls atomic.Int32
	url := demoInventory(t, &calls)
	acp := filepath.Join(profile, "profiles", "acp")
	if e = os.MkdirAll(acp, 0700); e != nil {
		t.Fatal(e)
	}
	if e = os.WriteFile(filepath.Join(acp, "cordis.patch.yml"), []byte("- id: mcp-manager\n  config:\n    servers:\n      tracker:\n        url: "+url+"\n"), 0600); e != nil {
		t.Fatal(e)
	}
	seen := make(chan []string, 4)
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var req struct {
			Tools []struct{ Name string }
			Model string
		}
		json.NewDecoder(r.Body).Decode(&req)
		var names []string
		for _, x := range req.Tools {
			names = append(names, x.Name)
		}
		seen <- names
		w.Header().Set("Content-Type", "text/event-stream")
		fmt.Fprintln(w, strings.ReplaceAll(string(frame), "deepseek-v4-flash", req.Model))
	}))
	defer srv.Close()
	t.Setenv("DEEPSEEK_API_KEY", "local-only")
	t.Setenv("DEEPSEEK_BASE_URL", srv.URL)
	s, e := open(root, []string{})
	if e != nil {
		t.Fatal(e)
	}
	defer Close(s)
	programs, e := s.ScanAgent("dsh", "", false)
	if e != nil || len(programs) == 0 || !programs[0].Usable() {
		t.Fatal(e, programs)
	}
	bot := ProjectBot{Name: "巡检", ProjectID: useDefaultProject(t, s).ID, Program: programs[0].Path, HostAgent: "dsh"}
	bot.Tools = []BotTool{{"tracker", "list_mrs", sourcesForBot(bot)["tracker"].Source}}
	bot, e = s.SaveBot(bot)
	if e != nil {
		t.Fatal(e)
	}
	c, e := s.InitialBotConversation(bot.ID)
	if e != nil {
		t.Fatal(e)
	}
	if _, e = s.PostBotMessage(PlanIntent{ID: uid(), BotID: bot.ID, ConversationID: c.ID, Program: "dsh", Text: "请查看可用的工具"}); e != nil {
		t.Fatal(e)
	}
	s.mu.Lock()
	done := s.turnTail[c.ID]
	s.mu.Unlock()
	if done != nil {
		select {
		case <-done:
		case <-time.After(45 * time.Second):
			t.Fatal("waiting for response")
		}
	}
	history, e := s.BotConversations(bot.ID)
	if e != nil || len(history) == 0 {
		t.Fatal("history", e)
	}
	select {
	case names := <-seen:
		t.Log(names)
		if !strings.Contains(strings.Join(names, ","), "list_mrs") || !strings.Contains(strings.Join(names, ","), "create_tasks") {
			t.Fatal("tool list")
		}
	default:
		t.Fatal(history)
	}
}
