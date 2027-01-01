// Command profilecheck checks an isolated installation rehearsal, never a user's profile.
// Run from the project root. Only empty v2 Mock and v9 live fixtures may be populated.
package main

import (
	"argus.local/desktop/internal/profiletest"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"reflect"
	"strings"

	_ "modernc.org/sqlite"
)

func check(err error) {
	if err != nil {
		log.Fatal(err)
	}
}

func read(file string) string {
	data, err := os.ReadFile(file)
	check(err)
	return string(data)
}

func populate(db *sql.DB, checkpoint string) error {
	tx, err := db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	var rows int
	if err = tx.QueryRow(`SELECT (SELECT COUNT(*) FROM mock_runtime)+(SELECT COUNT(*) FROM mock_projects)+(SELECT COUNT(*) FROM mock_receipts)`).Scan(&rows); err != nil {
		return err
	}
	if rows != 0 {
		return errors.New("expected an unused M01 profile")
	}
	if _, err = tx.Exec("CREATE TEMP TABLE incoming (doc TEXT NOT NULL)"); err != nil {
		return err
	}
	if _, err = tx.Exec("INSERT INTO incoming VALUES(?)", checkpoint); err != nil {
		return err
	}
	if _, err = tx.Exec(read("internal/storage/save.sql")); err != nil {
		return err
	}
	if _, err = tx.Exec(`UPDATE ui_settings SET theme='dark',last_project_id='orbit',last_session_id='session-1',last_model_id='GPT-5.4' WHERE id=1`); err != nil {
		return err
	}
	return tx.Commit()
}

func validLocation(phase, dir, file string) bool {
	if strings.HasPrefix(phase, "live-") {
		if dir != "Live" && dir != "Portable" && dir != "Recovered" {
			return false
		}
		if phase == "live-backup" {
			return strings.HasPrefix(file, "live-v9-") && strings.HasSuffix(file, ".db")
		}
		if phase == "live-seed" {
			return dir == "Live" && file == "codex.db"
		}
		return file == "argus.db"
	}
	if phase == "seed" {
		return dir == "Profile" && file == "argus.db"
	}
	if phase == "backup" {
		return dir == "Profile" && strings.HasPrefix(file, "mock-v2-") && strings.HasSuffix(file, ".db")
	}
	return (dir == "Profile" || dir == "Restored") && file == "mock.db"
}

func main() {
	log.SetFlags(0)
	if len(os.Args) != 3 {
		log.Fatal("usage: profilecheck seed|backup|upgrade|restore|live-seed|live-backup|live-current database")
	}
	phase := os.Args[1]
	expected := map[string]int{"seed": 2, "backup": 2, "upgrade": 4, "restore": 4, "live-seed": 9, "live-backup": 9, "live-current": 29}[phase]
	path, err := filepath.Abs(os.Args[2])
	check(err)
	// The verifier accepts only generated rehearsal profiles beneath the runner's temp area.
	root := os.Getenv("RUNNER_TEMP")
	rel, err := filepath.Rel(root, path)
	check(err)
	parts := strings.Split(filepath.ToSlash(rel), "/")
	if expected == 0 || !filepath.IsAbs(root) || len(parts) != 5 || !strings.HasPrefix(parts[0], "ArgusSetup-") ||
		parts[2] != ".argus" || parts[3] != "db" ||
		!validLocation(phase, parts[1], parts[4]) {
		log.Fatal("expected an isolated installer rehearsal")
	}
	_, err = os.Stat(path)
	check(err)
	db, err := sql.Open("sqlite", path+"?_pragma=foreign_keys(1)")
	check(err)
	db.SetMaxOpenConns(1)
	defer db.Close()
	var schema int
	check(db.QueryRow("PRAGMA user_version").Scan(&schema))
	if schema != expected {
		log.Fatalf("unexpected %s schema %d", phase, schema)
	}
	if strings.HasPrefix(phase, "live-") {
		if phase == "live-seed" {
			check(profiletest.Seed(db))
		}
		check(profiletest.Verify(db))
		var ok string
		check(db.QueryRow("PRAGMA quick_check").Scan(&ok))
		if ok != "ok" {
			log.Fatal("live profile integrity check failed")
		}
		if phase == "live-current" {
			// Validate table names without multiplying unrelated record counts.
			rows, err := db.Query(`SELECT 1 FROM project_display, native_bindings, bot_conversations, bot_wakes,
				project_subscriptions, session_index, removed_projects, bot_boards, bot_cleanup,
				bot_policies, bot_scopes, bot_checks, bot_seen, bot_ownership LIMIT 0`)
			check(err)
			check(rows.Close())
		}
		summary, err := json.Marshal(map[string]any{"phase": phase, "schema": schema, "linkedRecords": true, "integrity": true})
		check(err)
		fmt.Println(string(summary))
		return
	}
	var demo struct {
		Memory   map[string]any `json:"memory"`
		Snapshot map[string]any `json:"snapshot"`
	}
	check(json.Unmarshal([]byte(read("frontend/examples/walkthrough.json")), &demo))
	demo.Memory["snapshot"] = demo.Snapshot
	if phase == "seed" {
		raw, err := json.Marshal(demo.Memory)
		check(err)
		check(populate(db, string(raw)))
	}
	_, err = db.Exec("PRAGMA query_only=ON")
	check(err)
	var ok bool
	check(db.QueryRow(`SELECT theme='dark' AND last_project_id='orbit' AND last_session_id='session-1' AND last_model_id='GPT-5.4' FROM ui_settings WHERE id=1`).Scan(&ok))
	if !ok {
		log.Fatal("missing saved preferences")
	}
	var raw string
	check(db.QueryRow(read("internal/storage/load.sql")).Scan(&raw))
	var got map[string]any
	check(json.Unmarshal([]byte(raw), &got))
	if !reflect.DeepEqual(got, demo.Memory) {
		log.Fatal("saved checkpoint differs from the walkthrough")
	}
	var sessions, messages, reports, outcomes, receipts int
	check(db.QueryRow(`SELECT (SELECT COUNT(*) FROM mock_sessions),(SELECT COUNT(*) FROM mock_messages),(SELECT COUNT(*) FROM mock_reports),(SELECT COUNT(*) FROM mock_outcomes),(SELECT COUNT(*) FROM mock_receipts)`).Scan(&sessions, &messages, &reports, &outcomes, &receipts))
	result, err := json.Marshal(map[string]any{"phase": phase, "schema": schema, "checkpoint": true, "preferences": true, "sessions": sessions, "messages": messages, "reports": reports, "outcomes": outcomes, "receipts": receipts})
	check(err)
	fmt.Println(string(result))
}
