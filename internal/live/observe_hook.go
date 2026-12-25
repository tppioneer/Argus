package live

import (
	"context"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"maps"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

const hookWindow = 30 * time.Second

// Coordinate lease replacement when a source is stopped and immediately
// re-enabled. An old reader may only revoke its own leases.
var leaseMu sync.Mutex

func grantHook(ctx context.Context, dir, owner string) bool {
	leaseMu.Lock()
	defer leaseMu.Unlock()
	if ctx.Err() != nil {
		return false
	}
	return os.MkdirAll(dir, 0700) == nil && os.WriteFile(filepath.Join(dir, "lease"), []byte(owner), 0600) == nil
}
func revokeHook(dir, owner string) {
	leaseMu.Lock()
	defer leaseMu.Unlock()
	file := filepath.Join(dir, "lease")
	if b, e := os.ReadFile(file); e == nil && string(b) == owner {
		_ = os.Remove(file)
		_ = os.Remove(dir)
	}
}

type hookSignal struct {
	At    int64
	State string
}

func hookKey(dir, id string) string {
	dir = strings.ToLower(filepath.Clean(strings.TrimPrefix(dir, `\\?\`)))
	return digest(encode([]string{dir, id}))
}
func hookFolder(product, token string) (string, error) {
	if len(token) != 64 {
		return "", stale
	}
	if _, err := hex.DecodeString(token); err != nil {
		return "", stale
	}
	base, e := os.UserCacheDir()
	if e != nil {
		return "", e
	}
	return filepath.Join(base, "Argus", "observe", product, token), nil
}

// Run before opening the Wails profile. Hook input can contain a complete
// tool response. Decode only the routing fields and emit no decisions.
func ObserveHook(args []string, in io.Reader) {
	if len(args) != 2 || args[0] != "agy" && args[0] != "zcode" || len(args[1]) != 64 {
		return
	}
	if _, err := hex.DecodeString(args[1]); err != nil {
		return
	}
	at := time.Now().UnixMilli()
	var evt struct {
		Cwd, ConversationID, HookEventName, TerminationReason string
		Session                                               string `json:"session_id"`
		Event                                                 string `json:"hook_event_name"`
		FullyIdle                                             *bool
	}
	if json.NewDecoder(io.LimitReader(in, 8<<20)).Decode(&evt) != nil || evt.Cwd == "" {
		return
	}
	id, kind := evt.Session, evt.Event
	if args[0] == "agy" {
		id, kind = evt.ConversationID, evt.HookEventName
	}
	if id == "" {
		return
	}
	sig := hookSignal{at, "activity"}
	switch kind {
	case "UserPromptSubmit", "PreInvocation", "PreToolUse", "PostToolUse":
	case "Stop":
		sig.State = "stop"
		if args[0] == "agy" {
			switch evt.TerminationReason {
			case "ERROR":
				sig.State = "error"
			case "USER_CANCELED":
				sig.State = "cancel"
			}
			if evt.FullyIdle != nil && !*evt.FullyIdle {
				sig.State = "background"
			}
		}
	default:
		return
	}
	folder, e := hookFolder(args[0], args[1])
	if e != nil {
		return
	}
	key := hookKey(evt.Cwd, id)
	// Only an active watcher can provision a mailbox for this exact member.
	root, e := os.OpenRoot(filepath.Join(folder, key))
	if e != nil {
		return
	}
	defer root.Close()
	info, e := root.Stat("lease")
	if e != nil || time.Since(info.ModTime()) > hookWindow {
		return
	}
	name := fmt.Sprintf("%d-%s", at, uid())
	if root.WriteFile(name+".tmp", encode(sig), 0600) == nil {
		_ = root.Rename(name+".tmp", name+".signal")
	}
}
func hookConfig(product, token, exe string) string {
	events := object{}
	var config object
	if product == "agy" {
		for _, name := range []string{"PreInvocation", "PreToolUse", "PostToolUse", "Stop"} {
			events[name] = []object{{"type": "command", "command": fmt.Sprintf(`"%s" --observe-hook agy %s`, exe, token)}}
		}
		config = object{"Argus": events}
	} else {
		for _, name := range []string{"UserPromptSubmit", "PreToolUse", "PostToolUse", "Stop"} {
			events[name] = []object{{"hooks": []object{{"type": "process", "command": exe, "args": []string{"--observe-hook", "zcode", token}, "timeoutMs": 5000}}}}
		}
		config = object{"hooks": object{"enabled": true, "events": events}}
	}
	b, _ := json.MarshalIndent(config, "", "  ")
	return string(b)
}
func signalSample(sig hookSignal) sample {
	switch sig.State {
	case "activity":
		return sample{"run", "近期执行", "原端事件 · 30 秒内有执行活动", sig.At}
	case "stop":
		return sample{"other", "本轮结束", "原端事件 · 结果需回原端核对", sig.At}
	case "error":
		return sample{"other", "执行失败", "原端事件 · 执行出错", sig.At}
	case "cancel":
		return sample{"other", "已停止", "原端事件 · 用户取消", sig.At}
	default:
		return sample{"other", "待核实", "原端事件 · 仍有后台活动", sig.At}
	}
}
func hookFeed(v observationScope, members func() []string) (feedReader, string, error) {
	folder, e := hookFolder(v.Agent, v.Token)
	if e != nil {
		return nil, "", e
	}
	exe, e := os.Executable()
	if e != nil {
		return nil, "", e
	}
	start := time.Now().UnixMilli()
	return func(ctx context.Context, publish publishSamples) {
		// Individual leases also prevent a crashed application from collecting
		// events indefinitely. Never read directory timestamps as task evidence.
		leases := map[string]time.Time{}
		owner := uid()
		defer func() {
			for dir := range leases {
				revokeHook(dir, owner)
			}
		}()
		var cache samples
		var stamp int64
		ticker := time.NewTicker(time.Second)
		defer ticker.Stop()
		for ctx.Err() == nil {
			next := samples{}
			now := time.Now()
			active := map[string]bool{}
			for _, id := range members() {
				dir := filepath.Join(folder, hookKey(v.Directory, id))
				active[dir] = true
				if now.Sub(leases[dir]) >= 10*time.Second {
					if !grantHook(ctx, dir, owner) {
						publish(nil, "无法创建本机事件通道", 0)
						return
					}
					leases[dir] = now
				}
				x := cache[id]
				entries, _ := os.ReadDir(dir)
				for _, entry := range entries {
					if !strings.HasSuffix(entry.Name(), ".signal") || !entry.Type().IsRegular() {
						continue
					}
					p := filepath.Join(dir, entry.Name())
					b, err := os.ReadFile(p)
					_ = os.Remove(p)
					var sig hookSignal
					if err != nil || json.Unmarshal(b, &sig) != nil || sig.At < start || sig.At < x.at || sig.At > now.UnixMilli()+1000 {
						continue
					}
					if sig.At == x.at && x.group != "run" {
						continue
					}
					x = signalSample(sig)
					stamp = max(stamp, sig.At)
				}
				if x.at > 0 && now.Sub(time.UnixMilli(x.at)) < hookWindow {
					next[id] = x
				}
			}
			for dir := range leases {
				if !active[dir] {
					revokeHook(dir, owner)
					delete(leases, dir)
				}
			}
			if cache == nil || !maps.Equal(cache, next) {
				status := "等待原端事件 · 有效期 30 秒"
				if len(next) > 0 {
					status = "已收到原端事件 · 有效期 30 秒"
				}
				publish(next, status, stamp)
				cache = next
			}
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
			}
		}
	}, hookConfig(v.Agent, v.Token, exe), nil
}
