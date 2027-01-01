package live

import (
	"os"
	"path/filepath"
	"testing"
)

func libraryProject(t *testing.T) (*Service, Project) {
	t.Helper()
	s, err := open(t.TempDir(), nil)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { Close(s) })
	useDefaultProject(t, s)
	p := s.projects[0]
	s.helpers[p.ID] = &projectHelper{config: AssistantConfig{Enabled: true, ReadRepository: true, Mode: "assist", Revision: 1}}
	return s, p
}

func TestAssistantLocalReferences(t *testing.T) {
	s, p := libraryProject(t)
	for path, body := range map[string]string{"catalog.go": "package sample\nfunc SelectInstallation() {}", "design.md": "# 安装选择\nSelectInstallation 优先使用用户指定的安装。"} {
		if e := os.WriteFile(filepath.Join(p.Directory, path), []byte(body), 0600); e != nil {
			t.Fatal(e)
		}
	}
	q := "SelectInstallation 如何选择安装"
	hits, e := s.QueryProjectEvidence(p.ID, 1, q, false)
	if e != nil || len(hits.Sources) != 2 {
		t.Fatal(hits, e)
	}
	src := hits.Sources[0]
	page, e := s.ResolveEvidence(p.ID, 1, src)
	if e != nil || len(page.Lines) != 2 || src.Line != 2 {
		t.Fatal(page, src, e)
	}
	if e = s.PinProjectSource(p.ID, 1, src, true); e != nil {
		t.Fatal(e)
	}
	if _, e = s.AskProjectAssistant(p.ID, 1, q); e != nil {
		t.Fatal(e)
	}
	view, e := s.ReadProjectAssistant(p.ID)
	if e != nil || len(view.Activity) != 2 || len(view.Activity[0].Sources) != 2 || view.Activity[1].Kind != "pin" {
		t.Fatal(view, e)
	}
	if e = s.PinProjectSource(p.ID, 1, src, false); e != nil {
		t.Fatal(e)
	}
	draft, e := s.QueryProjectEvidence(p.ID, 1, q, true)
	if e != nil || len(draft.Sources) != 2 {
		t.Fatal(draft, e)
	}
}
