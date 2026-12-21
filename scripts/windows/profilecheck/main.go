// Command profilecheck checks an isolated installation rehearsal, never a user's profile.
// Run from the project root. Only the empty v2 fixture may be populated.
package main

import (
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

func main() {
	log.SetFlags(0)
	if len(os.Args) != 3 {
		log.Fatal("usage: profilecheck seed|backup|upgrade|restore database")
	}
	phase := os.Args[1]
	expected := map[string]int{"seed": 2, "backup": 2, "upgrade": 3, "restore": 3}[phase]
	path, err := filepath.Abs(os.Args[2])
	check(err)
	// The verifier accepts only generated rehearsal profiles beneath the runner's temp area.
	root := os.Getenv("RUNNER_TEMP")
	rel, err := filepath.Rel(root, path)
	check(err)
	parts := strings.Split(filepath.ToSlash(rel), "/")
	if expected == 0 || !filepath.IsAbs(root) || len(parts) != 5 || !strings.HasPrefix(parts[0], "ArgusSetup-") ||
		(parts[1] != "Profile" && parts[1] != "Restored") || parts[2] != ".argus" || parts[3] != "db" ||
		(phase == "seed" && (parts[1] != "Profile" || parts[4] != "argus.db")) {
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
