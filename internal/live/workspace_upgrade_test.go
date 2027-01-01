package live

import (
	"os"
	"path/filepath"
	"strings"
	"testing"

	"argus.local/desktop/internal/storage"
)

func TestWorkspaceNamesAndReviewedHandoff(t *testing.T) {
	home := t.TempDir()
	t.Setenv("HOME", home)
	t.Setenv("USERPROFILE", home)
	root := filepath.Join(home, ".argus")
	dir := filepath.Join(root, "db")
	check := func(err error) {
		t.Helper()
		if err != nil {
			t.Fatal(err)
		}
	}
	mock, err := storage.Open()
	check(err)
	win := storage.WindowPosition{Screen: "main", Width: 1200, Height: 900}
	check(mock.SaveWindowPosition(win))
	check(mock.Close())
	live, err := open(root, nil)
	check(err)
	work := useDefaultProject(t, live)
	a := newSession()
	a.Session = Session{ID: uid(), ProjectID: work.ID, Directory: work.Directory, Title: "布局", State: "offline", Thread: "layout"}
	a.Installation.Agent = "codex"
	for _, text := range []string{"调整按钮", "改为 32px", "保持对齐", "核对窄窗口", "继续"} {
		a.put(Item{ID: uid(), Role: "user", State: "recorded", Text: text})
		a.put(Item{ID: uid(), Role: "assistant", State: "complete", Text: "已记录"})
	}
	live.sessions[a.ID] = a
	live.order = append(live.order, a.ID)
	check(live.commit(a, nil))
	Close(live)
	// Recreate the two filenames shipped with .245, then launch twice.
	check(os.Rename(filepath.Join(dir, "argus.db"), filepath.Join(dir, "codex.db")))
	check(os.Rename(filepath.Join(dir, "mock.db"), filepath.Join(dir, "argus.db")))
	for range 2 {
		prefs, err := storage.Open()
		check(err)
		got, err := prefs.WindowPosition()
		check(err)
		if got != win {
			t.Fatal("window settings not retained")
		}
		s, err := open(root, nil)
		check(err)
		h, err := s.HandoffFor(a.ID, "opencode", "opencode.exe")
		check(err)
		if !strings.Contains(h.Requirements, "改为 32px") || !strings.Contains(h.Recent, "核对窄窗口") {
			t.Fatal("missing task decisions")
		}
		c := Command{ID: uid(), Origin: a.ID, ProjectID: work.ID, Directory: work.Directory, Agent: h.Target, Program: "opencode.exe", Action: "new", Text: h.Intro + "\n任务 · 实施 32px 布局\n" + h.Review}
		c.TransferScope, err = s.ReviewHandoff(a.ID, c.Agent, c.Program, h.Scope, c.Text)
		check(err)
		source, err := s.transferFrom(c)
		check(err)
		next := newSession()
		next.inherit(source, c)
		if next.Origin != a.ID || next.HandoffReview != c.ID {
			t.Fatal("handoff review was not linked")
		}
		Close(s)
		check(prefs.Close())
	}
	for _, prefix := range []string{"before-rename-mock-v4-", "before-rename-live-v29-"} {
		paths, err := filepath.Glob(filepath.Join(dir, prefix+"*.db"))
		check(err)
		if len(paths) != 1 {
			t.Fatal("expected one backup per old file", paths)
		}
	}
}
