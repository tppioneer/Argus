package live

import (
	"context"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
)

func init() { registerACP("dsh", linkedACP{"deepseek-harness-acp", linkedDSH}) }

// Only the official ACP bundle can be used with a native DSH_HOME. Keep
// the overlay in Argus storage; the external worktree is never a patch target.
func linkedDSH(ctx context.Context, path, root, cwd string) (*exec.Cmd, string, error) {
	if !dshBundles(path) {
		return nil, "", errors.New("无法确认 DeepSeek Harness 的工具禁用配置")
	}
	dir := os.Getenv("DSH_HOME")
	if dir == "" {
		home, e := os.UserHomeDir()
		if e != nil {
			return nil, "", e
		}
		dir = filepath.Join(home, ".dsh")
	}
	if !localPath(dir) {
		return nil, "", stale
	}
	cmd, e := dshCommand(ctx, path, root)
	if e != nil {
		return nil, "", e
	}
	cmd.Env = append(isolatedEnv("DSH_", "NODE_OPTIONS=", "NODE_PATH="), "DSH_HOME="+dir)
	return cmd, digest(encode([]string{"dsh", filepath.Clean(dir)})), nil
}
