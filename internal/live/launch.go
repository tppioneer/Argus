package live

import (
	"argus.local/desktop/internal/agent"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
)

type codexAdapter struct {
	// Tests supply an official executable from a private extraction directory.
	paths []string
}

func (c codexAdapter) ID() string { return "codex" }
func (c codexAdapter) Discover() []agent.Installation {
	var found []agent.Installation
	add := func(p, source string) {
		if !filepath.IsAbs(p) || strings.HasPrefix(p, `\\`) {
			return
		}
		f, e := os.Stat(p)
		if e != nil || !f.Mode().IsRegular() {
			return
		}
		p, e = filepath.EvalSymlinks(p)
		if e != nil || strings.HasPrefix(p, `\\`) {
			return
		}
		for _, x := range found {
			if strings.EqualFold(x.Path, p) {
				return
			}
		}
		if strings.Contains(strings.ToLower(filepath.ToSlash(p)), "/node_modules/@openai/") {
			source = "npm"
		}
		found = append(found, agent.Installation{Agent: c.ID(), Path: p, Source: source, Transport: "App Server · stdio"})
	}
	if c.paths != nil {
		for _, path := range c.paths {
			add(path, "本地程序")
		}
		return found
	}
	add(filepath.Join(os.Getenv("LOCALAPPDATA"), "Programs", "OpenAI", "Codex", "bin", "codex.exe"), "官方默认目录")
	if p, e := exec.LookPath("codex.exe"); e == nil {
		add(p, "PATH")
	}
	dirs := []string{filepath.Join(os.Getenv("APPDATA"), "npm")}
	if p, e := exec.LookPath("codex.cmd"); e == nil {
		dirs = append(dirs, filepath.Dir(p))
	}
	for _, dir := range filepath.SplitList(os.Getenv("PATH")) {
		if !filepath.IsAbs(dir) || strings.HasPrefix(dir, `\\`) {
			continue
		}
		add(filepath.Join(dir, "codex.exe"), "PATH")
		if _, e := os.Stat(filepath.Join(dir, "codex.cmd")); e == nil {
			dirs = append(dirs, dir)
		}
	}
	for _, dir := range dirs {
		base := filepath.Join(dir, "node_modules", "@openai", "codex")
		for _, pkg := range []string{base, filepath.Join(base, "node_modules", "@openai", "codex-win32-x64"), filepath.Join(dir, "node_modules", "@openai", "codex-win32-x64")} {
			for _, bin := range []string{"bin", "codex"} {
				add(filepath.Join(pkg, "vendor", "x86_64-pc-windows-msvc", bin, "codex.exe"), "npm")
			}
		}
	}
	return found
}
