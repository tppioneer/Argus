package live

import (
	"argus.local/desktop/internal/agent"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
)

const codexArchive = "codex-x86_64-pc-windows-msvc.exe"

// Discovery never executes a command. LookPath gives the default only, so we
// also enumerate every local PATH entry, including fresh registry changes.
func (n nativeProgram) Discover() []agent.Installation {
	return n.discover(false)
}

func (n nativeProgram) WithLegacy() []agent.Installation { return n.discover(true) }
func (n nativeProgram) discover(legacy bool) []agent.Installation {
	name := n.name
	if runtime.GOOS == "windows" || n.id == "codex" {
		name += ".exe"
	}
	if n.id == "zcode" {
		name = "zcode.mjs"
	}
	var found []agent.Installation
	seen := map[string]bool{}
	add := func(p, source string) {
		if !localPath(p) {
			return
		}
		base := filepath.Base(p)
		switch {
		case n.id == "zcode" && zDesktopLayout(p):
			if source != "手动指定" {
				source = "桌面版"
			}
		case n.id == "codex":
			p = chosenCodex(p)
			if p == "" {
				return
			}
			if source != "手动指定" && strings.Contains(strings.ToLower(filepath.ToSlash(p)), "/node_modules/@openai/") {
				source = "npm"
			}
		case nodeProducts[n.name] != "" && !strings.EqualFold(base, name):
			p = nodeEntry(n.name, p)
			if p == "" {
				return
			}
			if source != "手动指定" {
				source = "npm"
			}
		default:
			if !strings.EqualFold(base, name) || !regularProgram(p) || n.id == "zcode" && !zLayout(p) {
				return
			}
		}
		key := strings.ToLower(filepath.Clean(p))
		if seen[key] {
			return
		}
		seen[key] = true
		found = append(found, agent.Installation{Agent: n.id, Path: p, Source: source, Transport: n.transport})
	}
	if n.book != nil {
		key := n.id
		if key == "opencode" {
			key = "opencode-acp"
		}
		n.book.mu.Lock()
		manual := n.book.paths[key]
		n.book.mu.Unlock()
		add(manual, "手动指定")
	}
	command := n.name
	if n.id == "zcode" {
		command = name
		for _, exe := range zDesktopPaths() {
			add(exe, "桌面版")
		}
	}
	if p, err := exec.LookPath(command); err == nil {
		add(p, "PATH")
	}

	dirs := map[string]bool{}
	envs := append([]func(string) string{os.Getenv}, installedEnvironments()...)
	for _, env := range envs {
		for _, dir := range filepath.SplitList(env("PATH")) {
			dir = strings.TrimSpace(dir)
			key := strings.ToLower(filepath.Clean(dir))
			if !localPath(dir) || dirs[key] {
				continue
			}
			dirs[key] = true
			if n.id == "zcode" {
				add(filepath.Join(dir, "ZCode.exe"), "PATH")
			}
			add(filepath.Join(dir, name), "PATH")
			if n.id == "codex" {
				add(filepath.Join(dir, codexArchive), "PATH")
				if !regularProgram(filepath.Join(dir, "codex.cmd")) && !regularProgram(filepath.Join(dir, "codex.ps1")) && !regularProgram(filepath.Join(dir, "codex.bat")) {
					continue
				}
			}
			n.packages(legacy, dir, name, add)
		}
	}
	if n.id == "codex" {
		codexLocations(envs, add)
	} else {
		add(filepath.Join(os.Getenv("LOCALAPPDATA"), n.name, "bin", name), "本机")
		if n.name == "opencode" {
			home, _ := os.UserHomeDir()
			add(filepath.Join(home, ".opencode", "bin", name), "本机")
		}
	}
	for _, env := range envs {
		n.packages(legacy, env("NPM_CONFIG_PREFIX"), name, add)
		n.packages(legacy, env("NVM_SYMLINK"), name, add)
	}
	n.packages(legacy, filepath.Join(os.Getenv("APPDATA"), "npm"), name, add)
	return found
}

func npmModules(dir string) string {
	if filepath.Base(dir) == ".bin" {
		return filepath.Dir(dir)
	}
	return filepath.Join(dir, "node_modules")
}

// Script entry points are never executed via the shell.
func (n nativeProgram) packages(legacy bool, dir, name string, add func(string, string)) {
	if !localPath(dir) {
		return
	}
	modules := npmModules(dir)
	if entry := packageEntry(modules, n.name); entry != "" {
		add(entry, "npm")
		if !legacy {
			return
		}
	}
	// Compatibility with pre-manifest archives.

	switch n.name {
	case "codex":
		for _, p := range npmCodexPrograms(modules) {
			add(p, "npm")
		}
	case "dsh":
		for _, root := range []string{modules, filepath.Join(dir, "..", "lib", "node_modules")} {
			add(filepath.Join(root, "@deepseek-ai", "dsh", "lib", "bin.js"), "npm")
		}
	case "opencode":
		add(filepath.Join(modules, "opencode-ai", "node_modules", "opencode-windows-x64", "bin", name), "npm")
	}
}
