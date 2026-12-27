package live

import (
	"context"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"time"
)

type zDesktop struct{ exe, bundle, builtin, version, base, origin string }

func zDesktopLayout(path string) bool {
	return strings.EqualFold(filepath.Base(path), "ZCode.exe") && regularProgram(path) && regularProgram(filepath.Join(filepath.Dir(path), "resources", "glm", "zcode.cjs"))
}
func zDesktopProfile(path string) (zDesktop, error) {
	var i zDesktop
	if !zDesktopLayout(path) {
		return i, stale
	}
	home, e := os.UserHomeDir()
	if e != nil {
		return i, e
	}
	r := filepath.Join(filepath.Dir(path), "resources")
	i = zDesktop{exe: path, bundle: filepath.Join(r, "glm", "zcode.cjs"), builtin: filepath.Join(r, "config", "provider", "zcode-builtin.json"), version: zDesktopVersion(path)}
	if !regularProgram(i.builtin) {
		i.builtin = filepath.Join(r, "glm", "provider", "zcode-builtin.json")
	}
	if e = i.profile(home); e != nil {
		return i, e
	}
	i.useCatalog()
	if !regularProgram(i.builtin) {
		return i, errors.New("请检查 ZCode 桌面版内置模型配置")
	}
	return i, nil
}
func (i zDesktop) space() string { return digest(encode([]string{"zcode", i.base})) }

type zSettings struct{ DataBaseDir, ZcodeEndpointOrigin string }

func readZConfig(p string) (zSettings, error) {
	var v zSettings
	if !regularProgram(p) {
		return v, nil
	}
	b, e := os.ReadFile(p)
	if e != nil || json.Unmarshal(b, &v) != nil {
		return v, errors.New("无法读取 ZCode 桌面设置")
	}
	return v, nil
}
func (i *zDesktop) profile(home string) error {
	setting := func(d string) string { return filepath.Join(d, ".zcode", "v2", "setting.json") }
	cfg, e := readZConfig(setting(home))
	if e != nil {
		return e
	}
	base := strings.TrimSpace(cfg.DataBaseDir)
	if base == "" {
		base = strings.TrimSpace(os.Getenv("ZCODE_DATA_BASE_DIR"))
	}
	if base == "" {
		base = home
	}
	if !localPath(base) {
		return errors.New("请选择本机 ZCode 数据目录")
	}
	i.base = filepath.Clean(base)
	if !samePath(base, home) {
		cfg, e = readZConfig(setting(base))
		if e != nil {
			return e
		}
	}
	if cfg.ZcodeEndpointOrigin != "" {
		u, err := url.Parse(cfg.ZcodeEndpointOrigin)
		if err != nil || u.Scheme != "https" || u.Host == "" || u.User != nil || u.RawQuery != "" || u.Fragment != "" || u.Path != "" && u.Path != "/" {
			return errors.New("请核对 ZCode 桌面服务地址")
		}
		i.origin = "https://" + strings.ToLower(u.Host)
	}
	return nil
}
func (i *zDesktop) useCatalog() {
	origin := i.origin
	if origin == "" {
		origin = "https://zcode.z.ai"
	}
	sum := sha256.Sum256([]byte(origin))
	if i.version == "" {
		return
	}
	f := filepath.Join(i.base, ".zcode", "v2", "runtime", "provider", "windows-x86_64", i.version, fmt.Sprintf("endpoint-%x", sum[:16]), "zcode-builtin.json")
	if regularProgram(f) {
		i.builtin = f
	}
}

// A private root redirects both the session store and the profile. Only the
// model registry is shared by path, never parsed or copied by Argus.
func (i zDesktop) command(ctx context.Context, work, privateRoot string) *exec.Cmd {
	isolated := privateRoot != ""
	personal := filepath.Join(i.base, ".zcode", "v2", "provider_config.json")
	if isolated {
		i.base = privateRoot
	}
	cmd := exec.CommandContext(ctx, i.exe, i.bundle, "app-server", "--stdio")
	cmd.Dir = work
	for _, s := range os.Environ() {
		k, _, _ := strings.Cut(s, "=")
		k = strings.ToUpper(k)
		if strings.HasPrefix(k, "ZCODE_") || strings.HasPrefix(k, "ELECTRON_") || strings.HasPrefix(k, "NODE_") || strings.HasSuffix(k, "_API_KEY") || strings.HasSuffix(k, "_TOKEN") || strings.HasSuffix(k, "_BASE_URL") || k == "GLM_BINARY_PATH" || k == "DOTENV_CONFIG_PATH" || k == "OPENAI_API_BASE" {
			continue
		}
		if isolated && (k == "HOME" || k == "USERPROFILE" || k == "APPDATA" || k == "LOCALAPPDATA" || k == "XDG_CONFIG_HOME" || k == "XDG_DATA_HOME") {
			continue
		}
		cmd.Env = append(cmd.Env, s)
	}
	if isolated {
		for _, k := range []string{"HOME", "USERPROFILE", "APPDATA", "LOCALAPPDATA", "XDG_CONFIG_HOME", "XDG_DATA_HOME"} {
			cmd.Env = append(cmd.Env, k+"="+i.base)
		}
	}
	if i.version != "" {
		cmd.Env = append(cmd.Env, "ZCODE_APP_VERSION="+i.version)
	}
	if i.origin != "" {
		cmd.Env = append(cmd.Env, "ZCODE_ENDPOINT_ORIGIN="+i.origin)
	}

	cmd.Env = append(cmd.Env, "ELECTRON_RUN_AS_NODE=1", "ZCODE_DATA_BASE_DIR="+i.base, "ZCODE_PERSONAL_PROVIDER_CONFIG_FILE="+personal, "ZCODE_BUILTIN_PROVIDER_CONFIG_FILE="+i.builtin)

	cmd.Env = append(cmd.Env, "ZCODE_SESSION_DB_PATH="+i.dbPath())
	return cmd
}

// Allow the server to flush the final turn and release its runtime presence.
// Its process tree stays under the job object until exit or timeout.
func closeZDesktop(c *acpClient) {
	c.in.Close()
	timer := time.AfterFunc(3*time.Second, func() { _ = c.proc.Process.Kill() })
	_ = c.proc.Wait()
	timer.Stop()
	c.release()
}
