package live

import "testing"

func TestEventPageAndResume(t *testing.T) {
	root := t.TempDir()
	s, err := open(root, nil)
	if err != nil {
		t.Fatal(err)
	}
	p := producer{"sample", "me", "mine"}
	page := []sourceEvent{{ID: "review-9", Revision: "1", Type: "review", Resource: "repo/17", Summary: "补充说明"}}
	first, err := p.accept(s.db, page, []string{"watch"}, "", "page-1")
	Close(s)
	if err != nil || first[0].Status != "accepted" {
		t.Fatal(err)
	}
	s, err = open(root, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer Close(s)
	cursor, err := p.cursor(s.db)
	if err != nil || cursor != "page-1" {
		t.Fatal(cursor, err)
	}
	again, err := p.accept(s.db, page, []string{"watch"}, "", cursor)
	if err != nil || again[0].Receipt != first[0].Receipt || again[0].Status != "duplicate" {
		t.Fatal(again, err)
	}
	var n int
	if err = s.db.QueryRow("SELECT count(*) FROM bot_routes WHERE state='received'").Scan(&n); err != nil || n != 1 {
		t.Fatal(n, err)
	}
}
