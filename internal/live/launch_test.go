package live

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestCodexInstallationAndSelection(t *testing.T) {
	root := t.TempDir()
	makeFile := func(rel string) string {
		p := filepath.Join(root, rel)
		if err := os.MkdirAll(filepath.Dir(p), 0700); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(p, nil, 0600); err != nil {
			t.Fatal(err)
		}
		full, err := filepath.EvalSymlinks(p)
		if err != nil {
			t.Fatal(err)
		}
		return full
	}
	archive := makeFile("tools/codex-x86_64-pc-windows-msvc.exe")
	t.Setenv("PATH", filepath.Dir(archive))
	standalone := makeFile("profile/packages/standalone/current/bin/codex.exe")
	t.Setenv("CODEX_HOME", filepath.Join(root, "profile"))
	shim := makeFile("npm/codex.cmd")
	native := makeFile("npm/node_modules/@openai/codex/node_modules/@openai/codex-win32-x64/vendor/x86_64-pc-windows-msvc/bin/codex.exe")
	t.Setenv("NPM_CONFIG_PREFIX", filepath.Dir(shim))
	if err := os.Mkdir(filepath.Join(root, "db"), 0700); err != nil {
		t.Fatal(err)
	}
	var s Service
	s.registerPrograms(root, nil)
	found := map[string]bool{}
	for _, i := range s.DiscoverAgents() {
		found[i.Path] = true
	}
	if !found[archive] || !found[standalone] || !found[native] {
		t.Fatal("expected standalone, archive and npm installations")
	}
	ConfigurePrograms(&s, func(id string) (string, error) { return shim, nil })
	path, err := s.PickProgram("codex")
	if err != nil || !strings.EqualFold(path, native) {
		t.Fatalf("select CLI: %q %v", path, err)
	}
	var reopened Service
	reopened.registerPrograms(root, nil)
	installs := (codexAdapter{book: reopened.book}).Discover()
	if len(installs) == 0 || installs[0].Path != native || installs[0].Source != "手动指定" {
		t.Fatal("expected preferred CLI on reopen")
	}
}

func TestPackageCommand(t *testing.T) {
	root := t.TempDir()
	shim := filepath.Join(root, "codex.cmd")
	pkg := filepath.Join(root, "node_modules", "@openai", "codex")
	entry := filepath.Join(pkg, "cli", "main.mjs")
	if err := os.MkdirAll(filepath.Dir(entry), 0700); err != nil {
		t.Fatal(err)
	}
	for p, body := range map[string]string{shim: "", filepath.Join(pkg, "package.json"): `{"name":"@openai/codex","bin":{"codex":"cli/main.mjs"}}`, entry: "console.log(process.argv[2])"} {
		if err := os.WriteFile(p, []byte(body), 0600); err != nil {
			t.Fatal(err)
		}
	}
	t.Setenv("NPM_CONFIG_PREFIX", root)
	selected := chosenCodex(shim)
	if selected != entry {
		t.Fatal(selected)
	}
	b, err := agentCommand(t.Context(), selected, "package command").Output()
	if err != nil || strings.TrimSpace(string(b)) != "package command" {
		t.Fatal(string(b), err)
	}
}
