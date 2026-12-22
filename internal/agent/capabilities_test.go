package agent

import (
	"context"
	"os"
	"path/filepath"
	"testing"
)

type versions struct{ programs []Installation }

func (versions) ID() string                 { return "local" }
func (v versions) Discover() []Installation { return v.programs }
func (v versions) Inspect(_ context.Context, i Installation) Installation {
	i.Version = filepath.Base(i.Path)
	// Two installed editions: transcript viewer and conversational CLI.
	i.Features.ReadOnly = true
	i.Features.Text = i.Version == "2.0"
	return i
}

func TestSelectConversationProgram(t *testing.T) {
	dir := t.TempDir()
	v := versions{}
	for _, version := range []string{"1.0", "2.0"} {
		path := filepath.Join(dir, version)
		if err := os.WriteFile(path, []byte(version), 0600); err != nil {
			t.Fatal(err)
		}
		v.programs = append(v.programs, Installation{Agent: v.ID(), Path: path, Source: "PATH"})
	}
	catalog := New(v)
	list := catalog.Scan(v.ID(), "", true)
	if len(list) != 2 || list[0].Version != "2.0" || list[1].Version != "1.0" {
		t.Fatal(list)
	}
	selected := catalog.Preferred(func(id string) bool { return id == v.ID() })
	if len(selected) != 1 || selected[0].Path != list[0].Path {
		t.Fatal(selected)
	}
	pinned := catalog.Scan(v.ID(), list[0].Path, false)
	if len(pinned) != 1 || pinned[0].Path != list[0].Path {
		t.Fatal(pinned)
	}
}
