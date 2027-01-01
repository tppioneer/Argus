package live

import (
	"context"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"argus.local/desktop/internal/agent"
)

func TestBotProfileModelRoute(t *testing.T) {
	root := t.TempDir()
	t.Setenv("DSH_HOME", root)
	t.Setenv("EXAMPLE_MODEL_KEY", "example-credential")
	path := filepath.Join(root, "cordis.patch.yml")
	if err := os.WriteFile(path, []byte(`
- id: llm-pi-ai
  config:
    providers:
      example:
        api: openai-responses
        baseURL: https://example.com/v1
        apiKeyEnv: EXAMPLE_MODEL_KEY
        models: [{id: example-model}]
- id: acp
  config: {provider: example, model: example-model}
`), 0600); err != nil {
		t.Fatal(err)
	}
	rows, err := dshProfiles()
	if err != nil {
		t.Fatal(err)
	}
	patch := string(encode(rows))
	if len(rows) != 2 || !strings.Contains(patch, "EXAMPLE_MODEL_KEY") || !strings.Contains(patch, "example-model") || strings.Contains(patch, "example-credential") {
		t.Fatal("expected model and credential reference only")
	}
}

type botProbe struct {
	id, path string
	calls    int
}

func (p *botProbe) ID() string { return p.id }
func (p *botProbe) Discover() []agent.Installation {
	return []agent.Installation{{Agent: p.id, Path: p.path}}
}
func (p *botProbe) Inspect(_ context.Context, i agent.Installation) agent.Installation {
	p.calls++
	i.Version = "1.0"
	i.Models = []string{"one"}
	i.Features.Text = true
	i.Features.ReadOnly = true
	return i
}

func TestBotSelectedTransport(t *testing.T) {
	s, e := open(t.TempDir(), []string{})
	if e != nil {
		t.Fatal(e)
	}
	defer Close(s)
	file, e := os.Executable()
	if e != nil {
		t.Fatal(e)
	}
	run := &botProbe{id: "opencode", path: file}
	acp := &botProbe{id: "opencode-acp", path: file}
	s.catalog = agent.New(run, acp)
	for range 2 {
		items, e := s.workerPrograms(func(id string) bool { return id == acp.id })
		if e != nil || len(items) != 1 || items[0].Agent != acp.id {
			t.Fatal(items, e)
		}
	}
	if acp.calls != 1 || run.calls != 0 {
		t.Fatal(acp.calls, run.calls)
	}
}

func TestBotModelAllocation(t *testing.T) {
	s, err := open(t.TempDir(), nil)
	if err != nil {
		t.Fatal(err)
	}
	defer Close(s)
	bot := ProjectBot{ID: uid(), Revision: 1, HostAgent: "codex", ProjectID: useDefaultProject(t, s).ID, Name: "材料分析", Limit: 3, HostModel: "host", WorkerPools: map[string][]string{"codex": {"one", "two", "three"}}}
	if _, err = s.db.Exec("INSERT INTO project_bots VALUES(?,?,?,?)", bot.ID, bot.ProjectID, 1, string(encode(bot))); err != nil {
		t.Fatal(err)
	}
	info := agent.Installation{Agent: "codex", Models: []string{"host", "one", "two", "three"}}
	if err = bot.validateModels(); err != nil {
		t.Fatal(err)
	}
	if err = s.SavePreferences(AgentPreferences{ModelMode: "fixed", Products: map[string]ProductModels{"codex": {Default: "two"}}}); err != nil {
		t.Fatal(err)
	}
	allocate := func(launch int, want string) *session {
		t.Helper()
		a := newSession()
		a.Installation = info
		a.ID = uid()
		a.ExecutionID = uid()
		if e := s.allocateNew(a, "", info, &Batch{BotID: bot.ID, launch: launch}); e != nil || a.Model != want {
			t.Fatal(launch, a.Model, e)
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
		return a
	}
	allocate(0, "host")
	first := allocate(1, "one")
	first.State = "running"
	s.sessions[first.ID] = first
	allocate(2, "two")
	allocate(3, "three")
	allocate(4, "two")
	allocate(0, "host")
	delete(s.sessions, first.ID)
	// Ten tickets, at most three active worker allocations per wave.
	for i := 0; i < 10; i++ {
		a := allocate(i+1, []string{"three", "one", "two"}[i%3])
		a.State = "running"
		s.sessions[a.ID] = a
		if len(s.sessions) == bot.Limit || i == 9 {
			clear(s.sessions)
		}
	}
	allocate(0, "host")
	p, e := s.pool()
	if e != nil || p.Cursor != 0 {
		t.Fatal(p.Cursor, e)
	}
}

func TestMaterialWorkerHint(t *testing.T) {
	b := Batch{launch: 1, Sources: []string{"派发 25761001 做材料只读分析"}, Tasks: []Task{{Title: "25761001 订单筛选丢失", Mode: "read", MaterialOnly: true, Sources: []int{1}, Checks: []string{"核对筛选条件"}}}}
	c, text := b.workerInput(newSession(), b.dispatchCard().prompt("订单", ""))
	if !strings.Contains(text, b.Tasks[0].Title) || !strings.Contains(text, analysisFormat) || c.Originals[0] != b.Sources[0] {
		t.Fatal("expected original source, title clue and receipt contract")
	}
}
