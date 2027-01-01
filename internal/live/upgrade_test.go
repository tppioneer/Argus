package live

import (
	"argus.local/desktop/internal/profiletest"
	"database/sql"
	"os"
	"path/filepath"
	"testing"
)

func TestLiveProfileUpgradeAndRestore(t *testing.T) {
	check := func(err error) {
		t.Helper()
		if err != nil {
			t.Fatal(err)
		}
	}
	root := t.TempDir()
	dir := filepath.Join(root, "db")
	check(os.Mkdir(dir, 0700))
	legacy, err := sql.Open("sqlite", filepath.Join(dir, "codex.db"))
	check(err)
	_, err = legacy.Exec(schema + workbenchSchema + decisionSchema + turnsSchema + receiptSchema + botSchema + batchSchema + allocationSchema + agentPrefsSchema + `PRAGMA user_version=9;PRAGMA journal_mode=WAL;`)
	check(err)
	work := filepath.Join(root, "conversation")
	check(os.MkdirAll(work, 0700))
	_, err = legacy.Exec("INSERT INTO live_projects VALUES('p1',?,?)", work, identity(work))
	check(err)
	check(profiletest.Seed(legacy))
	check(legacy.Close())

	verify := func(base string) {
		t.Helper()
		s, err := open(base, nil)
		check(err)
		defer Close(s)
		check(profiletest.Verify(s.db))
		if a := s.sessions["s1"]; a == nil || a.BotOwner != "bot1" || a.GroupState != "local" || a.Thread != "thread-1" {
			t.Fatal("missing migrated Bot member")
		}
		batch, e := batchFrom(s.db, "b1")
		var round string
		check(s.db.QueryRow("SELECT session FROM bot_assignments WHERE execution='e1'").Scan(&round))
		if round != "s1" {
			t.Fatal("missing assignment")
		}
		check(e)
		if len(batch.Tasks) != 1 || batch.Tasks[0].Ticket == nil || batch.Tasks[0].Ticket.Evidence != "r1" || batch.Tasks[0].Ticket.State != "completed" {
			t.Fatal("missing migrated ticket")
		}
		for _, query := range []string{"#1055", "original view", "Search OK", "review/108"} {
			hits, e := s.SearchCatalog(query)
			check(e)
			if len(hits) != 1 || hits[0].ID != "s1" {
				t.Fatal("missing session", query)
			}
		}
		history, e := s.ExecutionHistory("s1")
		check(e)
		if len(history) != 1 || history[0].Result == nil || history[0].Result.ResultID != "r1" {
			t.Fatal("missing result")
		}
	}
	verify(root)
	verify(root)
	copies, err := filepath.Glob(filepath.Join(dir, "codex-v9-*.db"))
	check(err)
	if len(copies) != 1 {
		t.Fatal("expected one migration snapshot")
	}
	restored := t.TempDir()
	check(os.Mkdir(filepath.Join(restored, "db"), 0700))
	data, err := os.ReadFile(copies[0])
	check(err)
	check(os.WriteFile(filepath.Join(restored, "db", "codex.db"), data, 0600))
	verify(restored)
}

func TestBotV12Upgrade(t *testing.T) {
	root := t.TempDir()
	dir := filepath.Join(root, "db")
	if e := os.Mkdir(dir, 0700); e != nil {
		t.Fatal(e)
	}
	db, e := sql.Open("sqlite", filepath.Join(dir, "codex.db"))
	if e != nil {
		t.Fatal(e)
	}
	_, e = db.Exec(schema + workbenchSchema + decisionSchema + turnsSchema + receiptSchema + botSchema + batchSchema + allocationSchema + agentPrefsSchema + catalogSchema + bindingSchema + conversationSchema + `
 PRAGMA user_version=12;
 INSERT INTO live_projects VALUES('p','repo','identity');
 INSERT INTO project_bots VALUES('bot','p',1,'{"ID":"bot","ProjectID":"p"}');
 INSERT INTO bot_conversations(id,bot,title,draft) VALUES('topic','bot','导出','复现步骤');
 INSERT INTO bot_messages(id,conversation,kind,body) VALUES('previous','topic','discussion','先排查导出');`)
	if e != nil {
		t.Fatal(e)
	}
	if e = db.Close(); e != nil {
		t.Fatal(e)
	}
	for range 2 {
		s, e := open(root, nil)
		if e != nil {
			t.Fatal(e)
		}
		topics, e := s.BotConversations("bot")
		var v, wakes int
		if e == nil {
			e = s.db.QueryRow("PRAGMA user_version").Scan(&v)
		}
		if e == nil {
			e = s.db.QueryRow("SELECT count(*) FROM bot_wakes").Scan(&wakes)
		}
		Close(s)
		if e != nil || v != 28 || wakes != 0 || len(topics) != 1 || topics[0].Draft != "复现步骤" || len(topics[0].Messages) != 1 || topics[0].Messages[0].Body != "先排查导出" {
			t.Fatal("Bot upgrade", v, wakes, e)
		}
	}
	copies, e := filepath.Glob(filepath.Join(dir, "codex-v12-*.db"))
	if e != nil || len(copies) != 1 {
		t.Fatal("Bot upgrade snapshot", e)
	}
}
