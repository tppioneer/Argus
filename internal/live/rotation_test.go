package live

import (
	"argus.local/desktop/internal/agent"
	"testing"
)

func TestProductRotation(t *testing.T) {
	root := t.TempDir()
	s, err := open(root, []string{})
	if err != nil {
		t.Fatal(err)
	}
	defer Close(s)
	pref := AgentPreferences{Products: map[string]ProductModels{
		"codex":    {Pool: []string{"one", "two"}},
		"opencode": {Pool: []string{"one", "two"}},
	}}
	if err = s.SavePreferences(pref); err != nil {
		t.Fatal(err)
	}
	assign := func(id, request, want string, batch bool) {
		t.Helper()
		i := agent.Installation{Agent: id, Models: []string{"one", "two"}}
		a := newSession()
		a.ID = uid()
		a.ExecutionID = uid()
		a.Installation = i
		if e := s.allocate(a, request, i, batch); e != nil || a.Model != want {
			t.Fatal(id, a.Model, e)
		}
		tx, e := s.db.Begin()
		if e != nil {
			t.Fatal(e)
		}
		if e = a.recordAllocation(tx); e != nil {
			tx.Rollback()
			t.Fatal(e)
		}
		if e = tx.Commit(); e != nil {
			t.Fatal(e)
		}
	}
	assign("opencode", "auto", "one", false)
	if err = s.SavePreferences(pref); err != nil {
		t.Fatal(err)
	}
	assign("opencode-acp", "", "two", true)
	assign("codex", "auto", "one", false)
	assign("codex", "one", "one", false)
	assign("codex", "", "two", true)
	active := newSession()
	active.State = "running"
	active.ExecutionID = uid()
	active.Installation.Agent = "opencode"
	active.Model = "one"
	s.sessions["active"] = active
	assign("opencode-acp", "auto", "two", true)
	assign("codex", "auto", "one", false)
	pref.ModelMode = "fixed"
	pref.Products["opencode"] = ProductModels{Default: "one", Pool: []string{"one", "two"}}
	if err = s.SavePreferences(pref); err != nil {
		t.Fatal(err)
	}
	assign("opencode-acp", "", "one", true)
}
