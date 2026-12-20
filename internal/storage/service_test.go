package storage

import (
	"encoding/json"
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
	pref := Preferences{Theme: "dark", SidebarCollapsed: true, LastProjectID: "orbit", LastSessionID: "session-1", LastModelID: "GPT-5.4"}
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
