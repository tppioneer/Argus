package live

import (
	"argus.local/desktop/internal/agent"
	"testing"
)

func TestNativeHistoryLink(t *testing.T) {
	root := t.TempDir()
	s, e := open(root, nil)
	if e != nil {
		t.Fatal(e)
	}
	r := nativeRow{project: s.projects[0], info: agent.Installation{Agent: "opencode-acp", Path: "fixture"}, namespace: "store", profile: "profile", thread: "native01", coverage: "full", title: "讨论", items: []Item{{ID: "one", Role: "user", Text: "继续", State: "recorded"}}}
	id, e := s.bindNative(r, "", 0)
	if e != nil {
		t.Fatal(e)
	}
	if e = s.DetachNative(id); e != nil {
		t.Fatal(e)
	}
	Close(s)
	s, e = open(root, nil)
	if e != nil {
		t.Fatal(e)
	}
	defer Close(s)
	r.items = append(r.items, Item{ID: "two", Role: "assistant", Text: "完成", State: "complete"})
	got, e := s.bindNative(r, "", 0)
	if e != nil || got != id || len(s.sessions[id].Items) != 2 || s.sessions[id].Detached {
		t.Fatal(got, e)
	}
}
