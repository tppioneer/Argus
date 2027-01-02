package live

import (
	"database/sql"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

// Only the model is a fixture. The native executable, transport, thread store
// and recovery are the same ones used in the desktop app.
func TestCodexConversation(t *testing.T) {
	exe := os.Getenv("ARGUS_TEST_CODEX")
	if exe == "" {
		t.Skip("set ARGUS_TEST_CODEX to the official native executable")
	}
	root := t.TempDir()
	home := filepath.Join(root, "codex")
	if err := os.Mkdir(home, 0700); err != nil {
		t.Fatal(err)
	}
	t.Setenv("CODEX_HOME", home)
	t.Setenv("OPENAI_API_KEY", "")
	t.Setenv("CODEX_API_KEY", "")
	gate := make(chan struct{})
	botGate := make(chan struct{})
	var interrupt, ask, answerSeen, plan, updatingTask atomic.Bool
	var calls, reports atomic.Int32
	var guideSeen, filesSeen, changedModel, materialsSeen atomic.Bool
	var holdTasks, stopFirstTask atomic.Bool
	release := make(chan struct{})
	awaitRelease := func(r *http.Request) {
		if holdTasks.Load() {
			select {
			case <-release:
			case <-r.Context().Done():
			case <-time.After(40 * time.Second):
			}
		}
	}
	var mcpCalls atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if strings.HasPrefix(r.URL.Path, "/mcp") {
			mcpCalls.Add(1)
		}
		if !strings.HasSuffix(r.URL.Path, "/responses") {
			http.NotFound(w, r)
			return
		}
		b, _ := io.ReadAll(r.Body)
		if strings.Contains(string(b), "argus-file-ok") && strings.Contains(string(b), "input_image") && strings.Contains(string(b), "data:image/png;base64,") {
			filesSeen.Store(true)
		}
		if strings.Contains(string(b), "CONTINUE") && strings.Contains(string(b), "gpt-5.3-codex") {
			changedModel.Store(true)
		}
		if strings.Contains(string(b), "USE_GREEN") {
			guideSeen.Store(true)
		}
		if strings.Contains(string(b), "USE_EMAIL_LINK") {
			answerSeen.Store(true)
		}
		awaitRelease(r)
		var n int32
		report := strings.Contains(string(b), "ARGUS_EVIDENCE_V1")
		if report {
			n = 900 + reports.Add(1)
		} else {
			n = calls.Add(1)
		}
		text := fmt.Sprintf("OK-%d", n)
		if strings.Contains(string(b), "本轮输入与快照：") {
			text = "OK-material"
		}
		if plan.Load() {
			text = string(encode(object{"summary": "修复求和", "verification": "运行求和测试", "content": "module.exports = (a,b) => a+b;\n"}))
		}
		if updatingTask.Load() {
			text = string(encode(object{"summary": "明确求和返回值", "verification": "运行求和测试", "content": "module.exports = (a,b) => { return a+b; };\n"}))
		}
		if strings.Contains(string(b), "create_tasks") && !strings.Contains(string(b), "本次：先看看") && !strings.Contains(string(b), "本次：还有什么") || !strings.Contains(string(b), "create_tasks") && strings.Contains(string(b), "Sources") && strings.Contains(string(b), "Checks") {
			if strings.Contains(string(b), "controller-markdown") && strings.Contains(string(b), "controller-text") {
				materialsSeen.Store(true)
			}
			groups := [][]int{{1, 6}, {2}, {3}, {4, 5}}
			if strings.Contains(string(b), "split-order") {
				groups = [][]int{{1, 6}, {2}, {3}, {4}, {5}}
			}
			var tasks []object
			for i, g := range groups {
				checks := []string{}
				for _, k := range g {
					checks = append(checks, fmt.Sprint("check ", k))
				}
				dep := []int{}
				if i == 4 {
					dep = []int{4}
				}
				tasks = append(tasks, object{"Sources": g, "Title": fmt.Sprint("work ", i), "Checks": checks, "Reason": "linked", "Depends": dep, "Question": map[bool]string{true: "退款方式？"}[i == 3], "Options": []string{"原路退款", "人工核对"}})
			}
			text = string(encode(object{"Tasks": tasks}))
		}
		// Match only the current user turn. Later Git turns include the original assignment in history.
		var request struct {
			Input []struct {
				Role    string
				Content json.RawMessage
			}
		}
		_ = json.Unmarshal(b, &request)
		var lastUser string
		for _, item := range request.Input {
			if item.Role == "user" {
				lastUser = string(item.Content)
			}
		}
		if includes(lastUser, "已确认单项分析", "同项补充分析") && !plan.Load() && !updatingTask.Load() {
			text += "\n证据：来源包含复现描述\n可能原因：状态丢失\n验证办法：核对返回时的参数\n分析状态：已分析"
		}
		id := fmt.Sprintf("msg_%d", n)
		w.Header().Set("Content-Type", "text/event-stream")
		emit := func(name string, data object) {
			data["type"] = name
			fmt.Fprintf(w, "event: %s\ndata: %s\n\n", name, encode(data))
			w.(http.Flusher).Flush()
		}
		resp := object{"id": fmt.Sprintf("resp_%d", n), "status": "in_progress", "output": []object{}}
		item := object{"id": id, "type": "message", "role": "assistant", "content": []object{}}
		emit("response.created", object{"response": resp})
		if report {
			text = reviewFixture(b)
		} else if strings.Contains(string(b), "本次：就照选好的去查") {
			if !strings.Contains(string(b), "call_direct") {
				var request struct {
					Input []struct{ Content []struct{ Text string } }
				}
				// The Responses wire may also contain non-message input records.
				if json.Unmarshal(b, &request) != nil {
					t.Error("input")
					return
				}
				var view struct {
					IntentRef string
					Plan      struct {
						ID              string
						Revision        int
						SelectedTaskIDs []string
					}
				}
				for _, it := range request.Input {
					for _, part := range it.Content {
						_, tail, found := strings.Cut(part.Text, "本轮输入与快照：")
						if found {
							raw, _, _ := strings.Cut(tail, "\n本次：")
							if json.Unmarshal([]byte(raw), &view) != nil {
								t.Error("plan input")
								return
							}
						}
					}
				}
				args := object{"intentRef": view.IntentRef, "instruction": "就照选好的去查", "selectedTaskIds": view.Plan.SelectedTaskIDs, "batchId": view.Plan.ID, "planRevision": view.Plan.Revision}
				tool := object{"type": "function_call", "namespace": "mcp__argus", "name": "dispatch_tasks", "call_id": "call_direct", "arguments": string(encode(args))}
				emit("response.output_item.done", object{"output_index": 0, "item": tool})
				resp["output"] = []object{tool}
				resp["status"] = "completed"
				emit("response.completed", object{"response": resp})
				return
			}
			text = "OK-dispatch"
		} else if strings.Contains(string(b), "create_tasks") && !strings.Contains(string(b), "本次：先看看") {
			name := "create_tasks"
			if strings.Contains(string(b), "本次：还有什么") {
				name = "get_task_status"
				text = "{}"
			} else if strings.Contains(string(b), "本次：确认下发") {
				text = strings.Replace(text, `{"Tasks":`, `{"source":"previous","Tasks":`, 1)
			}
			if !strings.Contains(string(b), "call_plan") {
				tool := object{"type": "function_call", "namespace": "mcp__argus", "name": name, "call_id": "call_plan", "arguments": text}
				emit("response.output_item.done", object{"output_index": 0, "item": tool})
				resp["output"] = []object{tool}
				resp["status"] = "completed"
				emit("response.completed", object{"response": resp})
				return
			}
			text = "OK-plan"
		} else if text == "OK-material" && !strings.Contains(string(b), "workerIds") {
			if strings.Contains(string(b), "call_workers") {
				t.Error("MCP did not return workers")
				return
			}
			tool := object{"type": "function_call", "namespace": "mcp__argus", "name": "list_agents", "call_id": "call_workers", "arguments": "{}"}
			emit("response.output_item.done", object{"output_index": 0, "item": tool})
			resp["output"] = []object{tool}
			resp["status"] = "completed"
			emit("response.completed", object{"response": resp})
			return
		}
		if ask.Swap(false) {
			question := object{"id": "login", "header": "登录", "question": "如何确认身份？", "options": []object{{"label": "邮件", "description": "发邮件"}, {"label": "验证码", "description": "发短信"}}}
			tool := object{"type": "function_call", "name": "request_user_input", "call_id": "ask_login", "id": "fc_login", "arguments": string(encode(object{"questions": []object{question}}))}
			emit("response.output_item.done", object{"output_index": 0, "item": tool})
			resp["output"] = []object{tool}
			resp["status"] = "completed"
			emit("response.completed", object{"response": resp})
			return
		}
		emit("response.output_item.added", object{"output_index": 0, "item": item})
		delta := func(t string) {
			emit("response.output_text.delta", object{"item_id": id, "output_index": 0, "content_index": 0, "delta": t})
		}
		delta(text[:2])
		if text == "OK-material" {
			select {
			case <-botGate:
			case <-r.Context().Done():
				return
			case <-time.After(25 * time.Second):
				return
			}
		}
		if interrupt.Swap(false) || strings.Contains(string(b), "#1052 search") && stopFirstTask.Swap(false) {
			select {
			case <-r.Context().Done():
				return
			case <-time.After(15 * time.Second):
				return
			}
		}
		if n == 1 {
			select {
			case <-gate:
			case <-r.Context().Done():
				return
			case <-time.After(time.Minute):
				return
			}
		}
		delta(text[2:])
		item["content"] = []object{{"type": "output_text", "text": text}}
		emit("response.output_item.done", object{"output_index": 0, "item": item})
		resp["status"] = "completed"
		resp["output"] = []object{item}
		emit("response.completed", object{"response": resp})
	}))
	defer srv.Close()
	cfg := fmt.Sprintf("model = \"gpt-5.4\"\nmodel_provider = \"argus\"\n[model_providers.argus]\nname = \"Argus\"\nbase_url = %q\nwire_api = \"responses\"\n", srv.URL+"/v1")
	cfg += "[features]\ndefault_mode_request_user_input = true\n"
	cfg += fmt.Sprintf("[mcp_servers.notes]\nurl = %q\n[mcp_servers.archive]\nurl = %q\nenabled = false\n", srv.URL+"/mcp/notes", srv.URL+"/mcp/archive")
	if err := os.WriteFile(filepath.Join(home, "config.toml"), []byte(cfg), 0600); err != nil {
		t.Fatal(err)
	}
	start := func() *Service {
		s, e := open(root, []string{exe})
		if e != nil {
			t.Fatal(e)
		}
		return s
	}
	s := start()
	useDefaultProject(t, s)
	defer func() {
		if s != nil {
			Close(s)
		}
	}()
	send := func(id, op, text, turn string) string {
		c := Command{ID: uid(), Session: id, Action: op, Text: text, Turn: turn, Directory: s.directory, Program: exe}
		if text == "BETA" {
			c.Access = "full"
		}
		if text == "ALPHA" {
			c.Model = "auto"
			c.Files = []Attachment{{Name: "note.txt", Data: "YXJndXMtZmlsZS1vaw=="}, {Name: "screen.png", Data: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="}}
		}
		session, e := s.Dispatch(c)
		if e != nil {
			t.Fatal(op, e)
		}
		return session
	}
	wait := func(id string, when func(View) bool) View {
		deadline := time.Now().Add(45 * time.Second)
		var v View
		for time.Now().Before(deadline) {
			snapshot, e := s.Snapshot()
			if e != nil {
				t.Fatal(e)
			}
			for _, x := range snapshot.Sessions {
				if x.ID == id {
					v = x
				}
			}
			if when(v) {
				return v
			}
			if v.State == "offline" {
				break
			}
			time.Sleep(25 * time.Millisecond)
		}
		t.Fatalf("state=%s notice=%s calls=%d messages=%d", v.State, v.Notice, calls.Load(), len(v.Messages))
		return v
	}
	ready := func(v View) bool { return v.State == "ready" && len(v.Queue) == 0 }
	list := s.DiscoverAgents()
	bot, e := s.SaveBot(ProjectBot{Name: "巡检助手", Program: exe, ProjectID: s.projects[0].ID, Examples: []BotExample{{Title: "分析", Text: "分析上传"}}})
	if e != nil {
		t.Fatal(e)
	}
	boards, boardErr := s.ListBoards()
	if boardErr != nil || bot.BoardID == "" || !slices.ContainsFunc(boards, func(b Board) bool { return b.BotID == bot.ID && b.ID == bot.BoardID && b.Name == bot.Name }) {
		t.Fatal("automatic bot board", boardErr)
	}
	spare, e := s.SaveBot(ProjectBot{Name: "临时助手", Program: exe, ProjectID: bot.ProjectID, Limit: 2})
	if e != nil || spare.Limit != 2 {
		t.Fatal("create with limit", e)
	}
	spare, e = s.BotLimit(spare.ID, 4)
	if e != nil || spare.Limit != 4 {
		t.Fatal("gallery concurrency", e)
	}
	if _, e = s.OpenBotConversation(spare.ID); e != nil {
		t.Fatal(e)
	}
	counts, e := s.BotCounts()
	if e != nil || counts[spare.ID] == nil || counts[spare.ID].Conversations != 1 {
		t.Fatal("gallery", e)
	}
	if e = s.DeleteBot(spare.ProjectID, spare.ID, spare.Revision); e != nil {
		t.Fatal(e)
	}
	bot.Examples[0].Hidden = true
	if _, e = s.SaveBot(bot); e != nil {
		t.Fatal(e)
	}
	if len(list) != 1 {
		t.Fatal("installation discovery")
	}
	info, e := s.InspectAgent(list[0].Agent, list[0].Path, true)
	if e != nil || info.Reason != "" || !info.Features.Steer || !info.Features.Resume || !info.Features.Pagination || !info.Features.Interrupt || !info.Features.Stream || !info.Features.Queue {
		t.Fatal("protocol declaration", info.Features, info.Reason, e)
	}
	if len(info.Models) == 0 || info.DefaultModel != "gpt-5.4" {
		t.Fatal("Codex model discovery", info.ModelSource, info.DefaultModel)
	}
	t.Log("Model discovery", info.ModelSource, len(info.Models))
	t.Log("Codex", info.Version, "capabilities", info.Features)
	if e = s.SetPool([]string{"gpt-5.4"}); e != nil {
		t.Fatal(e)
	}
	// One occupied slot. Releasing it must dispatch the original item, including attachments.
	occupied := newSession()
	occupied.Session = Session{ID: uid(), Installation: info, Model: "gpt-5.4", State: "running", ExecutionID: uid(), ProjectID: s.projects[0].ID, Directory: s.directory}
	s.sessions[occupied.ID] = occupied
	a := send("", "new", "ALPHA", "")
	queued := wait(a, func(v View) bool { return v.State == "waiting_model" })
	if calls.Load() != 0 || len(queued.Messages) != 1 {
		t.Fatal("expected one queued first turn")
	}
	s.mu.Lock()
	delete(s.sessions, occupied.ID)
	s.releaseFirstTurns()
	s.mu.Unlock()
	t.Log("First automatic message waited for its model")
	live := wait(a, func(v View) bool {
		return len(v.Messages) >= 2 && v.Messages[1].Text == "OK" && v.Messages[1].State == "streaming"
	})
	if live.ExecutionID != queued.ExecutionID || live.Model != "gpt-5.4" || !filesSeen.Load() || len(live.Messages[0].Files) != 2 || live.Messages[0].Text != "ALPHA" {
		t.Fatal("message attachments not confirmed", filesSeen.Load(), len(live.Messages[0].Files))
	}
	t.Log("A streaming partial text before turn completion, file and image received")
	send(a, "enqueue", "AFTER", "")
	b := send("", "new", "BETA", "")
	other := wait(b, ready)
	if !other.Access.full() || live.Access == nil || live.Access.full() {
		t.Fatal("conversation permissions", other.Access, live.Access)
	}
	nCalls := calls.Load()
	for _, mode := range []string{"default", "full"} {
		if err := s.SetSessionAccess(b, other.Seq, mode); err != nil {
			t.Fatal(mode, err)
		}
		other = wait(b, ready)
		if other.Access == nil || mode == "default" && *other.Access != *live.Access || mode == "full" && !other.Access.full() || nCalls != calls.Load() {
			t.Fatal("observed access", mode, other.Access)
		}
	}
	t.Log("AG-28 verified full start, actual project defaults and changes on the same thread without inference")
	usage, usageErr := s.ModelUsage(a)
	if usageErr != nil || len(usage) < 1 || usage[0].ID != a || !usage[0].Running {
		t.Fatal("live model usage", usage, usageErr)
	}
	s.mu.Lock()
	pidA, pidB := s.sessions[a].link.pid.Load(), s.sessions[b].link.pid.Load()
	s.mu.Unlock()
	if pidA == 0 || pidB == 0 || pidA == pidB || other.Thread == live.Thread {
		t.Fatal("expected two processes and two threads")
	}
	t.Log("B completed while A is streaming, distinct process and thread IDs")
	send(b, "close", "", "")
	send(a, "steer", "USE_GREEN", live.Turn)
	wait(a, func(v View) bool {
		return len(v.Messages) > 2 && v.Messages[2].Role == "guide" && (v.Messages[2].State == "accepted" || v.Messages[2].State == "recorded")
	})
	close(gate)
	done := wait(a, ready)
	if done.LatestReply == "" || other.LatestReply == "" || done.LatestReply == other.LatestReply {
		t.Fatal("expected independent completed replies")
	}
	check := func(v View) {

		if v.ProjectID == "" || v.ProjectID != live.ProjectID {
			t.Fatal("project identity")
		}
		executions := map[string]string{}
		seen := map[string]string{}
		for _, it := range v.Messages {
			if it.Role == "assistant" {
				if !(it.State == "partial" && it.Text == "OK") && !strings.HasPrefix(it.Text, "OK-") {
					t.Fatal("completion", it)
				}
				continue
			}
			if seen[it.Text] != "" || it.State != "recorded" {
				t.Fatal(it)
			}
			executions[it.Text] = it.ExecutionID
			seen[it.Text] = it.Turn
		}
		if executions["ALPHA"] == "" || executions["ALPHA"] != executions["USE_GREEN"] || executions["AFTER"] == "" || executions["AFTER"] == executions["ALPHA"] {
			t.Fatal("execution bindings", executions)
		}
		var count int
		if err := s.db.QueryRow("SELECT count(*) FROM executions JOIN native_turns USING(execution_id) WHERE session_id=? AND task_id IS NULL", v.ID).Scan(&count); err != nil || count != 2 {
			t.Fatal("turn mapping", count, err)
		}
		if seen["ALPHA"] != live.Turn || seen["USE_GREEN"] != live.Turn || seen["AFTER"] == "" || seen["AFTER"] == live.Turn || seen["BETA"] != "" {
			t.Fatal(seen)
		}
	}
	check(done)
	usage, usageErr = s.ModelUsage(a)
	countA := 0
	for _, row := range usage {
		if row.ID == a && !row.Running {
			countA++
		}
	}
	if usageErr != nil || countA != 1 {
		t.Fatal("released model usage", usage, usageErr)
	}
	if !guideSeen.Load() {
		t.Fatal("missing steer in provider input")
	}
	t.Log("A guide recorded in current turn and visible to provider, queued message in next turn")
	Close(s)
	s = start()
	bots, e := s.ProjectBots()
	if e != nil || len(bots) != 1 || !bots[0].Examples[0].Hidden || bots[0].Revision != 2 {
		t.Fatal("bot recovery", e)
	}
	before := calls.Load()
	// A second, independent profile sees the first profile's CLI threads as external.
	peer, e := open(t.TempDir(), []string{exe})
	if e != nil {
		t.Fatal(e)
	}
	defer Close(peer)
	// Discover before adding a project. Reading metadata must not open a thread.
	indexer, e := open(t.TempDir(), []string{exe})
	if e != nil {
		t.Fatal(e)
	}
	defer Close(indexer)
	candidates, e := indexer.DiscoverSync(DiscoverRequest{Agents: []string{"codex"}})
	if e != nil || len(candidates.Projects) != 1 {
		t.Fatal("project discovery", e, candidates)
	}
	request := ApplyRequest{Scan: candidates.Scan, Auto: true}
	for _, src := range candidates.Projects[0].Sources {
		request.Tokens = append(request.Tokens, src.Token)
	}
	subscribed, e := indexer.ApplySync(request)
	if e != nil {
		t.Fatal(e)
	}
	if e = indexer.RefreshSubscriptions(subscribed, false); e != nil {
		t.Fatal(e)
	}
	state, e := indexer.SubscriptionState()
	if e != nil || len(state.Rows) != 2 || len(indexer.sessions) != 0 {
		t.Fatal("metadata", e, state)
	}
	// The original client archives an idle thread before its first Argus open.
	follow := func(archived bool) SubscriptionView {
		t.Helper()
		external := &session{Session: other.Session}
		if err := s.codexArchive(external, archived, nil); err != nil {
			t.Fatal(err)
		}
		if err := indexer.RefreshSubscriptions(subscribed, true); err != nil {
			t.Fatal(err)
		}
		view, err := indexer.SubscriptionState()
		if err != nil || calls.Load() != before {
			t.Fatal("refresh without inference", err)
		}
		return view
	}
	past := follow(true)
	if len(past.Past) != 1 || len(past.Rows) != 1 || !past.Past[0].SourceArchived {
		t.Fatal("external archive", past)
	}
	key := past.Past[0].ID
	activeIndex := follow(false)
	if len(activeIndex.Rows) != 2 || len(activeIndex.Past) != 0 {
		t.Fatal("external restore", activeIndex)
	}
	checkTitleSync(t, indexer, key, true, "索引联调")
	if e = indexer.RefreshSubscriptions(subscribed, true); e != nil {
		t.Fatal(e)
	}
	renamed, e := indexer.indexed(key)
	if e != nil || renamed.Alias != "" || renamed.Title != "索引联调" || renamed.Thread != other.Thread {
		t.Fatal("native title after scan", e, renamed.Title)
	}
	linkedID, linkErr := indexer.OpenIndexed(key)
	if linkErr != nil || len(indexer.sessions) != 1 || calls.Load() != before {
		t.Fatal("lazy open", linkErr)
	}
	checkTitleSync(t, indexer, linkedID, false, "回归计划")
	if e = indexer.OrganizeSession(linkedID, "rename", "本地回归计划"); e != nil {
		t.Fatal(e)
	}
	if calls.Load() != before {
		t.Fatal("rename should only touch metadata")
	}
	follow(true)
	saved, _ := indexer.Snapshot()
	if len(saved.Sessions) != 1 || !saved.Sessions[0].SourceArchived || !saved.Sessions[0].Archived {
		t.Fatal("bound archive")
	}
	follow(false)
	resumed, _ := indexer.Snapshot()
	if len(resumed.Sessions) != 1 || resumed.Sessions[0].Archived || resumed.Sessions[0].ID != linkedID || len(saved.Sessions[0].Messages) != len(resumed.Sessions[0].Messages) {
		t.Fatal("bound restore")
	}
	if resumed.Sessions[0].Title != "本地回归计划" {
		t.Fatal("local title after refresh")
	}
	if native, e := indexer.indexed(key); e != nil || native.Title != "回归计划" {
		t.Fatal("source title", e)
	}
	t.Log("SYNC-08 followed native archive and restoration before and after first open without inference")
	if err := indexer.PrepareConversation(linkedID, resumed.Sessions[0].Seq); err != nil {
		t.Fatal(err)
	}
	accessDeadline := time.Now().Add(35 * time.Second)
	for time.Now().Before(accessDeadline) {
		resumed, e = indexer.Snapshot()
		if e != nil {
			t.Fatal(e)
		}
		if resumed.Sessions[0].State != "connecting" {
			break
		}
		time.Sleep(25 * time.Millisecond)
	}
	bound := resumed.Sessions[0]
	if bound.State != "ready" || !bound.Access.full() || bound.Thread != other.Thread {
		t.Fatal("resumed permission", bound.State, bound.Access, bound.Notice)
	}
	if e = indexer.SetSessionAccess(linkedID, bound.Seq, "default"); e != nil {
		t.Fatal(e)
	}
	restoredAccess, e := indexer.Snapshot()
	if e != nil || restoredAccess.Sessions[0].Access == nil || *restoredAccess.Sessions[0].Access != *live.Access || calls.Load() != before {
		t.Fatal("restore defaults on imported thread", e)
	}
	t.Log("AG-28 confirmed inherited permissions on an imported thread and restored project defaults")
	if e = indexer.OrganizeSession(linkedID, "remove", ""); e != nil {
		t.Fatal(e)
	}
	for _, row := range activeIndex.Rows {
		if row.ID != key {
			if e = indexer.OrganizeIndex(row.ID, "remove", ""); e != nil {
				t.Fatal(e)
			}
		}
	}
	if e = indexer.RefreshSubscriptions(subscribed, true); e != nil {
		t.Fatal(e)
	}
	removed, e := indexer.SubscriptionState()
	if e != nil || len(removed.Rows)+len(removed.Past) != 0 || calls.Load() != before {
		t.Fatal("refresh after removal", e, removed)
	}
	projectPeer, e := peer.register(s.directory)
	if e != nil {
		t.Fatal(e)
	}
	req := SyncRequest{Project: projectPeer.ID, Program: exe, Mode: "preview"}
	syncPreview, e := peer.SyncCodex(req)
	if e != nil || len(syncPreview.Rows) != 2 || len(peer.sessions) != 0 || syncPreview.Warning != "" {
		t.Fatal("sync preview", e, syncPreview)
	}
	req.Scope, req.Mode = syncPreview.Scope, "apply"
	for _, r := range syncPreview.Rows {
		if r.State != "new" {
			t.Fatal(r)
		}
		req.Tokens = append(req.Tokens, r.Token)
	}
	syncLinked, e := peer.SyncCodex(req)
	if e != nil || len(peer.sessions) != 2 || len(syncLinked.Rows) != 2 || calls.Load() != before {
		t.Fatal("sync link", e, syncLinked)
	}
	if e = peer.SetCodexSync(req.Project, syncPreview.Scope, ""); e != nil {
		t.Fatal(e)
	}
	snap, e := s.Snapshot()
	if e != nil || len(snap.Sessions) != 2 || snap.Sessions[0].State != "offline" {
		t.Fatal("local restore", e)
	}
	send(a, "resume", "", "")
	recovered := wait(a, ready)
	check(recovered)
	image, imageErr := s.SentImage(a, recovered.Messages[0].ID, 1)
	if imageErr != nil || image.Name != "screen.png" || image.Data == "" || recovered.Messages[0].Files[1].Data != "" {
		t.Fatal("sent image preview after restart", imageErr)
	}
	if recovered.Thread != done.Thread || calls.Load() != before || len(done.Messages) != len(recovered.Messages) {
		t.Fatal("history mismatch", len(done.Messages), len(recovered.Messages))
	}
	if e = s.SetPool([]string{"gpt-5.4", "gpt-5.3-codex"}); e != nil {
		t.Fatal(e)
	}
	if e = s.SetSessionModel(a, "gpt-5.3-codex"); e != nil {
		t.Fatal(e)
	}
	send(a, "close", "", "")
	receipt := s.ResumeAndSend(Command{ID: uid(), Session: a, Action: "send", Text: "CONTINUE", Agent: "codex", Program: exe, Directory: s.directory, ProjectID: recovered.ProjectID})
	if receipt.ID != a {
		t.Fatal("resume before send", receipt.Problem)
	}
	last := wait(a, ready)
	if last.Thread != done.Thread || len(last.Messages) != len(done.Messages)+2 {
		t.Fatal("continuation")
	}
	if !changedModel.Load() || last.Messages[len(last.Messages)-1].Model != "gpt-5.3-codex" || last.Messages[len(done.Messages)-1].Model != "gpt-5.4" {
		t.Fatal("turn model attribution", last.Model, changedModel.Load())
	}
	if e = s.SetSessionModel(a, "gpt-5.4"); e != nil {
		t.Fatal(e)
	}
	if e = s.SetSessionModel(a, "auto"); e != nil {
		t.Fatal(e)
	}
	if e = s.SetPool([]string{"gpt-5.4"}); e != nil {
		t.Fatal(e)
	}
	req.Mode = "auto"
	syncCount := calls.Load()
	changed, e := peer.SyncCodex(req)
	states := map[string]int{}
	for _, row := range changed.Rows {
		states[row.State]++
	}
	if e != nil || states["update"] != 1 || states["same"] != 1 || len(peer.sessions) != 2 || calls.Load() != syncCount {
		t.Fatal("sync suffix", e, changed)
	}
	if e = peer.SetCodexSync(req.Project, "", ""); e != nil {
		t.Fatal(e)
	}
	t.Log("Two external Codex threads linked, one verified suffix, one unchanged, no model calls")
	t.Log("SQLite reopen, thread/read, resume, turns/list and follow-up with fixed and automatic selection")
	interrupt.Store(true)
	send(a, "send", "STOP_HERE", "")
	active := wait(a, func(v View) bool { return v.State == "running" && v.Messages[len(v.Messages)-1].State == "streaming" })
	send(a, "enqueue", "AFTER_STOP", "")
	send(a, "stop", "", active.Turn)
	wait(a, func(v View) bool { return v.Paused && v.State == "ready" && len(v.Queue) == 1 })
	send(a, "continue", "", "")
	continued := wait(a, ready)
	if !continued.Automatic || continued.ModelChoice != "auto" || continued.Model != "gpt-5.4" || continued.Thread != done.Thread {
		t.Fatal("resume rotation")
	}
	if continued.Messages[len(continued.Messages)-2].Text != "AFTER_STOP" {
		t.Fatal("queue continuation")
	}
	t.Log("turn/interrupt, paused queue and explicit continuation")
	// Reuse the current model and native thread after a busy slot is released.
	s.mu.Lock()
	s.sessions[occupied.ID] = occupied
	s.mu.Unlock()
	ask.Store(true)
	send(a, "send", "ASK_LOGIN", "")
	waiting := wait(a, func(v View) bool { return v.State == "waiting_model" })
	s.mu.Lock()
	delete(s.sessions, occupied.ID)
	s.releaseFirstTurns()
	s.mu.Unlock()
	question := wait(a, func(v View) bool { return len(v.Decisions) > 0 })
	if question.Thread != continued.Thread || question.ExecutionID != waiting.ExecutionID {
		t.Fatal("waiting continuation identity")
	}
	d := question.Decisions[0]
	if d.State != "pending" || d.ExecutionID != question.ExecutionID {
		t.Fatal("question identity", d.Blocking, d.State)
	}
	_, err := s.ResolveDecision(Resolution{ID: uid(), Session: a, ExecutionID: d.ExecutionID, RequestID: d.ID, Scope: d.Scope, Revision: d.Revision, Answers: map[string]string{"login": "USE_EMAIL_LINK"}})
	if err != nil {
		t.Fatal(err)
	}
	replied := wait(a, ready)
	if replied.Decisions[0].State != "delivered" || !answerSeen.Load() {
		t.Fatal("native answer receipt", replied.Decisions[0].State)
	}
	t.Log("native question and user reply confirmed")
	plan.Store(true)
	if e := os.WriteFile(filepath.Join(s.directory, "sum.js"), []byte("module.exports = (a,b) => a-b;\n"), 0600); e != nil {
		t.Fatal(e)
	}
	if e := os.WriteFile(filepath.Join(s.directory, "sum.test.js"), []byte("require('node:test')('sum',()=>require('node:assert').strictEqual(require('./sum')(2,3),5));"), 0600); e != nil {
		t.Fatal(e)
	}
	git := func(args ...string) string {
		v, e := gitAt(s.directory, args...)
		if e != nil {
			t.Fatal(args, e)
		}
		return v
	}
	git("init", "-b", "main")
	git("config", "user.email", "argus@example.invalid")
	git("config", "user.name", "Argus")
	git("config", "core.autocrlf", "false")
	git("add", "sum.js", "sum.test.js")
	git("commit", "-m", "baseline")
	remote := filepath.Join(root, "origin.git")
	git("init", "--bare", remote)
	git("remote", "add", "origin", remote)
	git("push", "origin", "HEAD:refs/heads/main")
	_, err = s.Dispatch(Command{ID: uid(), Session: a, Action: "send", Text: "修复求和", EditPath: "sum.js", Directory: s.directory})
	if err != nil {
		t.Fatal(err)
	}
	decision := func(kind, op, txt string) {
		v := wait(a, func(v View) bool { return v.State == "review" || v.State == "ready" })
		d := v.Decisions[len(v.Decisions)-1]
		if d.Kind != kind || d.State != "pending" {
			t.Fatal(kind, d.State, v.State, v.Notice)
		}
		_, e := s.ResolveDecision(Resolution{ID: uid(), Session: a, ExecutionID: v.ExecutionID, RequestID: d.ID, Revision: d.Revision, Scope: d.Scope, Answers: map[string]string{"action": op, "text": txt}})
		if e != nil {
			t.Fatal(e)
		}
	}
	decision("plan", "revise", "保留两个入参")
	decision("plan", "approve", "")
	decision("command", "run", "")
	checked := wait(a, ready)
	x := checked.Changes[len(checked.Changes)-1]
	if x.Version != 2 || x.State != "verified" || x.Exit == nil || *x.Exit != 0 {
		t.Fatal("project verification", x.State, x.Output)
	}
	t.Log("proposed, revised, applied and ran node --test on a real temporary project")
	Close(s)
	s = start()
	history, e := s.ExecutionHistory(a)
	if e != nil || len(history) == 0 || history[0].Result == nil {
		t.Fatal("execution history", e)
	}
	result := history[0].Result
	if result.ExecutionID != x.ExecutionID || result.Check != "passed" || len(result.Turns) != 2 || len(result.Requests) != 3 || result.Version != 2 {
		t.Fatal("result links", result)
	}
	for _, consumer := range []string{"summary", "audit"} {
		seen := 0
		var last int64
		for {
			n := 0
			e = consumeReceipts(s.db, consumer, 7, func(_ *sql.Tx, r Receipt) error {
				if r.Seq <= last {
					t.Error("event ordering")
				}
				last = r.Seq
				n++
				if r.Kind == "ResultRecorded" && r.AggregateID == result.ResultID {
					seen++
				}
				return nil
			})
			if e != nil {
				t.Fatal(e)
			}
			if n == 0 {
				break
			}
		}
		if seen != 1 {
			t.Fatal("result replay", consumer, seen)
		}
	}
	t.Log("two independent paginated consumers and restored execution evidence verified")
	plan.Store(false)
	send(a, "resume", "", "")
	wait(a, ready)
	scope, e := s.GitPreview(a)
	if e != nil || scope.Owned != 1 || scope.Reason != "" {
		t.Fatal("delivery preview", scope, e)
	}
	e = s.SubmitGit(GitRequest{Session: a, Token: scope.Token, Plan: GitPlan{Method: "push", Target: "main", Sync: true}})
	if e != nil {
		t.Fatal("git request", e)
	}
	delivery := wait(a, ready)
	if delivery.Ship == nil || delivery.Ship.Stage != "done" || delivery.Ship.Push != "main" || delivery.Ship.Commit != git("rev-parse", "HEAD") {
		t.Fatal("git delivery", delivery.Ship)
	}
	t.Log("native current agent prompt, local bare origin, fetch, rebase, commit, push and exact remote ref verified")
	conversation, err := s.OpenBotConversation(bot.ID)
	if err != nil {
		t.Fatal(err)
	}
	preview := func(c PlanIntent, count int) Batch {
		c.ConversationID = conversation.ID
		_, e := s.PostBotMessage(c)
		if e != nil {
			t.Fatal(e)
		}
		for deadline := time.Now().Add(20 * time.Second); time.Now().Before(deadline); {
			rows, e := s.BotBatches(bot.ID)
			if e != nil {
				t.Fatal(e)
			}
			if len(rows) > 0 && rows[0].ConversationID == conversation.ID && rows[0].Revision > c.Revision && rows[0].State != "planning" {
				if rows[0].State != "review" || len(rows[0].Tasks) != count {
					t.Fatal("plan", rows[0].State, len(rows[0].Tasks))
				}
				return rows[0]
			}
			time.Sleep(20 * time.Millisecond)
		}
		t.Fatal("plan pending")
		return Batch{}
	}
	materials := []Attachment{
		{Name: "notes.md", Data: base64.StdEncoding.EncodeToString([]byte("# controller-markdown"))},
		{Name: "sample.txt", Data: base64.StdEncoding.EncodeToString([]byte("controller-text"))},
	}
	batch := preview(PlanIntent{ID: uid(), BotID: bot.ID, Files: materials, Text: "#1052 search\n#1051 upload\npage\norder\nsubmit\nfilter"}, 4)
	if !materialsSeen.Load() {
		t.Fatal("planner did not receive both attachments")
	}
	batch = preview(PlanIntent{ID: uid(), BotID: bot.ID, BatchID: batch.ID, Revision: batch.Revision, Text: "拆分订单 split-order"}, 5)
	deliveryScope, e := s.PlanDelivery(batch.ID, batch.Revision)
	if e != nil || deliveryScope.Head != git("rev-parse", "HEAD") || filepath.Clean(deliveryScope.Remote) != filepath.Clean(remote) {
		t.Fatal("delivery scope", e, deliveryScope)
	}
	workers := map[string]string{}
	if dir := os.Getenv("ARGUS_TEST_DSH_BIN"); dir != "" {
		t.Setenv("PATH", dir+string(os.PathListSeparator)+os.Getenv("PATH"))
		frame, err := os.ReadFile("testdata/dsh.sse")
		if err != nil {
			t.Fatal(err)
		}
		local := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			awaitRelease(r)
			w.Header().Set("Content-Type", "text/event-stream")
			fmt.Fprintln(w, strings.Replace(string(frame), `"hello dsh"`, string(encode("hello dsh\n证据：页面未保留状态\n可能原因：参数丢失\n验证办法：对照刷新请求\n分析状态：已分析")), 1))
			w.Write([]byte{10})
		}))
		defer local.Close()
		t.Setenv("DEEPSEEK_API_KEY", "local-only")
		t.Setenv("DEEPSEEK_BASE_URL", local.URL)
		workers[batch.Tasks[2].ID] = "dsh"
	}
	approved, e := s.ApprovePlan(Approval{Workers: workers, Scope: deliveryScope.Token, BatchID: batch.ID, Revision: batch.Revision, Mode: "mr", Target: "release/next"})
	if e != nil || approved.Authorization == "" || approved.Tasks[4].Depends[0] != 4 {
		t.Fatal("approval", e)
	}
	requests, e := s.BotDecisions()
	if e != nil || len(requests) != 1 {
		t.Fatal("business", e)
	}
	followup, err := s.OpenBotConversation(bot.ID)
	if err != nil {
		t.Fatal(err)
	}
	if _, err = s.PostBotMessage(PlanIntent{ID: uid(), BotID: bot.ID, ConversationID: followup.ID, Text: "还有什么在等我决定？"}); err != nil {
		t.Fatal(err)
	}
	for deadline := time.Now().Add(15 * time.Second); ; time.Sleep(25 * time.Millisecond) {
		rows, e := s.BotConversations(bot.ID)
		if e != nil {
			t.Fatal(e)
		}
		if len(rows[0].Messages) >= 3 {
			break
		}
		if time.Now().After(deadline) {
			t.Fatal("waiting for status")
		}
	}
	threads, err := s.BotConversations(bot.ID)
	if err != nil {
		t.Fatal(err)
	}
	hasReference := false
	for _, c := range threads {
		if c.ID == followup.ID && len(c.Batches) == 0 && len(c.Messages) >= 2 && c.Messages[1].Ref == batch.ID && strings.Contains(c.Messages[1].Body, "需要你决定") {
			hasReference = true
		}
	}
	if !hasReference {
		t.Fatal("follow-up must reference original decision without creating a second batch")
	}
	rule := requests[0].Decisions[0]
	_, e = s.ResolveDecision(Resolution{ID: uid(), Session: rule.SessionID, ExecutionID: rule.ExecutionID, RequestID: rule.ID, Scope: rule.Scope, Revision: rule.Revision, Answers: map[string]string{"rule": "原路退款"}})
	if e != nil {
		t.Fatal(e)
	}
	updated, e := s.BotBatches(bot.ID)
	if e != nil {
		t.Fatal(e)
	}
	approved = updated[0]
	if e = s.SetPool([]string{"gpt-5.4", "gpt-5.3-codex"}); e != nil {
		t.Fatal(e)
	}
	holdTasks.Store(true)
	_, e = s.ControlBatch(BatchAction{BatchID: approved.ID, Revision: approved.Revision, Action: "start"})
	if e != nil {
		t.Fatal(e)
	}
	awaitBatch := func(id string) Batch {
		for deadline := time.Now().Add(45 * time.Second); time.Now().Before(deadline); {
			rows, e := s.BotBatches(bot.ID)
			if e != nil {
				t.Fatal(e)
			}
			for _, b := range rows {
				if b.ID == id && b.State == "done" {
					return b
				}
			}
			time.Sleep(25 * time.Millisecond)
		}
		t.Fatal("batch pending")
		return Batch{}
	}
	var inFlight Batch
	for end := time.Now().Add(30 * time.Second); ; {
		rows, err := s.BotBatches(bot.ID)
		if err != nil {
			t.Fatal(err)
		}
		inFlight = rows[0]
		running := 0
		for _, task := range inFlight.Tasks {
			if task.State == "running" {
				running++
			}
		}
		if running == 3 {
			break
		}
		if time.Now().After(end) {
			t.Fatal("concurrent dispatch", inFlight.State, inFlight.Notice, running)
		}
		time.Sleep(20 * time.Millisecond)
	}
	t.Log("three active sessions", inFlight.Tasks[0].Agent, inFlight.Tasks[1].Agent, inFlight.Tasks[2].Agent)
	linked, e := s.ControlBatch(BatchAction{BatchID: inFlight.ID, Revision: inFlight.Revision, Action: "link", TaskID: inFlight.Tasks[1].ID, Text: "#1056 additional evidence for #1051"})
	if e != nil {
		t.Fatal("link", e)
	}
	_, e = s.ControlBatch(BatchAction{BatchID: linked.ID, Revision: linked.Revision, Action: "append", Text: "#1057 independent review"})
	if e != nil {
		t.Fatal("append", e)
	}

	stopFirstTask.Store(true)
	holdTasks.Store(false)
	close(release)
	first := inFlight.Tasks[0]
	running := wait(first.SessionID, func(v View) bool { return v.State == "running" && v.Messages[len(v.Messages)-1].State == "streaming" })
	send(first.SessionID, "stop", "", running.Turn)
	wait(first.SessionID, ready)
	var paused Batch
	for end := time.Now().Add(45 * time.Second); ; {
		rows, err := s.BotBatches(bot.ID)
		if err != nil {
			t.Fatal(err)
		}
		paused = rows[0]
		analyzed := 0
		for _, task := range paused.Tasks {
			if task.State == "analyzed" {
				analyzed++
			}
		}
		if analyzed == 5 && paused.Tasks[0].State == "interrupted" {
			break
		}
		if time.Now().After(end) {
			t.Fatal("manual stop", paused.Tasks[0].State, analyzed)
		}
		time.Sleep(25 * time.Millisecond)
	}
	if _, err := s.ControlBatch(BatchAction{BatchID: paused.ID, Revision: paused.Revision, Action: "retry", TaskID: first.ID}); err != nil {
		t.Fatal(err)
	}
	final := awaitBatch(batch.ID)
	retried := final.Tasks[0]
	if retried.ID != first.ID || retried.SessionID == first.SessionID || len(retried.Previous) != 1 || retried.Previous[0] != first.SessionID || retried.Results[0] != paused.Tasks[0].ResultID {
		t.Fatal("single retry")
	}
	for i := 1; i < len(final.Tasks); i++ {
		if final.Tasks[i].ResultID != paused.Tasks[i].ResultID {
			t.Fatal("unrelated result")
		}
	}
	t.Log("one explicit retry, five original receipts")
	for range 2 {
		history, err := s.BotConversations(bot.ID)
		if err != nil {
			t.Fatal(err)
		}
		summaries, events := 0, 0
		for _, thread := range history {
			if thread.ID == conversation.ID {
				for _, m := range thread.Messages {
					if m.Kind == "summary" && m.Ref == final.ID {
						summaries++
					}
					if m.Kind == "activity" && strings.HasPrefix(m.Body, "执行回执") {
						events++
					}
				}
			}
		}
		if summaries != 1 || events < 5 {
			t.Fatal("conversation receipts", summaries, events)
		}
	}
	t.Log("one durable summary and receipt cursor verified")
	ids := map[string]bool{}
	for _, task := range final.Tasks {
		if task.ResultID == "" || task.State != "analyzed" || ids[task.SessionID] {
			t.Fatal("task receipt")
		}
		card := wait(task.SessionID, ready).Messages[0].Assignment
		expected := len(task.Sources)
		if task.ID == inFlight.Tasks[1].ID {
			expected = len(inFlight.Tasks[1].Sources)
		}
		if card == nil || len(card.Sources) != expected || len(card.Dependencies) != len(task.Depends) {
			t.Fatal("dispatch card", task.Title, card)
		}
		ids[task.SessionID] = true
	}
	pool, e := s.ModelPool()
	if e != nil || len(pool.Recent) < 5 {
		t.Fatal("allocations", e)
	}
	ids[first.SessionID] = true
	observed := map[string]bool{}
	for _, r := range pool.Recent {
		if ids[r.Session] {
			observed[r.Model] = true
		}
	}
	if len(observed) != 2+len(workers) || !observed["gpt-5.4"] || !observed["gpt-5.3-codex"] || len(workers) > 0 && !observed["deepseek-v4-flash"] {
		t.Fatal("model rotation", observed)
	}
	transfer, e := s.HandoffPreview(final.Tasks[3].SessionID)
	if e != nil || !strings.Contains(transfer.Prompt, "原路退款") || transfer.Target != "opencode" || transfer.Scope == "" {
		t.Fatal("handoff", e)
	}
	expanded := awaitBatch(final.ID)
	if len(expanded.Sources) != 8 || len(expanded.Tasks) != 6 || expanded.Tasks[5].Mode != "read" || len(expanded.Tasks[1].Sources) != 2 || expanded.Tasks[1].SessionID != inFlight.Tasks[1].SessionID {
		t.Fatal("eight sources")
	}
	t.Log("eight sources and six independent receipts; linked task retained its session")
	separate := expanded
	a = separate.Tasks[5].SessionID
	updatingTask.Store(true)
	selection := BotEditRequest{BatchID: separate.ID, Revision: separate.Revision, Paths: map[string]string{separate.Tasks[5].ID: "sum.js"}}
	approvedEdit, err := s.PreviewBotChanges(selection)
	if err != nil || len(approvedEdit.Items) != 1 || approvedEdit.Items[0].Test != "node --test" {
		t.Fatal(approvedEdit, err)
	}
	selection.Token = approvedEdit.Token
	editNotes, err := s.AuthorizeBotChanges(selection)
	if err != nil || len(editNotes) > 0 {
		t.Fatal(editNotes, err)
	}
	decision("plan", "approve", "")
	updatingTask.Store(false)
	decision("command", "run", "")
	independent := wait(a, ready)
	if independent.Ship != nil || independent.Workspace == "" || independent.Changes[0].State != "verified" || git("rev-parse", separate.Tasks[5].Branch) != deliveryScope.Head {
		t.Fatal("independent worktree", independent.Ship)
	}
	t.Log("independent source verified with no automatic delivery")
	git("config", "alias.mr", "!echo https://example.invalid/merge_requests/1051")
	a = expanded.Tasks[1].SessionID
	updatingTask.Store(true)
	_, err = s.Dispatch(Command{ID: uid(), Session: a, Action: "send", Text: "明确返回值", EditPath: "sum.js", Directory: s.directory})
	if err != nil {
		t.Fatal(err)
	}
	decision("plan", "approve", "")
	updatingTask.Store(false)
	decision("command", "run", "")
	shipped := wait(a, func(v View) bool { return ready(v) && v.Ship != nil && v.Ship.Stage == "done" })
	if shipped.Ship == nil || shipped.Ship.Stage != "done" || shipped.Ship.MR != "https://example.invalid/merge_requests/1051" || shipped.Ship.Push != expanded.Tasks[1].Branch || shipped.Ship.Plan.Target != "release/next" || shipped.Workspace == "" || !strings.HasPrefix(git("ls-remote", "origin", "refs/heads/"+shipped.TaskBranch), shipped.Ship.Commit+"\t") {
		t.Fatal("verified branch delivery", shipped.Ship, shipped.Notice, shipped.Workspace, shipped.Changes)
	}
	t.Log("approved task worktree edited, tested, committed, pushed to local origin, and recorded the enterprise fixture MR")
	verifiedBatch := awaitBatch(final.ID)
	late, e := s.ControlBatch(BatchAction{BatchID: final.ID, Revision: verifiedBatch.Revision, Action: "link", TaskID: verifiedBatch.Tasks[1].ID, Text: "#1058 confirm acceptance for #1051"})
	if e != nil || !late.Tasks[1].pending() || late.Tasks[1].ScopeCount != 2 {
		t.Fatal("verified input snapshot", e)
	}
	Close(s)
	s = start()
	restored := awaitBatch(final.ID)
	report, e := s.BatchReport(restored.ID, restored.Revision, false)
	if e != nil || !strings.Contains(report, fmt.Sprintf("批次修订 %d", restored.Revision)) || !strings.Contains(report, "原路退款") || !strings.Contains(report, "待核对 · #1058") || !strings.Contains(report, shipped.Ship.Commit) {
		t.Fatal("supplement after reopen", e, report)
	}
	if len(workers) > 0 && (!strings.Contains(report, "hello dsh") || restored.Tasks[2].Agent != "dsh") {
		t.Fatal("mixed results", report)
	}
	dest := filepath.Join(root, "results.md")
	ConfigureExport(s, func() (string, error) { return dest, nil })
	if _, err := s.SaveBatchPreview(restored.ID, restored.Revision, report); err != nil {
		t.Fatal(err)
	}
	data, err := os.ReadFile(dest)
	if err != nil || string(data) != report {
		t.Fatal("saved report", err)
	}
	_, e = s.ControlBatch(BatchAction{BatchID: restored.ID, Revision: restored.Revision, Action: "supplement", TaskID: restored.Tasks[1].ID})
	if e != nil {
		t.Fatal(e)
	}
	reviewed := awaitBatch(final.ID)
	if len(reviewed.Tasks) != 7 || reviewed.Tasks[6].Mode != "read" || reviewed.Tasks[6].RelatedTask != restored.Tasks[1].ID {
		t.Fatal("read supplement")
	}
	t.Log("restored original coverage and explicitly requested read-only supplement")
	t.Log("native read-only planner preserved six sources through two revisions and scoped approval")
	baseStart := time.Now()
	rows, err := s.ArchivePreview()
	if err != nil {
		t.Fatal(err)
	}
	originalCalls := calls.Load()
	var token string
	for _, row := range rows {
		if row.ID == b {
			token = row.Token
		}
	}
	notes, err := s.Archive([]ArchiveRequest{{ID: b, Token: token}})
	if err != nil || len(notes) != 1 || notes[0].Scope != "synced" {
		t.Fatal(notes, err)
	}
	if _, err = s.Snapshot(); err != nil {
		t.Fatal(err)
	}
	t.Log("archive baseline with preview and snapshot", time.Since(baseStart))
	if err = s.RestoreArchive(b); err != nil {
		t.Fatal(err)
	}
	after, err := s.Snapshot()
	if err != nil {
		t.Fatal(err)
	}
	found := false
	for _, v := range after.Sessions {
		if v.ID == b && v.Thread == other.Thread && !v.Archived && v.NativeState == "available" && len(v.Messages) == len(other.Messages) {
			found = true
		}
	}
	if !found || originalCalls != calls.Load() {
		t.Fatal("archive identity or message continuity")
	}
	for _, already := range []bool{false, true} {
		s.mu.Lock()
		src := s.sessions[b]
		seq := src.seq
		external := &session{Session: src.Session}
		s.mu.Unlock()
		if already {
			if err = s.codexArchive(external, true, nil); err != nil {
				t.Fatal(err)
			}
			baseStart = time.Now()
			if _, err = s.ArchivePreview(); err != nil {
				t.Fatal(err)
			}
			if err = s.codexArchive(external, true, nil); err != nil {
				t.Fatal(err)
			}
			if _, err = s.Snapshot(); err != nil {
				t.Fatal(err)
			}
			t.Log("already archived baseline (excludes local commit)", time.Since(baseStart))
		}
		start := time.Now()
		elapsed, e := s.ArchiveOne(b, seq, "")
		if e != nil || elapsed["before"] == 0 || already != (elapsed["update"] == 0) || !already && elapsed["after"] == 0 {
			t.Fatal(e, elapsed)
		}
		t.Log("single archive", already, time.Since(start), "microseconds", elapsed)
		if err = s.RestoreArchive(b); err != nil {
			t.Fatal(err)
		}
	}
	t.Log("archived and restored original Codex thread without a new model request")
	conversation, err = s.OpenBotConversation(bot.ID)
	if err != nil {
		t.Fatal(err)
	}
	const material = "先看看有没有重复，暂时别派任务。\n25761001 搜索\n25761002 上传\n25761003 分页\n25761004 退款\n25761005 订单\n25761006 搜索条件丢失"
	if _, err = s.PostBotMessage(PlanIntent{ID: uid(), BotID: bot.ID, ConversationID: conversation.ID, Text: material}); err != nil {
		t.Fatal(err)
	}
	waitDiscussion := func(kind, body string) string {
		for deadline := time.Now().Add(20 * time.Second); time.Now().Before(deadline); time.Sleep(20 * time.Millisecond) {
			rows, e := s.BotConversations(bot.ID)
			if e != nil {
				t.Fatal(e)
			}
			for _, c := range rows {
				// The process-release event can arrive before this polling read.
				count := len(c.Messages)
				if count == 4 && c.Messages[3].Kind == "activity" && strings.HasPrefix(c.Messages[3].Body, "主控对话 · 已释放") {
					count--
				}
				if c.ID == conversation.ID && count == 3 && strings.Contains(c.Messages[1].Body, "list_agents · 已返回") && c.Messages[2].Kind == kind && c.Messages[2].Body == body {
					return c.Messages[2].ID
				}
			}
		}
		t.Fatal("waiting for bot", kind)
		return ""
	}
	stream := waitDiscussion("stream", "OK")
	close(botGate)
	if stream != waitDiscussion("discussion", "OK-material") {
		t.Fatal("discussion identity")
	}
	t.Log("Bot first delta visible while response held, completed message retained once")
	split := preview(PlanIntent{ID: uid(), BotID: bot.ID, Text: "确认下发"}, 4)
	if len(split.Sources) != 6 {
		t.Fatal("missing materials")
	}
	if _, err = s.PostBotMessage(PlanIntent{ID: uid(), BotID: bot.ID, ConversationID: conversation.ID, BatchID: split.ID, Revision: split.Revision, Text: "就照选好的去查", Deferred: []string{split.Tasks[3].ID}}); err != nil {
		t.Fatal(err)
	}
	for deadline := time.Now().Add(40 * time.Second); ; time.Sleep(50 * time.Millisecond) {
		rows, e := s.BotBatches(bot.ID)
		if e != nil {
			t.Fatal(e)
		}
		if len(rows) > 0 && rows[0].ID == split.ID && rows[0].State == "done" {
			bound := map[string]bool{}
			for _, task := range rows[0].Tasks[:3] {
				if task.State != "analyzed" || task.ResultID == "" || task.ExecutionID == "" || task.SessionID == "" || bound[task.SessionID] {
					t.Fatal("worker binding", task.State)
				}
				bound[task.SessionID] = true
			}
			if last := rows[0].Tasks[3]; last.State != "deferred" || last.SessionID != "" {
				t.Fatal("deferred", last.State)
			}
			break
		}
		if time.Now().After(deadline) {
			t.Fatal("text dispatch", rows[0].State, rows[0].Notice)
		}
	}
	counts, e = s.BotCounts()
	if e != nil || counts[bot.ID] == nil || counts[bot.ID].Done < 3 {
		t.Fatal("task counts", e)
	}
	t.Log("Bot conversation confirmed three independent worker results with one deferred group")
	deadline := time.Now().Add(22 * time.Second)
	for {
		history, e := s.BotConversations(bot.ID)
		if e != nil {
			t.Fatal(e)
		}
		complete := false
		for _, thread := range history {
			if thread.ID != conversation.ID {
				continue
			}
			for _, m := range thread.Messages {
				if m.Kind != "summary" || m.Ref != split.ID {
					continue
				}
				if m.ReportState == "review" {
					t.Fatal("report not accepted")
				}
				if len(m.Findings) == 3 && len(m.Findings[0].Refs) == 1 && len(m.Findings[1].Refs) == 1 && len(m.Findings[2].Refs) == 1 && m.Findings[0].Refs[0].TaskID == split.Tasks[0].ID && m.Findings[1].Refs[0].SessionID != "" && m.Findings[2].Refs[0].SessionID != "" {
					complete = true
				}
			}
		}
		if complete {
			break
		}
		if time.Now().After(deadline) {
			t.Fatal("no referenced report", reports.Load())
		}
		time.Sleep(50 * time.Millisecond)
	}
	t.Log("Bot report reviewed all three independent receipts")
	Close(s)
	s = nil
	reportCount := reports.Load()
	s = start()
	threads, err = s.BotConversations(bot.ID)
	if err != nil {
		t.Fatal(err)
	}
	count := 0
	for _, topic := range threads {
		if topic.ID == conversation.ID {
			for _, m := range topic.Messages {
				if m.Kind == "summary" && m.Ref == split.ID && m.ReportState == "complete" && len(m.Findings) == 3 && len(m.Sources) == 3 && m.Sources[0].SessionID == m.Findings[0].Refs[0].SessionID {
					count++
				}
			}
		}
	}
	if count != 1 || reports.Load() != reportCount {
		t.Fatal("restored report", count)
	}
	t.Log("SQLite reopen retained one cited summary without re-running the coordinator")
	empty, e := s.OpenBotConversation(bot.ID)
	if e != nil {
		t.Fatal(e)
	}
	if e = s.DeleteBotConversation(bot.ProjectID, bot.ID, empty.ID, empty.Revision, 0); e != nil {
		t.Fatal(e)
	}
	for _, topic := range threads {
		if topic.ID == conversation.ID {
			if e = s.DeleteBotConversation(bot.ProjectID, bot.ID, topic.ID, topic.Revision, len(topic.Batches)); e != nil {
				t.Fatal(e)
			}
		}
	}
	Close(s)
	s = nil
	s = start()
	visible, e := s.BotConversations(bot.ID)
	if e != nil || len(visible) != len(threads)-1 {
		t.Fatal("visible topics", e)
	}
	savedBatch, e := batchFrom(s.db, split.ID)
	if e != nil || !savedBatch.Tasks[0].hasReceipt() || s.sessions[savedBatch.Tasks[0].SessionID] == nil || reports.Load() != reportCount {
		t.Fatal("retained task receipt", e)
	}
	t.Log("Removed empty and completed topics; original task, receipt and child still accessible after restart")

	Close(s)
	s = nil
	onDisk, err := os.ReadFile(filepath.Join(home, "config.toml"))
	if err != nil || string(onDisk) != cfg || mcpCalls.Load() == 0 {
		t.Fatal("profile or MCP discovery", err, mcpCalls.Load())
	}
	t.Log("Native MCP registration contacted, config.toml unchanged")

}
