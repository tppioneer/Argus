package live

import (
	"slices"
	"testing"
)

func TestBoardMembership(t *testing.T) {
	root := t.TempDir()
	check := func(e error) {
		t.Helper()
		if e != nil {
			t.Fatal(e)
		}
	}
	s, e := open(root, nil)
	check(e)
	a := newSession()
	p := s.projects[0]
	a.Session = Session{ID: uid(), State: "offline", Title: "发布计划", ProjectID: p.ID, Directory: p.Directory}
	s.sessions[a.ID] = a
	s.order = append(s.order, a.ID)
	check(s.commit(a, nil))
	choices, e := s.BoardCandidates()
	check(e)
	keys := []string{choices[0].Key}
	b, e := s.SaveBoard(Board{Name: "产品研发", View: "auto", Members: keys})
	check(e)
	_, e = s.SaveBoard(Board{Name: "日常工作", View: "compact", Members: keys})
	check(e)
	b.Members = nil
	b, e = s.SaveBoard(b)
	check(e)
	check(s.DeleteBoard(b.ID, b.Revision))
	Close(s)
	s, e = open(root, nil)
	check(e)
	defer Close(s)
	boards, e := s.ListBoards()
	check(e)
	if len(boards) != 1 || boards[0].View != "compact" || !slices.Equal(boards[0].Members, keys) || s.sessions[a.ID].Title != "发布计划" {
		t.Fatal(boards)
	}
}
