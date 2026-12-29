package live

import (
	"argus.local/desktop/internal/agent"
	"database/sql"
	"os"
	"path/filepath"
	"testing"
)

// The desktop catalog is visible before a prompt or App Server is needed.
func TestZDesktopProjectHistory(t *testing.T) {
	home := t.TempDir()
	for _, k := range []string{"HOME", "USERPROFILE", "ZCODE_DATA_BASE_DIR"} {
		t.Setenv(k, home)
	}
	exe := filepath.Join(home, "ZCode.exe")
	for _, path := range []string{exe, filepath.Join(home, "resources", "glm", "zcode.cjs"), filepath.Join(home, "resources", "glm", "provider", "zcode-builtin.json")} {
		if err := os.MkdirAll(filepath.Dir(path), 0700); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(path, []byte("{}"), 0600); err != nil {
			t.Fatal(err)
		}
	}
	profile, err := zDesktopProfile(exe)
	if err != nil {
		t.Fatal(err)
	}
	if err = os.MkdirAll(filepath.Dir(profile.dbPath()), 0700); err != nil {
		t.Fatal(err)
	}
	db, err := sql.Open("sqlite", profile.dbPath())
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	_, err = db.Exec(`
 CREATE TABLE session(id TEXT, directory TEXT, path TEXT, title TEXT, time_updated INTEGER, task_type TEXT, time_deleted INTEGER, time_archived INTEGER, parent_id TEXT, workspace_id TEXT, revert TEXT);
 CREATE TABLE session_input(session_id TEXT, status TEXT);
 CREATE TABLE session_runtime_presence(session_id TEXT, process_id INTEGER);
 CREATE TABLE message(id TEXT, session_id TEXT, sequence INTEGER, data TEXT, time_created INTEGER);
 CREATE TABLE part(message_id TEXT, session_id TEXT, sequence INTEGER, data TEXT, time_created INTEGER, id TEXT);
 CREATE TABLE session_entry(id TEXT,session_id TEXT,time_updated INTEGER,type TEXT,data TEXT);
 INSERT INTO message(id,session_id,sequence,data) VALUES ('u','s1',1,'{"role":"user"}'),('a','s1',2,'{"role":"assistant"}');
 INSERT INTO part(message_id,session_id,sequence,data) VALUES ('u','s1',1,'{"type":"text","text":"hello"}'),('a','s1',1,'{"type":"text","text":"welcome"}');
 INSERT INTO session_entry VALUES('sel','s1',123,'runtime/model_selection','{"modelSelection":{"providerId":"local","modelId":"small"}}');`)
	if err != nil {
		t.Fatal(err)
	}
	_, err = db.Exec("INSERT INTO session(id,directory,path,title,time_updated,task_type) VALUES('s1',?,?, 'Desktop',123,'interactive')", home, home)
	if err != nil {
		t.Fatal(err)
	}
	indexDir := filepath.Join(home, ".zcode", "v2")
	if err = os.MkdirAll(indexDir, 0700); err != nil {
		t.Fatal(err)
	}
	index, err := sql.Open("sqlite", filepath.Join(indexDir, "tasks-index.sqlite"))
	if err != nil {
		t.Fatal(err)
	}
	defer index.Close()
	if _, err = index.Exec("CREATE TABLE tasks(task_id TEXT,working_directory TEXT,archived INTEGER)"); err != nil {
		t.Fatal(err)
	}
	if _, err = index.Exec("INSERT INTO tasks VALUES('s1',?,0)", home); err != nil {
		t.Fatal(err)
	}
	info := agent.Installation{Agent: "zcode", Path: exe}
	catalog, err := zHistory(t.Context(), info, nil, "")
	if err != nil || len(catalog) != 1 || catalog[0].project.Directory != home {
		t.Fatal("project catalog", err)
	}
	rows, err := zHistory(t.Context(), info, []Project{{ID: "p1", Directory: home}}, catalog[0].thread)
	if err != nil || len(rows) != 1 {
		t.Fatal("session", err)
	}
	r := rows[0]
	if r.model != "local/small" || r.title != "Desktop" || r.thread != "s1" || r.namespace != catalog[0].namespace || len(r.items) != 2 || r.items[0].Text != "hello" || r.items[1].Text != "welcome" {
		t.Fatal("dialogue")
	}
	if err = profile.checkSession(t.Context(), r.thread, home, 0, r.items); err != nil {
		t.Fatal("released thread", err)
	}
	if _, err = db.Exec("INSERT INTO session_runtime_presence VALUES(?,?)", r.thread, os.Getpid()); err != nil {
		t.Fatal(err)
	}
	if err = profile.checkSession(t.Context(), r.thread, home, os.Getpid(), r.items); err != nil {
		t.Fatal("resumed thread", err)
	}
	for _, stamp := range []any{456, nil} {
		if _, err = db.Exec("UPDATE session SET time_archived=? WHERE id='s1'", stamp); err != nil {
			t.Fatal(err)
		}
		state, err := zHistory(t.Context(), info, nil, "")
		if err != nil || len(state) != 1 || !state[0].archiveKnown || state[0].archived != (stamp != nil) {
			t.Fatal("desktop archive status", err)
		}
	}

	for _, archived := range []bool{true, false} {
		if _, err = index.Exec("UPDATE tasks SET archived=? WHERE task_id='s1'", archived); err != nil {
			t.Fatal(err)
		}
		global, err := zHistory(t.Context(), info, nil, "")
		if err != nil || len(global) != 1 || !global[0].archiveKnown || global[0].archived != archived {
			t.Fatal("desktop task status", err)
		}
		scoped, err := zHistory(t.Context(), info, []Project{{ID: "p1", Directory: home}}, "")
		if err != nil || (len(scoped) == 0) != archived {
			t.Fatal("project candidates", err)
		}
	}
	// A normal desktop edit retains the already synchronized pair. The
	// active suffix follows the cut in the append-only message store.
	_, err = db.Exec(`
 INSERT INTO message(id,session_id,sequence,data) VALUES
 ('old','s1',3,'{"role":"user"}'),('answer','s1',4,'{"role":"assistant"}'),
 ('new','s1',5,'{"role":"user"}'),('current','s1',6,'{"role":"assistant"}');
 INSERT INTO part(message_id,session_id,sequence,data) VALUES
 ('old','s1',1,'{"type":"text","text":"first draft"}'),('answer','s1',1,'{"type":"text","text":"draft reply"}'),
 ('new','s1',1,'{"type":"text","text":"revision"}'),('current','s1',1,'{"type":"text","text":"updated reply"}');
 UPDATE session SET revert='{"kind":"conversation_rewind","scope":"conversation","keptMessageIDs":["u","a"],"targetMessageID":"old","branchCutAfterMessageID":"answer"}' WHERE id='s1';`)
	if err != nil {
		t.Fatal(err)
	}
	changed, err := zHistory(t.Context(), info, []Project{r.project}, r.thread)
	if err != nil || len(changed) != 1 {
		t.Fatal("refresh current branch", err)
	}
	active := changed[0].items
	if len(active) != 4 || !sameZIdentity(r.items[0], active[0]) || !sameZIdentity(r.items[1], active[1]) || active[2].Text != "revision" || active[3].Text != "updated reply" {
		t.Fatal("current conversation")
	}
	if err = profile.checkSession(t.Context(), r.thread, home, os.Getpid(), active); err != nil {
		t.Fatal("continue current branch", err)
	}
}
