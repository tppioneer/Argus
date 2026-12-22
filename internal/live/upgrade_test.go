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
