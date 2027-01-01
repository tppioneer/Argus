package live

import (
	"encoding/json"
	"fmt"
	"testing"
	"time"
)

func TestWorkBaselineDiscoveryAndTask(t *testing.T) {
	s, err := open(t.TempDir(), nil)
	check := func(err error) {
		t.Helper()
		if err != nil {
			t.Fatal(err)
		}
	}
	check(err)
	defer Close(s)
	p := useDefaultProject(t, s)
	bot := ProjectBot{ID: uid(), Name: "巡检助手", ProjectID: p.ID, Revision: 1, Limit: 3}
	_, err = s.db.Exec("INSERT INTO project_bots VALUES(?,?,1,?)", bot.ID, p.ID, string(encode(bot)))
	check(err)
	topic, err := s.OpenBotConversation(bot.ID)
	check(err)
	s.mu.Lock()
	defer s.mu.Unlock()
	w := WorkScope{WorkConfig: WorkConfig{Server: "issues", Source: "fixture", Branch: "main", Minutes: 15, Level: "read", Instruction: "分析新增问题单"}, Key: uid(), Worker: "codex", Repository: digest(encode([]string{p.ID, p.key, p.Directory}))}
	tx, err := s.db.Begin()
	check(err)
	defer tx.Rollback()
	check(storeWork(tx, bot.ID, topic.ID, 1, w))
	check(tx.Commit())
	var facts []workFact
	for i, n := range []int{3, 4} {
		view, err := workView(s.db, bot.ID)
		check(err)
		c := workCheck{Bot: bot.ID, ID: uid(), WorkView: view, Project: p}
		_, err = c.begin(s.db, time.Now().UnixMilli())
		check(err)
		for len(facts) < n {
			facts = append(facts, workFact{Resource: fmt.Sprint(25761008 + len(facts)), Version: "1", Proof: uid(), Action: "claim", Summary: "排查订单分页", Mode: "read"})
		}
		count, err := c.finish(s.db, facts)
		check(err)
		if count != i {
			t.Fatalf("round %d received %d", i, count)
		}
	}
	var b Batch
	var raw []byte
	check(s.db.QueryRow("SELECT data FROM bot_batches WHERE bot=?", bot.ID).Scan(&raw))
	check(json.Unmarshal(raw, &b))
	if !s.claimValid(b) || b.Tasks[0].State != "ready" || b.ConversationID != topic.ID {
		t.Fatal("expected a runnable task in the same topic")
	}
}

// Feed two independently granted Bots the same full snapshots, then reserve
// actual scheduler slots without launching paid upstream workers.
func TestWorkSharedInbox(t *testing.T) {
	s, err := open(t.TempDir(), nil)
	check := func(err error) {
		t.Helper()
		if err != nil {
			t.Fatal(err)
		}
	}
	check(err)
	defer Close(s)
	p := useDefaultProject(t, s)
	start := time.Now()
	var bots []workCheck
	for i := range 2 {
		b := ProjectBot{ID: uid(), ProjectID: p.ID, Name: fmt.Sprint("巡检", i), Limit: 3, Revision: 1}
		_, e := s.db.Exec("INSERT INTO project_bots VALUES(?,?,1,?)", b.ID, p.ID, string(encode(b)))
		check(e)
		c, e := s.OpenBotConversation(b.ID)
		check(e)
		bots = append(bots, workCheck{Bot: b.ID, Project: p, WorkView: WorkView{Topic: c.ID, Revision: 1, Scope: WorkScope{Key: uid(), Worker: "codex", Repository: digest(encode([]string{p.ID, p.key, p.Directory})), WorkConfig: WorkConfig{Minutes: 15, Level: "read", Source: "tracker", Instruction: b.Name}}}})
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	run := func(c workCheck, n int) int {
		c.ID = uid()
		_, e := c.begin(s.db, time.Now().UnixMilli())
		check(e)
		var items []workFact
		for i := range n {
			items = append(items, workFact{Resource: fmt.Sprint(25761008 + i), Proof: uid(), Version: "1", Summary: "排查订单分页", Action: "claim", Mode: "read"})
		}
		got, e := c.finish(s.db, items)
		check(e)
		return got
	}
	for _, c := range bots {
		tx, e := s.db.Begin()
		check(e)
		check(storeWork(tx, c.Bot, c.Topic, 1, c.Scope))
		check(tx.Commit())
		run(c, 3)
	}
	total := 0
	for _, c := range bots {
		total += run(c, 13)
	}
	var owned int
	check(s.db.QueryRow("SELECT count(DISTINCT ticket) FROM bot_ownership").Scan(&owned))
	slots := 0
	for {
		b, _, ok := s.nextLocked()
		if !ok {
			break
		}
		a := newSession()
		a.ID = uid()
		a.ExecutionID = uid()
		a.State = "running"
		s.sessions[a.ID] = a
		b.Tasks[0].State = "running"
		b.Tasks[0].SessionID = a.ID
		check(s.saveBatch(&b))
		slots++
	}
	if total != 10 || owned != 10 || slots != 3 {
		t.Fatalf("claims %d tickets %d running %d", total, owned, slots)
	}
	t.Logf("two Bots, 10 unique owners, %d slots, %s", slots, time.Since(start))
}

func TestWorkReviewTracking(t *testing.T) {
	s, e := open(t.TempDir(), nil)
	check := func(err error) {
		t.Helper()
		if err != nil {
			t.Fatal(err)
		}
	}
	check(e)
	defer Close(s)
	p := useDefaultProject(t, s)
	b := ProjectBot{ID: uid(), ProjectID: p.ID, Name: "研发助手", Limit: 3, Revision: 1}
	_, e = s.db.Exec("INSERT INTO project_bots VALUES(?,?,1,?)", b.ID, p.ID, string(encode(b)))
	check(e)
	topic, e := s.OpenBotConversation(b.ID)
	check(e)
	s.mu.Lock()
	defer s.mu.Unlock()
	w := WorkScope{Key: uid(), Account: "fixture", Worker: "codex", Origin: "local", Repository: "repo", WorkConfig: WorkConfig{Level: "mr", Server: "tracker", Source: "tracker", Minutes: 15, Branch: "main"}}
	tx, e := s.db.Begin()
	check(e)
	defer tx.Rollback()
	check(storeWork(tx, b.ID, topic.ID, 1, w))
	var events []workFact
	for i := range 50 {
		batch := Batch{ID: uid(), BotID: b.ID, ProjectID: p.ID, ConversationID: topic.ID, Claim: uid(), Contract: 1, Version: 1, Authorization: uid(), State: "done", Target: "main", Origin: w.Origin, Baseline: uid(), Mode: "mr"}
		mr := fmt.Sprintf("https://code.example.invalid/merge/%d", i+1)
		branch := fmt.Sprintf("fix/issue-%d", i)
		head := fmt.Sprintf("%040x", i+1)
		task := Task{ID: uid(), Mode: "mr", Title: "修复分页", State: "verified", Agent: "codex", Branch: branch, ResultID: uid(), SessionID: uid()}
		task.Review = &WorkerReview{Result: task.ResultID, Validation: "passed", Delivery: "done", Commit: head, MR: mr}
		batch.grantTask(&task, []string{task.ID}, "check", batch.Authorization)
		batch.Tasks = []Task{task}
		check(batch.save(tx))
		_, e = tx.Exec("INSERT INTO bot_ownership VALUES(?,?,?,?,?,?,?)", batch.Claim, b.ID, w.Key, batch.ID, batch.Tasks[0].Ticket.ID, uid(), "watch")
		check(e)
		v := workFact{Resource: mr, Version: "1", Summary: "确认分页行为", Proof: uid(), MR: mr, Head: head, Branch: branch, Target: "main", Action: "seen"}
		events = append(events, v)
	}
	check(tx.Commit())
	for i := range 2 {
		c := workCheck{Bot: b.ID, ID: uid(), Project: p, WorkView: WorkView{Topic: topic.ID, Scope: w, Revision: 1}}
		_, e = c.begin(s.db, time.Now().UnixMilli())
		check(e)
		if i == 1 {
			for j := range 5 {
				events[j].Version = "2"
				events[j].Action = "merged"
				events[j].Proof = uid()
			}
			events[0].Action = "review"
			events[0].Comment = "review-1"
		}
		n, e := c.finish(s.db, events)
		check(e)
		if n != i*5 {
			t.Fatalf("unexpected number of changes %d", n)
		}
	}
	var merged, queued int
	check(s.db.QueryRow("SELECT count(*) FROM bot_ownership WHERE state='merged'").Scan(&merged))
	check(s.db.QueryRow("SELECT count(*) FROM bot_actions WHERE state='queued'").Scan(&queued))
	if merged != 4 || queued != 1 {
		t.Fatalf("merged %d, queued %d", merged, queued)
	}
	t.Log("50 tracked MRs, 4 merge confirmations and one correction queued")
}
