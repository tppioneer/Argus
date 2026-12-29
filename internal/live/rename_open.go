package live

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"
)

// Use only a service launched by this operation, never an existing user
// endpoint. Neither proxies nor redirects may receive the one-time secret.
func (r renameTarget) renameOpenCode(ctx context.Context, version, title string) RenameReceipt {
	data, e := openCodeData()
	if e != nil || digest(encode([]string{"opencode", data})) != r.Namespace || !strings.HasPrefix(r.Thread, "ses_") || strings.ContainsAny(r.Thread, "/\\?#%") {
		return RenameReceipt{Message: "无法核对 OpenCode 数据目录或原生 ID"}
	}
	secret := uid()
	cmd := agentCommand(ctx, r.Program, "serve", "--hostname", "127.0.0.1", "--port", "0")
	cmd.Dir = r.Directory
	cmd.Env = append(isolatedEnv("OPENCODE_", "NODE_OPTIONS=", "NODE_PATH=", "PWD="), "PWD="+r.Directory,
		"OPENCODE_SERVER_PASSWORD="+secret, "OPENCODE_PASSWORD="+secret,
		"OPENCODE_DISABLE_AUTOUPDATE=1", "OPENCODE_DISABLE_MODELS_FETCH=1", "OPENCODE_DISABLE_PROJECT_CONFIG=1", "OPENCODE_DISABLE_DEFAULT_PLUGINS=1")
	prepare(cmd)
	out, e := cmd.StdoutPipe()
	if e != nil || cmd.Start() != nil {
		return RenameReceipt{Message: "无法启动本地 OpenCode 服务"}
	}
	defer cmd.Wait()
	defer cmd.Process.Kill()
	release, e := supervise(cmd)
	if e != nil {
		return RenameReceipt{Message: "无法托管 OpenCode 服务"}
	}
	defer release()
	scan := bufio.NewScanner(out)
	var endpoint string
	for scan.Scan() {
		line := strings.TrimPrefix(strings.TrimSpace(scan.Text()), "opencode ")
		port, ok := strings.CutPrefix(line, "server listening on http://127.0.0.1:")
		if !ok {
			continue
		}
		n, err := strconv.ParseUint(port, 10, 16)
		if err != nil || n == 0 {
			return RenameReceipt{Message: "无法确认 OpenCode 端口"}
		}
		endpoint = "http://127.0.0.1:" + port
		break
	}
	if endpoint == "" {
		return RenameReceipt{Message: "OpenCode 未提供本机服务地址"}
	}
	go io.Copy(io.Discard, out)
	if openV2(version) {
		endpoint += "/api"
	}
	endpoint += "/session/" + r.Thread
	client := http.Client{Transport: &http.Transport{Proxy: nil, DisableKeepAlives: true}, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	request := func(method string, body []byte) ([]byte, int) {
		req, err := http.NewRequestWithContext(ctx, method, endpoint, bytes.NewReader(body))
		if err != nil {
			return nil, 0
		}
		if !openV2(version) {
			// v1 routes workspace requests by the SDK directory header.
			req.Header.Set("x-opencode-directory", url.PathEscape(r.Directory))
		}
		req.SetBasicAuth("opencode", secret)
		req.Header.Set("Content-Type", "application/json")
		res, err := client.Do(req)
		if err != nil {
			return nil, 0
		}
		defer res.Body.Close()
		b, err := io.ReadAll(io.LimitReader(res.Body, 1<<20))
		if err != nil {
			return nil, 0
		}
		return b, res.StatusCode
	}
	// Only a read may be retried while the local server and store become
	// available. Never repeat PATCH, even on a lost response.
	read := func() (string, string) {
		var b []byte
		var status int
		for _, delay := range []time.Duration{0, 150 * time.Millisecond, 350 * time.Millisecond, 750 * time.Millisecond, 1500 * time.Millisecond} {
			select {
			case <-ctx.Done():
				return "", "OpenCode 读取超时"
			case <-time.After(delay):
			}
			b, status = request(http.MethodGet, nil)
			if status != 0 && status != 404 && status != 503 && status != 500 {
				break
			}
		}
		if status == 0 {
			return "", "无法连接到本机 OpenCode 服务"
		}
		if status/100 != 2 {
			return "", "OpenCode 未返回原会话（HTTP " + strconv.Itoa(status) + "）"
		}
		var record struct {
			ID, Title, Directory, ParentID string
			Location                       struct{ Directory string }
			Time                           struct{ Archived int64 }
		}
		if openV2(version) {
			var wrapper struct{ Data json.RawMessage }
			if json.Unmarshal(b, &wrapper) != nil {
				return "", "OpenCode 返回的会话格式无法识别"
			}
			b = wrapper.Data
		}
		if json.Unmarshal(b, &record) != nil {
			return "", "OpenCode 返回的会话格式无法识别"
		}
		dir := record.Directory
		if dir == "" {
			dir = record.Location.Directory
		}
		if record.ID != r.Thread || record.ParentID != "" || record.Time.Archived != 0 {
			return "", "OpenCode 原会话身份或归档状态不符"
		}
		if !samePath(dir, r.Directory) {
			return "", "OpenCode 原会话的工作目录与绑定项目不一致"
		}
		return record.Title, ""
	}
	old, reason := read()
	if reason != "" {
		return RenameReceipt{Message: reason + "，未向原端提交"}
	}
	if old == title {
		return renameConfirmed
	}
	_, status := request(http.MethodPatch, encode(object{"title": title}))
	saved, reason := read()
	if reason == "" && saved == title {
		return renameConfirmed
	}
	if reason == "" && status/100 != 2 {
		return RenameReceipt{Message: "OpenCode 未确认改名，原端仍显示其他标题"}
	}
	return renameUnknown
}
