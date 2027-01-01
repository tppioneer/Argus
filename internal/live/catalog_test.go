package live

import (
	"database/sql"
	"os"
	"path/filepath"
	"testing"
)

func TestLiveCatalog(t *testing.T) {
	root := t.TempDir()
	// Upgrade the pre-catalog profile and preserve its existing preferences.
	dir := filepath.Join(root, "db")
	if err := os.MkdirAll(dir, 0700); err != nil {
		t.Fatal(err)
	}
	db, e := sql.Open("sqlite", filepath.Join(dir, "codex.db"))
	if e != nil {
		t.Fatal(e)
	}
	_, e = db.Exec(schema + workbenchSchema + decisionSchema + turnsSchema + receiptSchema + botSchema + batchSchema + allocationSchema + agentPrefsSchema + `UPDATE agent_preferences SET data='{"DisplayName":"Argus Team"}'; PRAGMA user_version=9;`)
	if e != nil {
		t.Fatal(e)
	}
	if e = db.Close(); e != nil {
		t.Fatal(e)
	}
	s, e := open(root, nil)
	if e != nil {
		t.Fatal(e)
	}
	defer func() {
		if s != nil {
			Close(s)
		}
	}()
	pref, e := s.Preferences()
	backups, _ := filepath.Glob(filepath.Join(dir, "codex-v9-*.db"))
	if e != nil || pref.DisplayName != "Argus Team" || len(backups) != 1 {
		t.Fatal(pref, e, backups)
	}
	work := useDefaultProject(t, s)
	filed, e := s.register(t.TempDir())
	if e != nil {
		t.Fatal(e)
	}
	if e = s.SetProjectDisplay(filed.ID, "运营", "pixel", true); e != nil {
		t.Fatal(e)
	}
	if e = s.SetProjectDisplay(filed.ID, "运营", "pixel", false); e != nil {
		t.Fatal(e)
	}
	a := newSession()
	a.Session = Session{ID: uid(), Directory: work.Directory, ProjectID: work.ID, Thread: "original", State: "offline", Title: "排查", Ship: &GitReceipt{Stage: "done", Commit: "abcde88", MR: "review/108"}}
	a.put(Item{ID: uid(), Role: "user", Text: "保留列表筛选", State: "complete", Assignment: &DispatchCard{Sources: []string{"#1055 搜索条件"}, Decision: "复用原参数"}})
	a.Changes = []Change{{Path: "search.js", Output: "通过五项测试"}}
	s.sessions[a.ID] = a
	s.order = append(s.order, a.ID)
	if e = s.commit(a, nil); e != nil {
		t.Fatal(e)
	}
	for _, op := range [][2]string{{"rename", "检索体验"}, {"history", ""}, {"list", ""}, {"pin", ""}, {"move", filed.ID}} {
		if e = s.OrganizeSession(a.ID, op[0], op[1]); e != nil {
			t.Fatal(e)
		}
	}
	rows, e := s.ArchivePreview()
	if e != nil {
		t.Fatal(e)
	}
	if _, e = s.Archive([]ArchiveRequest{{ID: a.ID, Token: rows[0].Token, LocalOnly: true}}); e != nil || !a.Archived {
		t.Fatal(e)
	}
	if e = s.RestoreArchive(a.ID); e != nil {
		t.Fatal(e)
	}
	Close(s)
	s, e = open(root, nil)
	if e != nil {
		t.Fatal(e)
	}
	a = s.sessions[a.ID]
	if a.History || !a.Pinned || a.Archived || a.ListProjectID != filed.ID || a.Directory != work.Directory || a.ProjectID != work.ID || a.Thread != "original" {
		t.Fatal("session location")
	}
	position := a.ListOrder
	if err := s.OrganizeSession(a.ID, "unpin", ""); err != nil || a.Pinned || position == 0 || a.ListOrder != position || a.ListProjectID != filed.ID {
		t.Fatal("unpin order", err)
	}
	seq := s.seq
	for _, q := range []string{"检索体验", "运营", "保留列表筛选", "#1055", "复用原参数", "五项测试", "review/108", work.Directory} {
		hits, e := s.SearchCatalog(q)
		if e != nil || len(hits) != 1 || hits[0].ID != a.ID {
			t.Fatal(q, hits, e)
		}
	}
	if s.seq != seq || len(a.Items) != 1 {
		t.Fatal("search changed session")
	}
}

func TestCreateNamedProject(t *testing.T) {
	root, dir := t.TempDir(), t.TempDir()
	s, err := open(root, nil)
	if err != nil {
		t.Fatal(err)
	}
	s.pick = func() (string, error) { return dir, nil }
	n := len(s.projects)
	choice, err := s.PickProjectDirectory()
	if err != nil || len(s.projects) != n || !samePath(dir, choice.Directory) {
		t.Fatal(choice, err)
	}
	id, err := s.CreateProject(choice.Token, "Slate Desktop", "slate")
	Close(s)
	if err != nil {
		t.Fatal(err)
	}
	s, err = open(root, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer Close(s)
	for _, p := range s.projects {
		if p.ID == id && p.Name == "Slate Desktop" && p.Icon == "slate" && samePath(dir, p.Directory) && p.Available {
			return
		}
	}
	t.Fatal("missing saved project")
}

func TestEditLocalProject(t *testing.T) {
	root := t.TempDir()
	s, e := open(root, nil)
	if e != nil {
		t.Fatal(e)
	}
	dir := t.TempDir()
	s.pick = func() (string, error) { return dir, nil }
	choice, e := s.PickProjectDirectory()
	if e != nil {
		t.Fatal(e)
	}
	id, e := s.CreateProject(choice.Token, "Slate", "slate")
	if e != nil {
		t.Fatal(e)
	}
	dir = t.TempDir()
	choice, e = s.PickProjectDirectory()
	if e != nil {
		t.Fatal(e)
	}
	saved, e := s.EditProject(id, choice.Token, "Slate Desktop", "orbit")
	if e != nil {
		t.Fatal(e)
	}
	Close(s)
	s, e = open(root, nil)
	if e != nil {
		t.Fatal(e)
	}
	defer Close(s)
	// Windows can expand a short TEMP path. Use the same selected path
	// as the client and independently verify that it names the chosen folder.
	if !samePath(dir, choice.Directory) {
		t.Fatal("selected directory identity")
	}
	if _, e = s.bind(saved, choice.Directory); e != nil {
		t.Fatal(e)
	}
	for _, p := range s.projects {
		if p.ID == saved && p.Name == "Slate Desktop" && p.Icon == "orbit" {
			return
		}
	}
	t.Fatal("edited project")
}

func checkTitleSync(t *testing.T, s *Service, id string, indexed bool, title string) {
	t.Helper()
	p := s.PreviewRename(id, indexed)
	if p.Token == "" {
		t.Fatal("rename preview", p.Agent, p.Reason)
	}
	result, e := s.RenameSession(id, indexed, title, p.Token)
	if e != nil || !result.Confirmed {
		t.Fatal("rename", p.Agent, result.Message, e)
	}
	t.Log("native title confirmed", p.Agent, indexed)
}

func TestWorkspaceConversationSwitch(t *testing.T) {
	s, err := open(t.TempDir(), nil)
	if err != nil {
		t.Fatal(err)
	}
	defer Close(s)
	work := useDefaultProject(t, s)
	a := newSession()
	a.Session = Session{ID: uid(), ProjectID: work.ID, Directory: work.Directory, State: "offline", Title: "分页"}
	a.put(Item{ID: uid(), Role: "user", Text: "检索原会话记录", State: "complete"})
	execution := uid()
	a.put(Item{ID: uid(), Role: "assistant", Text: "已核对分页", State: "complete", ExecutionID: execution})
	s.sessions[a.ID] = a
	s.order = append(s.order, a.ID)
	if err = s.commit(a, nil); err != nil {
		t.Fatal(err)
	}
	overview, err := s.WorkspaceChanges(-1, "")
	if err != nil || len(overview.Sessions) != 1 {
		t.Fatal(err, overview)
	}
	row := overview.Sessions[0]
	if !row.SummaryOnly || row.MessageCount != 2 || len(row.Messages) != 0 {
		t.Fatal("background transcript was retained")
	}
	reply, err := s.WorkspaceReply(a.ID, execution)
	if err != nil || reply != "已核对分页" {
		t.Fatal(err, reply)
	}
	ids, err := s.SearchWorkspaceMessages(work.ID, "原会话")
	if err != nil || len(ids) != 1 || ids[0] != a.ID {
		t.Fatal(err, ids)
	}
	opened, err := s.WorkspaceChanges(-1, a.ID)
	if err != nil || opened.Sessions[0].Messages[0].Text != "检索原会话记录" {
		t.Fatal(err, opened)
	}
}
