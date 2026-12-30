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
