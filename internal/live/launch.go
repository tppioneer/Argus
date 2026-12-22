package live

import (
	"argus.local/desktop/internal/agent"
	"os"
	"path/filepath"
	"strings"
)

type codexAdapter struct {
	// Tests supply an official executable from a private extraction directory.
	paths []string
	book  *programBook
}

func (c codexAdapter) ID() string { return "codex" }
func (c codexAdapter) Discover() []agent.Installation {
	if c.paths == nil {
		return (nativeProgram{book: c.book, id: c.ID(), name: "codex", transport: "App Server · stdio"}).Discover()
	}
	var found []agent.Installation
	for _, path := range c.paths {
		if p := codexProgram(path); p != "" {
			found = append(found, agent.Installation{Agent: c.ID(), Path: p, Source: "本地程序", Transport: "App Server · stdio"})
		}
	}
	return found
}

func (c codexAdapter) WithLegacy() []agent.Installation {
	if c.paths != nil {
		return c.Discover()
	}
	return (nativeProgram{book: c.book, id: c.ID(), name: "codex", transport: "App Server · stdio"}).WithLegacy()
}
func localPath(p string) bool {
	return filepath.IsAbs(p) && !strings.HasPrefix(p, `\\`)
}

func codexProgram(p string) string {
	if !localPath(p) {
		return ""
	}
	if _, err := os.Stat(p); err != nil {
		return ""
	}
	resolved, err := filepath.EvalSymlinks(p)
	if err != nil || !regularProgram(resolved) {
		return ""
	}
	return resolved
}

// A shim is a directory hint only. Do not interpret script contents or run a shell.
func npmCodexPrograms(modules string) []string {
	var found []string
	packages := filepath.Join(modules, "@openai")
	base := filepath.Join(packages, "codex")
	for _, pkg := range []string{filepath.Join(base, "node_modules", "@openai", "codex-win32-x64"), filepath.Join(packages, "codex-win32-x64"), base} {
		for _, bin := range []string{"bin", "codex"} {
			if p := codexProgram(filepath.Join(pkg, "vendor", "x86_64-pc-windows-msvc", bin, "codex.exe")); p != "" {
				found = append(found, p)
			}
		}
	}
	return found
}

func chosenCodex(p string) string {
	if !localPath(p) {
		return ""
	}
	if entry := nodeEntry("codex", p); entry != "" {
		return entry
	}
	switch strings.ToLower(filepath.Base(p)) {
	case "codex.exe", codexArchive:
		if exe := codexProgram(p); strings.EqualFold(filepath.Ext(exe), ".exe") {
			return exe
		}
	case "codex.cmd", "codex.ps1", "codex.bat":
		if regularProgram(p) {
			dir := filepath.Dir(p)
			if paths := npmCodexPrograms(npmModules(dir)); len(paths) > 0 {
				return paths[0]
			}
		}
	}
	return ""
}

func codexLocations(envs []func(string) string, add func(string, string)) {
	standalone := func(dir, source string) {
		add(filepath.Join(dir, "codex.exe"), source)
		add(filepath.Join(dir, codexArchive), source)
	}
	for _, env := range envs {
		standalone(env("CODEX_INSTALL_DIR"), "独立安装")
		if root := env("CODEX_HOME"); localPath(root) {
			dir := filepath.Join(root, "packages", "standalone", "current")
			standalone(filepath.Join(dir, "bin"), "独立安装")
			standalone(dir, "独立安装")
		}
	}
	home := os.Getenv("USERPROFILE")
	standalone(filepath.Join(os.Getenv("LOCALAPPDATA"), "Programs", "OpenAI", "Codex", "bin"), "官方默认目录")
	standalone(filepath.Join(home, ".local", "bin"), "用户目录")
	dir := filepath.Join(home, ".codex", "packages", "standalone", "current")
	standalone(filepath.Join(dir, "bin"), "独立安装")
	standalone(dir, "独立安装")
}
