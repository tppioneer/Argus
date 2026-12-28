package storage

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"reflect"
	"testing"
)

// Main flow only: run the TypeScript walkthrough through a real per-user SQLite file.
func TestSaveAndReopenWorkspace(t *testing.T) {
	home := t.TempDir()
	t.Setenv("USERPROFILE", home)
	t.Setenv("HOME", home)
	check := func(err error) {
		t.Helper()
		if err != nil {
			t.Fatal(err)
		}
	}
	source, err := os.ReadFile("../../frontend/examples/walkthrough.json")
	check(err)
	var demo struct {
		Memory   map[string]any `json:"memory"`
		Snapshot map[string]any `json:"snapshot"`
	}
	check(json.Unmarshal(source, &demo))
	demo.Snapshot["relay"] = map[string]any{
		"paused": false, "batches": []any{map[string]any{
			"id": "batch-1", "text": "查看进度", "reply": "还没有分发任务。", "items": []any{},
		}},
	}
	demo.Memory["snapshot"] = demo.Snapshot
	checkpoint, err := json.Marshal(demo.Memory)
	check(err)
	store, err := Open()
	check(err)
	pref := Preferences{ContinuousSummary: true, Theme: "dark", SidebarCollapsed: true, LastProjectID: "orbit", LastSessionID: "session-1", LastModelID: "GPT-5.4"}
	check(store.SavePreferences(pref))
	check(store.SaveWorkspace(string(checkpoint)))
	check(store.Close())
	for _, name := range []string{"db/argus.db", "log/argus.log"} {
		_, err = os.Stat(filepath.Join(home, ".argus", name))
		check(err)
	}
	reopened, err := Open()
	check(err)
	defer reopened.Close()
	loaded, err := reopened.LoadPreferences()
	check(err)
	if loaded != pref {
		t.Fatal("UI settings did not round-trip")
	}
	text, err := reopened.LoadWorkspace()
	check(err)
	var restored map[string]any
	check(json.Unmarshal([]byte(text), &restored))
	if !reflect.DeepEqual(restored, demo.Memory) {
		t.Fatal("stored workspace does not match the client walkthrough")
	}
}

// Normal upgrade of an existing desktop profile, followed by restoring its backup.
func TestUpgradeAndRestoreProfile(t *testing.T) {
	t.Run("from-v1", func(t *testing.T) { upgradeProfile(t, 1) })
	t.Run("from-v2", func(t *testing.T) { upgradeProfile(t, 2) })
}

func upgradeProfile(t *testing.T, from int) {
	check := func(err error) {
		t.Helper()
		if err != nil {
			t.Fatal(err)
		}
	}
	root := t.TempDir()
	dir := filepath.Join(root, "db")
	check(os.Mkdir(dir, 0700))
	legacy, err := sql.Open("sqlite", filepath.Join(dir, "argus.db"))
	check(err)
	_, err = legacy.Exec(migration)
	check(err)
	if from == 2 {
		_, err = legacy.Exec(extendSnapshot)
		check(err)
	}
	_, err = legacy.Exec(`
	UPDATE ui_settings SET theme='dark',last_project_id='orbit',last_session_id='s1';
	INSERT INTO mock_runtime(id,seq,serial,codex,clocks) VALUES(1,4,2,'{"status":"connected"}','{}');
	INSERT INTO mock_projects VALUES('orbit',0,'{"id":"orbit","name":"Orbit"}');
	INSERT INTO mock_sessions VALUES('s1','orbit','t1',0,'{"id":"s1","projectId":"orbit","threadId":"t1"}');
	INSERT INTO mock_messages VALUES('m1','s1',0,'{"id":"m1","text":"分析登录"}');`)
	check(err)
	check(legacy.Close())
	verify := func(root string) {
		t.Helper()
		s, err := openAt(root)
		check(err)
		defer s.Close()
		p, err := s.LoadPreferences()
		check(err)
		body, err := s.LoadWorkspace()
		check(err)
		var schema int
		check(s.db.QueryRow("PRAGMA user_version").Scan(&schema))
		var msg string
		check(s.db.QueryRow("SELECT json_extract(?, '$.snapshot.sessions[0].messages[0].text')", body).Scan(&msg))
		if schema != 4 || p.ContinuousSummary || p.Theme != "dark" || p.LastProjectID != "orbit" || p.LastSessionID != "s1" || msg != "分析登录" {
			t.Fatal("upgraded profile differs from the saved session")
		}
	}
	verify(root)
	files, err := filepath.Glob(filepath.Join(dir, fmt.Sprintf("argus-v%d-*.db", from)))
	check(err)
	if len(files) != 1 {
		t.Fatal("expected a migration snapshot")
	}
	data, err := os.ReadFile(files[0])
	check(err)
	restored := t.TempDir()
	check(os.Mkdir(filepath.Join(restored, "db"), 0700))
	check(os.WriteFile(filepath.Join(restored, "db", "argus.db"), data, 0600))
	verify(restored)
}

func TestSettingsCenterSaveAndReopen(t *testing.T) {
	home := t.TempDir()
	store, err := openAt(home)
	if err != nil {
		t.Fatal(err)
	}
	prefs := Preferences{Theme: "dark", ContinuousSummary: true}
	const checkpoint = `{"serial":1,"commands":[],"clocks":{},"snapshot":{"version":1,"mode":"mock","seq":1,"codex":{"status":"connected","models":["GPT-5.4"]},"projects":[],"sessions":[],"desktop":{"displayName":"林晓"},"openWith":{"web":"Google Chrome","md":"Visual Studio Code"}}}`
	if err = store.Bindings().SaveSettings(prefs, checkpoint); err != nil {
		t.Fatal(err)
	}
	if err = store.Close(); err != nil {
		t.Fatal(err)
	}
	reopened, err := openAt(home)
	if err != nil {
		t.Fatal(err)
	}
	defer reopened.Close()
	got, err := reopened.LoadPreferences()
	if err != nil || got != prefs {
		t.Fatalf("preferences: %+v, %v", got, err)
	}
	data, err := reopened.LoadWorkspace()
	if err != nil {
		t.Fatal(err)
	}
	var saved struct {
		Snapshot struct {
			Desktop  struct{ DisplayName string }
			OpenWith struct{ Web string }
		}
	}
	if err = json.Unmarshal([]byte(data), &saved); err != nil {
		t.Fatal(err)
	}
	if saved.Snapshot.Desktop.DisplayName != "林晓" || saved.Snapshot.OpenWith.Web != "Google Chrome" {
		t.Fatal("saved desktop settings do not match")
	}
}

func TestDisplayAndWindowReopen(t *testing.T) {
	home := t.TempDir()
	check := func(err error) {
		t.Helper()
		if err != nil {
			t.Fatal(err)
		}
	}
	s, err := openAt(home)
	check(err)
	d, err := s.Bindings().LoadDisplay()
	check(err)
	if d.Style != "balanced" || d.Zoom != 100 || d.Rail != 0 || d.Open != "last" {
		t.Fatalf("display defaults: %+v", d)
	}
	d.Style, d.Zoom, d.Rail, d.Open = "large", 110, 326, "fixed"
	p := WindowPosition{Screen: "1", X: 112, Y: 58, Width: 1340, Height: 836, Maximised: true}
	check(s.SaveWindowPosition(p))
	check(s.Bindings().SaveDisplay(d))
	check(s.Close())
	s, err = openAt(home)
	check(err)
	defer s.Close()
	got, err := s.Bindings().LoadDisplay()
	check(err)
	pos, err := s.WindowPosition()
	check(err)
	if got != d || pos != p {
		t.Fatalf("reopened: %+v %+v", got, pos)
	}
}
