package live

import (
	"os"
	"os/exec"
	"path/filepath"
	"strings"
)

func discover() []string {
	var found []string
	add := func(p string) {
		if !filepath.IsAbs(p) || strings.HasPrefix(p, `\\`) {
			return
		}
		p, e := filepath.EvalSymlinks(p)
		if e != nil {
			return
		}
		if f, e := os.Stat(p); e != nil || !f.Mode().IsRegular() {
			return
		}
		for _, x := range found {
			if strings.EqualFold(x, p) {
				return
			}
		}
		found = append(found, p)
	}
	add(filepath.Join(os.Getenv("LOCALAPPDATA"), "Programs", "OpenAI", "Codex", "bin", "codex.exe"))
	if p, e := exec.LookPath("codex.exe"); e == nil {
		add(p)
	}
	dirs := []string{filepath.Join(os.Getenv("APPDATA"), "npm")}
	if p, e := exec.LookPath("codex.cmd"); e == nil {
		dirs = append(dirs, filepath.Dir(p))
	}
	for _, dir := range dirs {
		base := filepath.Join(dir, "node_modules", "@openai", "codex")
		for _, pkg := range []string{base, filepath.Join(base, "node_modules", "@openai", "codex-win32-x64"), filepath.Join(dir, "node_modules", "@openai", "codex-win32-x64")} {
			for _, bin := range []string{"bin", "codex"} {
				add(filepath.Join(pkg, "vendor", "x86_64-pc-windows-msvc", bin, "codex.exe"))
			}
		}
	}
	return found
}
