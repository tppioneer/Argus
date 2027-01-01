package live

import (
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

func TestFiftySubscriptions(t *testing.T) {
	s, v, bot, topic := sampleInbox(t)
	for i := range 50 {
		if _, err := s.SaveObservation(BotSubscription{Bot: bot.ID, Project: bot.ProjectID, Topic: topic, Instance: v.Instance, SourceRevision: 1, Resource: fmt.Sprint(25761008 + i), Active: true}); err != nil {
			t.Fatal(err)
		}
	}
	cfg := SourceMapping{Kind: "dts", Rows: "items", Next: "next", Fields: map[string]string{"id": "id", "revision": "rev", "resource": "id", "summary": "title"}}
	changes := []object{}
	for _, i := range []int{0, 5, 9, 26, 49} {
		changes = append(changes, object{"id": fmt.Sprint(25761008 + i), "rev": "2", "title": "指派变化"})
	}
	data := encode(object{"items": changes, "next": "next-page"})
	start := time.Now()
	page, next, err := mapPage(cfg, data)
	if err != nil {
		t.Fatal(err)
	}
	if _, err = (producer{v.Instance, v.Account, ""}).accept(s.db, page, []string{"observe"}, "", next); err != nil {
		t.Fatal(err)
	}
	view, err := s.BotObservations(bot.ID)
	if err != nil || len(view.Rules) != 50 || len(view.Recent) != 5 {
		t.Fatal(err)
	}
	for _, r := range view.Recent {
		if len(r.Options) != 1 || r.Chosen != r.Options[0] {
			t.Fatal(r.State)
		}
	}
	t.Logf("rules=50 page=1 changes=5 elapsed=%s", time.Since(start))
}

// One physical Codex App Server per worker. The only model endpoint is loopback.
func TestCodexAssignmentReplay(t *testing.T) {
	exe := os.Getenv("ARGUS_TEST_CODEX")
	if exe == "" {
		t.Skip("requires Codex CLI fixture")
	}
	var calls atomic.Int32
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !strings.HasSuffix(r.URL.Path, "/responses") {
			http.NotFound(w, r)
			return
		}
		data, _ := io.ReadAll(r.Body)
		n := calls.Add(1)
		time.Sleep(180 * time.Millisecond)
		if strings.Contains(string(data), "ARGUS_EVIDENCE_V1") {
			emitWorkerReply(w, n, "", nil, `{"findings":[{"kind":"fact","text":"已分析","refs":[1]}]}`)
			return
		}
		emitWorkerReply(w, n, "", nil, "证据：导出问题单材料。可能原因：页数统计。验证办法：核对末行。分析状态：已分析。")
	}))
	defer server.Close()
	runAssignedPortfolio(t, exe, server.URL+"/v1", "gpt-5.4")
	t.Logf("fixture responses=%d", calls.Load())
}
func runAssignedPortfolio(t *testing.T, exe, url, model string) {
	t.Helper()
	home := t.TempDir()
	t.Setenv("CODEX_HOME", home)
	t.Setenv("OPENAI_API_KEY", "")
	t.Setenv("CODEX_API_KEY", "")
	cfg := fmt.Sprintf("model = %q\nmodel_provider = \"local_fixture\"\n[model_providers.local_fixture]\nname = \"Argus\"\nbase_url = %q\nwire_api = \"responses\"\n", model, url)
	if err := os.WriteFile(filepath.Join(home, "config.toml"), []byte(cfg), 0600); err != nil {
		t.Fatal(err)
	}
	s, p, bot, _ := assignmentInbox(t, exe)
	if err := os.WriteFile(filepath.Join(s.directory, "export.go"), []byte("package export\nfunc End(total int) int { return total - 1 }\n"), 0600); err != nil {
		t.Fatal(err)
	}
	var events []sourceEvent
	for i := range 10 {
		e := assigned(fmt.Sprint(25761008 + i))
		e.Summary = fmt.Sprintf("导出 %d 行时丢最后一行，请检查 export.go 中 End 的返回值作为排他上界是否正确。只分析，报告不超过 80 字。", 100+i)
		events = append(events, e)
	}
	start := time.Now()
	if _, err := p.accept(s.db, events, []string{"observe"}, "", "page-1"); err != nil {
		t.Fatal(err)
	}
	s.mu.Lock()
	s.wake()
	s.mu.Unlock()
	var first time.Duration
	peak := 0
	for time.Since(start) < 4*time.Minute {
		s.mu.Lock()
		list, err := s.batchesLocked()
		used := 0
		for _, b := range list {
			for _, u := range b.Tasks {
				if s.takesSlot(u) {
					used++
				}
			}
		}
		s.mu.Unlock()
		if err != nil {
			t.Fatal(err)
		}
		peak = max(peak, used)
		batches, err := s.BotBatches(bot.ID)
		if err != nil || len(batches) != 10 {
			t.Fatal(len(batches), err)
		}
		results := 0
		ids := map[string]bool{}
		for _, b := range batches {
			u := b.Tasks[0]
			if u.State == "analyzed" && u.ResultID != "" {
				if ids[u.SessionID] || u.SessionID == "" || u.Ticket.State != "completed" {
					t.Fatal("assignment identity")
				}
				ids[u.SessionID] = true
				results++
				if first == 0 {
					first = time.Since(start)
				}
			} else if u.State != "ready" && u.State != "running" && u.State != "checking" {
				t.Fatalf("unexpected task state %s / %s %q after %s", u.State, b.State, b.Notice, time.Since(start))
			}
		}
		if results == 10 {
			if peak > 3 || peak < 1 {
				t.Fatal(peak)
			}
			t.Logf("tasks=%d peak=%d first_result=%s elapsed=%s", results, peak, first, time.Since(start))
			return
		}
		time.Sleep(30 * time.Millisecond)
	}
	t.Fatal("waiting for results")
}

// Ten new assignments, three updates and one linked IM mention exercise
// production routing and SQLite without invoking a model for any update.
func TestFeedbackPortfolio(t *testing.T) {
	s, p, bot, topic := assignmentInbox(t)
	im := EventSource{Instance: "im-dev", Revision: 1, Enabled: true, EventManifest: EventManifest{Account: "development", Runtime: "bridge", Events: []string{"mention"}}}
	if _, err := s.db.Exec("INSERT INTO event_sources VALUES(?,1,?,1,0)", im.Instance, string(encode(im))); err != nil {
		t.Fatal(err)
	}
	if _, err := s.SaveObservation(BotSubscription{Instance: im.Instance, SourceRevision: 1, Project: bot.ProjectID, Bot: bot.ID, Topic: topic, Actor: "lead", Repo: "repo", Active: true}); err != nil {
		t.Fatal(err)
	}
	var input, changes []sourceEvent
	for i := range 10 {
		e := assigned(fmt.Sprint(25761008 + i))
		e.Reference = "https://tracker.example.invalid/tickets/" + e.Resource
		input = append(input, e)
	}
	start := time.Now()
	if _, err := p.accept(s.db, input, []string{"observe"}, "", "p1"); err != nil {
		t.Fatal(err)
	}
	expected := map[string]string{}
	for _, i := range []int{1, 4, 7} {
		e := input[i]
		var task string
		if err := s.db.QueryRow("SELECT c.ticket FROM bot_claims c JOIN bot_incoming i ON i.receipt=c.receipt WHERE i.event=?", e.ID).Scan(&task); err != nil {
			t.Fatal(err)
		}
		expected[e.ID] = task
		e.Status = "triaged"
		e.Revision = "2"
		e.Summary = "补充日志"
		changes = append(changes, e)
	}
	if _, err := p.accept(s.db, changes, []string{"observe"}, "p1", "p2"); err != nil {
		t.Fatal(err)
	}
	mention := sourceEvent{ID: "msg-1", Revision: "1", Type: "mention", Thread: "dev/1", Actor: "lead", Repo: "repo", Resource: "channel/7", Reference: changes[0].Reference, Summary: "转发"}
	if _, err := (producer{im.Instance, im.Account, ""}).accept(s.db, []sourceEvent{mention}, []string{"observe"}, "", ""); err != nil {
		t.Fatal(err)
	}
	view, err := s.BotObservations(bot.ID)
	if err != nil || len(view.Recent) != 14 {
		t.Fatal(err, len(view.Recent))
	}
	correct := 0
	for _, r := range view.Recent {
		if r.State == "evidence" {
			key := r.Resource
			if r.Kind == "mention" {
				key = changes[0].ID
			}
			if expected[key] == "" || r.Ticket != expected[key] {
				t.Fatal("ownership", r.Kind)
			}
			correct++
		}
	}
	var count int
	if err = s.db.QueryRow("SELECT count(*) FROM bot_batches").Scan(&count); err != nil || count != 10 || correct != 4 {
		t.Fatal(err, count, correct)
	}
	t.Logf("responsibilities=%d evidence=%d elapsed=%s", count, correct, time.Since(start))
}
