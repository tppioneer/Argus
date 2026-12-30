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
	"strconv"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

// Opt-in Linux integration exercise. Both CLIs, Git, Docker and SQLite are
// real. Model replies and the enterprise git-mr command are local fixtures.
func TestBotPortfolio(t *testing.T) {
	exe, bin, image := os.Getenv("ARGUS_TEST_CODEX"), os.Getenv("ARGUS_TEST_DSH_BIN"), os.Getenv("ARGUS_TEST_CHECK_IMAGE")
	if exe == "" || bin == "" || image == "" {
		t.Skip("requires both official CLIs and the local Docker fixture")
	}
	saved := checkProfiles["go"]
	defer func() { checkProfiles["go"] = saved }()
	checkProfiles["go"] = [2]string{image, `/bin/sh -c 'count=0; for f in issue*.go; do { read pkg && read value; } < "$f"; case "$value" in *" = 2") count=$((count+1));; esac; done; test "$count" = 2'`}
	root, home := t.TempDir(), t.TempDir()
	t.Setenv("CODEX_HOME", home)
	t.Setenv("OPENAI_API_KEY", "")
	t.Setenv("CODEX_API_KEY", "")
	t.Setenv("PATH", bin+string(os.PathListSeparator)+os.Getenv("PATH"))
	frame, err := os.ReadFile("testdata/dsh.sse")
	if err != nil {
		t.Fatal(err)
	}
	// Hold the first provider requests until both workers are in flight.
	var dshReads, seq atomic.Int32
	var steps [11]atomic.Int32
	codexReady, dshReady := make(chan struct{}), make(chan struct{})
	overlap := func(mine, other chan struct{}) {
		close(mine)
		select {
		case <-other:
		case <-time.After(20 * time.Second):
			t.Error("no worker overlap")
		}
	}
	dsh := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var req struct{ Tools []struct{ Name string } }
		json.NewDecoder(r.Body).Decode(&req)
		w.Header().Set("Content-Type", "text/event-stream")
		for _, tool := range req.Tools {
			if strings.HasSuffix(tool.Name, "repo_read") && dshReads.Add(1) == 1 {
				overlap(dshReady, codexReady)
				emitDshCall(w, 1, tool.Name, object{"path": "issue104828.go"})
				return
			}
		}
		fmt.Fprintln(w, strings.Replace(string(frame), "hello dsh", "issue104828.go 常量已为 2，已有修复，无需改动", 1))
	}))
	defer dsh.Close()
	t.Setenv("DEEPSEEK_API_KEY", "local-only")
	t.Setenv("DEEPSEEK_BASE_URL", dsh.URL)
	id := regexp.MustCompile(`DTS(10482[1-9]|10483[01])`)
	provider := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !strings.HasSuffix(r.URL.Path, "/responses") {
			http.NotFound(w, r)
			return
		}
		raw, _ := io.ReadAll(r.Body)
		body := string(raw)
		n := seq.Add(1)
		switch {
		case strings.Contains(body, "ARGUS_EVIDENCE_V1"):
			emitWorkerReply(w, n, "", nil, `{"findings":[{"kind":"fact","text":"七项已取得交付回执","refs":[1,3,4,5,6,7,8]},{"kind":"fact","text":"一项已有修复","refs":[2]},{"kind":"fact","text":"已完成业务确认、依赖分析和独立追加","refs":[9,10,11]}]}`)
		case strings.Contains(body, "只生成一行提交说明"):
			emitWorkerReply(w, n, "", nil, "fix: correct issue constant")
		default:
			match := id.FindStringSubmatch(body)
			if len(match) < 2 {
				t.Errorf("missing task number in provider request %d", n)
				return
			}
			issue, _ := strconv.Atoi(match[1])
			step := steps[issue-104821].Add(1)
			path := "issue" + match[1] + ".go"
			if step == 1 && !strings.Contains(body, "请逐项核对常量") {
				t.Error("missing worker preference")
			}
			if issue == 104829 && step == 1 && (!strings.Contains(body, "保留") || !strings.Contains(body, "产品口径")) {
				t.Error("missing decision or supplementary material")
			}
			if issue == 104830 && step == 1 && !strings.Contains(body, "已核对 issue104829.go") {
				t.Error("missing prerequisite")
			}
			if issue == 104821 && step == 1 {
				overlap(codexReady, dshReady)
			}
			switch {
			case step == 1:
				emitWorkerReply(w, n, "repo_read", object{"path": path}, "")
			case step == 2 && issue <= 104827:
				emitWorkerReply(w, n, "repo_edit", object{"path": path, "before": " = 1", "after": " = 2"}, "")
			default:
				emitWorkerReply(w, n, "", nil, "已核对 "+path+" 的常量及要求。")
			}
		}
	}))
	defer provider.Close()
	cfg := fmt.Sprintf("model = %q\nmodel_provider = %q\n[model_providers.local_fixture]\nname = %q\nbase_url = %q\nwire_api = %q\n", "gpt-5.4", "local_fixture", "Argus", provider.URL+"/v1", "responses")
	write := func(dir, name, text string) {
		if e := os.WriteFile(filepath.Join(dir, name), []byte(text), 0600); e != nil {
			t.Fatal(e)
		}
	}
	write(home, "config.toml", cfg)
	s, err := open(root, []string{exe})
	if err != nil {
		t.Fatal(err)
	}
	defer func() {
		if s != nil {
			Close(s)
		}
	}()
	git := func(args ...string) string {
		v, e := gitAt(s.directory, args...)
		if e != nil {
			t.Fatal(args, e)
		}
		return v
	}
	write(s.directory, "go.mod", "module portfolio\n")
	var lines []string
	var tasks []Task
	for i, no := range []int{104821, 104828, 104822, 104823, 104824, 104825, 104826, 104827, 104829, 104830, 104831} {
		value := 1
		if no == 104828 {
			value = 2
		}
		write(s.directory, fmt.Sprintf("issue%d.go", no), fmt.Sprintf("package portfolio\nconst issue%d = %d\n", no, value))
		if i == 10 {
			break
		}
		title := fmt.Sprintf("DTS%d 核对常量", no)
		lines = append(lines, title)
		tasks = append(tasks, Task{Title: title, Reason: "按单核实", Sources: []int{i + 1}, Checks: []string{"核对对应常量"}})
	}
	tasks[8].Question = "是否保留现有值？"
	tasks[8].Options = []string{"保留", "调整"}
	tasks[9].Depends = []int{9}
	git("init", "-b", "develop")
	git("config", "user.name", "Argus")
	git("config", "user.email", "argus@example.invalid")
	git("config", "alias.mr", `!echo https://example.invalid/mr/$(git rev-parse --short HEAD)`)
	git("add", ".")
	git("commit", "-m", "baseline")
	remote := filepath.Join(root, "remote.git")
	git("init", "--bare", remote)
	git("remote", "add", "origin", remote)
	git("push", "origin", "develop")
	bot := ProjectBot{ID: uid(), ProjectID: useDefaultProject(t, s).ID, Name: "十单联验", Worker: BotRole{Prompt: "请逐项核对常量"}, Program: exe, Revision: 1, Limit: 3}
	if _, err = s.db.Exec("INSERT INTO project_bots VALUES(?,?,?,?)", bot.ID, bot.ProjectID, 1, string(encode(bot))); err != nil {
		t.Fatal(err)
	}
	topic, err := s.OpenBotConversation(bot.ID)
	if err != nil {
		t.Fatal(err)
	}
	b, _, err := s.preparePlan(PlanIntent{ID: uid(), BotID: bot.ID, ConversationID: topic.ID, Text: strings.Join(lines, "\n")})
	if err != nil || !b.acceptPlan(string(encode(object{"Tasks": tasks}))) {
		t.Fatal("plan", err)
	}
	b.Tasks[1].Agent = "dsh"
	b.Tasks[1].Program = filepath.Join(bin, "..", "@deepseek-ai", "dsh", "lib", "bin.js")
	if err = s.saveBatch(&b); err != nil {
		t.Fatal(err)
	}
	scope, err := s.PlanDelivery(b.ID, b.Revision)
	if err != nil {
		t.Fatal(err)
	}
	started := time.Now()
	b, err = s.ApprovePlan(Approval{BatchID: b.ID, Revision: b.Revision, Scope: scope.Token, Mode: "mr", Target: "develop", Start: true})
	if err != nil {
		t.Fatal(err)
	}
	peak := 0
	var first time.Duration
	await := func(count int) {
		t.Helper()
		for {
			rows, e := s.BotBatches(bot.ID)
			if e != nil {
				t.Fatal(e)
			}
			b = rows[0]
			active, done := 0, 0
			for _, x := range b.Tasks {
				if x.reviewing() || x.State == "running" {
					active++
				}
				if x.hasReceipt() {
					done++
				}
			}
			if first == 0 && done > 0 {
				first = time.Since(started)
			}
			peak = max(peak, active)
			if active > bot.Limit {
				t.Fatal("peak", peak)
			}
			if done == count {
				return
			}
			if time.Since(started) > 95*time.Second || b.State == "paused" {
				for _, x := range b.Tasks {
					t.Log(x.Title, x.State, x.Summary, x.Review)
				}
				t.Fatal("awaiting", count, b.State, b.Notice)
			}
			time.Sleep(40 * time.Millisecond)
		}
	}
	await(8)
	trees := map[string]bool{}
	delivered := map[string]bool{}
	for i, x := range b.Tasks[:8] {
		if x.Workspace == "" || trees[x.Workspace] || len(x.Evidence) == 0 {
			t.Fatal("workspace or evidence", x.Title, x.Summary)
		}
		trees[x.Workspace] = true
		if i == 1 {
			if x.Agent != "dsh" || x.State != "analyzed" || x.Evidence[0].Tool != "repo_read" || !strings.Contains(x.Summary, "已有修复") {
				t.Fatal(x.Summary)
			}
			continue
		}
		v := x.Review
		if v == nil || v.Validation != "passed" || v.Delivery != "done" || v.Push != x.Branch || v.Commit == "" || !strings.HasPrefix(v.MR, "https://example.invalid/mr/"+v.Commit[:7]) || !strings.HasPrefix(git("ls-remote", "origin", "refs/heads/"+x.Branch), v.Commit+"\t") {
			t.Fatalf("%s %+v %s", x.Title, v, x.Summary)
		}
		delivered[x.SessionID] = true
		t.Log(x.Title, x.Branch, v.Commit[:10], v.MR)
	}
	req, e := s.BotDecisions()
	if e != nil || len(req) != 1 || b.Tasks[9].State != "ready" || b.Tasks[9].SessionID != "" {
		t.Fatal("decision", e)
	}
	d := req[0].Decisions[0]
	if len(d.Answers) != 0 || d.ID != b.Tasks[8].Rule.ID {
		t.Fatal("decision reference")
	}
	t.Log("first", first, "stage", time.Since(started), len(delivered), "deliveries, 1 no change, 1 decision, 1 dependency")
	b, e = s.ControlBatch(BatchAction{Action: "append", BatchID: b.ID, Revision: b.Revision, Text: "DTS104831 查一下，先别改"})
	if e != nil {
		t.Fatal(e)
	}
	await(9)
	extra := b.Tasks[10]
	if extra.Mode != "read" || extra.Mandate.Target != "" || extra.Mandate.Origin != "" || extra.Mandate.IntentRef == b.Tasks[0].Mandate.IntentRef || extra.Workspace != "" || !extra.hasReceipt() {
		t.Fatal("independent analysis", extra.State)
	}
	s.mu.Lock()
	busy := s.turnTail[topic.ID] != nil
	s.mu.Unlock()
	if busy {
		t.Fatal("waiting coordinator still owns a turn")
	}
	linked, e := s.ControlBatch(BatchAction{BatchID: b.ID, Revision: b.Revision, Action: "link", TaskID: b.Tasks[8].ID, Text: "DTS104829 补充产品口径，仅核对当前常量"})
	if e != nil || len(linked.Tasks) != 11 || len(linked.Tasks[8].Sources) != 2 || linked.Tasks[8].Rule.ID != d.ID {
		t.Fatal("material", e)
	}
	_, e = s.ResolveDecision(Resolution{ID: uid(), Session: d.SessionID, ExecutionID: d.ExecutionID, RequestID: d.ID, Scope: d.Scope, Revision: d.Revision, Answers: map[string]string{"rule": "保留"}})
	if e != nil {
		t.Fatal(e)
	}
	await(11)
	if b.State != "done" || peak != bot.Limit {
		t.Fatal(b.State, peak)
	}
	t.Log("finished", time.Since(started), "peak", peak)
	for {
		var total, ready, groups, decisions int
		if e = s.db.QueryRow("SELECT count(*),count(distinct selection),count(case when state='complete' then 1 end) FROM bot_wakes WHERE batch=? AND condition='results'", b.ID).Scan(&total, &groups, &ready); e != nil {
			t.Fatal(e)
		}
		if e = s.db.QueryRow("SELECT count(*) FROM bot_wakes WHERE batch=? AND condition='decision'", b.ID).Scan(&decisions); e != nil {
			t.Fatal(e)
		}
		if total == 1 && total == groups && ready == groups && decisions == 1 {
			t.Log("summaries", groups, "decision wakes", decisions, time.Since(started))
			break
		}
		if time.Since(started) > 40*time.Second {
			t.Fatal("summaries", total, groups, ready, decisions)
		}
		time.Sleep(60 * time.Millisecond)
	}
	var raw string
	var report citedReport
	if e = s.db.QueryRow("SELECT summary FROM bot_wakes WHERE batch=? AND condition='results'", b.ID).Scan(&raw); e != nil || json.Unmarshal([]byte(raw), &report) != nil || len(report.Sources) != 11 || len(report.Findings) != 3 {
		t.Fatal("summary", e)
	}
	refs := map[string]Evidence{}
	for _, row := range report.Findings {
		for _, ref := range row.Refs {
			refs[ref.TaskID] = ref
		}
	}
	for _, x := range b.Tasks {
		ref := refs[x.ID]
		if ref.ResultID != x.ResultID || ref.ExecutionID != x.ExecutionID || ref.SessionID != x.SessionID {
			t.Fatal("citation", x.Title)
		}
	}
	before := seq.Load()
	Close(s)
	s, err = open(root, []string{exe})
	if err != nil {
		t.Fatal(err)
	}
	stored, e := s.BotBatches(bot.ID)
	if e != nil || len(stored) != 1 || len(stored[0].Tasks) != 11 {
		t.Fatal(e)
	}
	for i, x := range stored[0].Tasks {
		if x.receiptKey() != b.Tasks[i].receiptKey() {
			t.Fatal(x.Title)
		}
		if delivered[x.SessionID] {
			s.mu.Lock()
			card := s.sessions[x.SessionID].boardCard("worker", bot.ProjectID, x.Title, 0, true)
			s.mu.Unlock()
			if card.Phase != "已创建 MR" {
				t.Fatal(x.Title, card.Phase)
			}
		}
	}
	rows, e := s.ArchivePreview()
	if e != nil {
		t.Fatal(e)
	}
	var clean []ArchiveRequest
	for _, r := range rows {
		if delivered[r.ID] {
			if r.Block != "" || r.Protect != "" {
				t.Fatal(r.Block, r.Protect)
			}
			clean = append(clean, ArchiveRequest{ID: r.ID, Token: r.Token, Clean: true, LocalOnly: r.LocalReason != ""})
		}
	}
	if len(clean) != 7 {
		t.Fatal("clean", len(clean))
	}
	result, e := s.Archive(clean)
	t.Log(result)
	if e != nil {
		t.Fatal(e)
	}
	for _, x := range b.Tasks {
		if delivered[x.SessionID] {
			if _, e = os.Stat(x.Workspace); !os.IsNotExist(e) {
				t.Fatal("worktree", x.Title, e)
			}
		}
	}
	if seq.Load() != before {
		t.Fatal("unexpected model turn")
	}
	if git("branch", "--show-current") != "develop" || git("status", "--porcelain") != "" {
		t.Fatal("source tree")
	}
	t.Log("restored 11 receipts, reclaimed 7 delivered worktrees")
}
