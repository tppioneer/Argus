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
	var found []agent.Installation
	add := func(p, source string) {
		p = codexProgram(p)
		if p == "" {
			return
		}
		for _, x := range found {
			if strings.EqualFold(x.Path, p) {
				return
			}
		}
		if source != "手动指定" && strings.Contains(strings.ToLower(filepath.ToSlash(p)), "/node_modules/@openai/") {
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
	if c.book != nil {
		c.book.mu.Lock()
		path := c.book.paths[c.ID()]
		c.book.mu.Unlock()
		add(path, "手动指定")
	}
	// A running desktop process may predate a CLI installation or PATH change.
	envs := append([]func(string) string{os.Getenv}, installedEnvironments()...)
	seen := map[string]bool{}
	for _, env := range envs {
		add(filepath.Join(env("CODEX_INSTALL_DIR"), "codex.exe"), "独立安装")
		add(filepath.Join(env("LOCALAPPDATA"), "Programs", "OpenAI", "Codex", "bin", "codex.exe"), "官方默认目录")
		home := env("USERPROFILE")
		add(filepath.Join(home, ".local", "bin", "codex.exe"), "用户目录")
		for _, root := range []string{env("CODEX_HOME"), filepath.Join(home, ".codex")} {
			current := filepath.Join(root, "packages", "standalone", "current")
			add(filepath.Join(current, "bin", "codex.exe"), "独立安装")
			add(filepath.Join(current, "codex.exe"), "独立安装")
		}
		for _, dir := range filepath.SplitList(env("PATH")) {
			dir = strings.TrimSpace(dir)
			key := strings.ToLower(filepath.Clean(dir))
			if !localPath(dir) || seen[key] {
				continue
			}
			seen[key] = true
			add(filepath.Join(dir, "codex.exe"), "PATH")
			if regularProgram(filepath.Join(dir, "codex.cmd")) || regularProgram(filepath.Join(dir, "codex.ps1")) {
				add(npmCodex(dir), "npm")
			}
		}
		for _, dir := range []string{env("NPM_CONFIG_PREFIX"), env("NVM_SYMLINK"), filepath.Join(env("APPDATA"), "npm")} {
			if localPath(dir) {
				add(npmCodex(dir), "npm")
			}
		}
	}
	return found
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
func npmCodex(dir string) string {
	packages := filepath.Join(dir, "node_modules", "@openai")
	base := filepath.Join(packages, "codex")
	for _, pkg := range []string{filepath.Join(base, "node_modules", "@openai", "codex-win32-x64"), filepath.Join(packages, "codex-win32-x64"), base} {
		for _, bin := range []string{"bin", "codex"} {
			if p := codexProgram(filepath.Join(pkg, "vendor", "x86_64-pc-windows-msvc", bin, "codex.exe")); p != "" {
				return p
			}
		}
	}
	return ""
}

func chosenCodex(p string) string {
	if !localPath(p) {
		return ""
	}
	switch strings.ToLower(filepath.Base(p)) {
	case "codex.exe":
		return codexProgram(p)
	case "codex.cmd", "codex.ps1":
		if regularProgram(p) {
			return npmCodex(filepath.Dir(p))
		}
	}
	return ""
}
