package live

import (
	"argus.local/desktop/internal/agent"
	"context"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestInputProjectAndQueue(t *testing.T) {
	root := t.TempDir()
	if err := os.Mkdir(filepath.Join(root, "src"), 0700); err != nil {
		t.Fatal(err)
	}
	for _, name := range []string{"OrderList.tsx", "useFilters.ts"} {
		if err := os.WriteFile(filepath.Join(root, "src", name), []byte("local-only"), 0600); err != nil {
			t.Fatal(err)
		}
	}
	s := Service{projects: []Project{{ID: "p", Directory: root, key: identity(root)}}}
	for _, id := range []string{"codex", "opencode-acp", "dsh", "agy", "zcode"} {
		q := InputQuery{ProjectID: "p", Agent: id, Program: id, Trigger: "@", Query: "order"}
		refs := s.InputCandidates(q)
		q.Query = "filters"
		refs = append(refs, s.InputCandidates(q)...)
		if len(refs) != 2 {
			t.Fatal(refs)
		}
		c := Command{Action: "new", ProjectID: "p", Agent: id, Program: id, References: refs}
		if e := s.validateInput(nil, c, nil); e != nil {
			t.Fatal(e)
		}
		a := newSession()
		a.Directory = root
		a.Installation.Agent = id
		item := Item{ID: "test", Role: "user", Text: "review", State: "queued", References: refs}
		a.Queue = []Item{item}
		if !a.validRefs(a.Queue[0].References) {
			t.Fatal(id)
		}
		got := referenceText(item.Text, refs)
		if id == "codex" {
			got = a.input(item)["input"].([]object)[0]["text"].(string)
		}
		if !strings.Contains(got, "src/OrderList.tsx") || !strings.Contains(got, "src/useFilters.ts") || strings.Contains(got, "local-only") {
			t.Fatal(got)
		}
		if id == "codex" {
			a.State = "ready"
			a.Thread = "s"
			call := a.claim()
			if call.method != "turn/start" || len(a.Queue) != 0 || call.params["input"].([]object)[0]["text"] != got {
				t.Fatal(call)
			}
		}

	}
}
func TestInputNativeCommands(t *testing.T) {
	root := t.TempDir()
	dir := filepath.Join(root, ".dsh", "skills", "example")
	if err := os.MkdirAll(dir, 0700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(dir, "SKILL.md"), []byte("---\nname: example\ndescription: Example review\n---\nReview"), 0600); err != nil {
		t.Fatal(err)
	}
	x := inputScope{agent: "dsh", root: root, info: agent.Installation{Agent: "dsh"}}
	rows := x.nativeRows(context.Background())
	if len(rows) < 1 || referenceText("please", rows[:1]) != "/example please" {
		t.Fatal(rows)
	}
	sid, updates := readCommandUpdate(encode(object{"sessionId": "s", "update": object{"sessionUpdate": "available_commands_update", "availableCommands": []object{{"name": "test-ui", "description": "Test UI"}}}}))
	for _, name := range []string{"opencode-acp", "agy"} {
		x = inputScope{agent: name, root: root, session: sid, commands: updates, info: agent.Installation{Agent: name}}
		rows = x.nativeRows(context.Background())
		if len(rows) != 1 || referenceText("please", rows) != "/test-ui please" {
			t.Fatal(rows)
		}
	}
}

func TestInputCodexActions(t *testing.T) {
	for name, method := range map[string]string{"compact": "thread/compact/start", "review": "review/start"} {
		a := newSession()
		a.Thread = "thread"
		it := Item{ID: "user", Text: "/" + name, Role: "user", References: []ToolReference{{Kind: "command", Name: name, Agent: "codex"}}}
		call := a.start(it)
		if call.method != method || call.params["threadId"] != a.Thread {
			t.Fatal(call)
		}
		ack := object{}
		if name == "review" {
			ack["turn"] = object{"id": "turn"}
		}
		if _, ok, problem := a.receive(call, frame{Result: encode(ack)}); !ok || problem != "" {
			t.Fatal(problem)
		}
		a.notify("turn/started", event{Turn: turn{ID: "turn"}})
		a.notify("turn/completed", event{Turn: turn{ID: "turn", Status: "completed"}})
		if a.State != "ready" || a.unconfirmed() || len(dialogue(a.Items)) != 0 {
			t.Fatal(name, a.Items)
		}
	}
}
