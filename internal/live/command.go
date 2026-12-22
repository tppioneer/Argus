package live

import (
	"context"
	"encoding/json"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
)

// npm and pnpm shims are location hints only. Resolve the package's own bin
// declaration without running an interpreter on the wrapper or parsing PATH text.
var nodeProducts = map[string]string{"codex": "@openai/codex", "opencode": "opencode-ai", "dsh": "@deepseek-ai/dsh"}

func packageEntry(modules, name string) string {
	pkg := nodeProducts[name]
	if pkg == "" || !localPath(modules) {
		return ""
	}
	root := filepath.Join(modules, pkg)
	var manifest struct {
		Name string
		Bin  json.RawMessage
	}
	b, e := os.ReadFile(filepath.Join(root, "package.json"))
	if e != nil || json.Unmarshal(b, &manifest) != nil || manifest.Name != pkg {
		return ""
	}
	var bin string
	if json.Unmarshal(manifest.Bin, &bin) != nil {
		var bins map[string]string
		if json.Unmarshal(manifest.Bin, &bins) != nil {
			return ""
		}
		bin = bins[name]
	}
	if !filepath.IsLocal(bin) || bin == "" {
		return ""
	}
	path := filepath.Join(root, bin)
	switch strings.ToLower(filepath.Ext(path)) {
	case ".js", ".cjs", ".mjs", "":
	default:
		return ""
	}
	if !regularProgram(path) || name == "dsh" && !dshLayout(path) {
		return ""
	}
	return path
}

func nodeEntry(name, path string) string {
	if !localPath(path) || !regularProgram(path) || nodeProducts[name] == "" {
		return ""
	}
	dir := filepath.Dir(path)
	switch strings.ToLower(filepath.Base(path)) {
	case name + ".cmd", name + ".ps1", name + ".bat":
		return packageEntry(npmModules(dir), name)
	}
	// Revalidate the stored entry on every discovery, including pnpm links.
	for d := dir; filepath.Dir(d) != d; d = filepath.Dir(d) {
		if filepath.Base(d) == "node_modules" {
			if entry := packageEntry(d, name); entry != "" && filepath.Clean(entry) == filepath.Clean(path) {
				return entry
			}
			break
		}
	}
	return ""
}

// Probes and sessions use the same argv rules. No command string or shell.
func agentCommand(ctx context.Context, path string, args ...string) *exec.Cmd {
	ext := strings.ToLower(filepath.Ext(path))
	if ext == ".js" || ext == ".mjs" || ext == ".cjs" || ext == "" && strings.Contains(filepath.ToSlash(path), "/node_modules/") {
		node := "node"
		if filepath.Separator == '\\' {
			node = "node.exe"
		}
		cmd := exec.CommandContext(ctx, node, append([]string{path}, args...)...)
		cmd.Env = isolatedEnv("NODE_OPTIONS=", "NODE_PATH=")
		return cmd
	}
	return exec.CommandContext(ctx, path, args...)
}
