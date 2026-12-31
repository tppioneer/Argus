package live

import (
	"argus.local/desktop/internal/agent"
	"context"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"time"
)

type programBook struct {
	mu     sync.Mutex
	file   string
	paths  map[string]string
	choose func(string) (string, error)
}
type nativeProgram struct {
	book                *programBook
	id, name, transport string
	inspect             func(context.Context, agent.Installation) agent.Installation
}

func (s *Service) registerPrograms(root string, paths []string) {
	b := &programBook{file: filepath.Join(root, "db", "programs.json"), paths: map[string]string{}}
	if data, e := os.ReadFile(b.file); e == nil {
		json.Unmarshal(data, &b.paths)
	}
	if b.paths == nil {
		b.paths = map[string]string{}
	}
	s.book = b
	var adapters []agent.Adapter
	for _, product := range directory().products {
		for _, ch := range product.channels {
			if ch.id == "codex" {
				adapters = append(adapters, codexAdapter{paths: paths, book: b})
				continue
			}
			adapters = append(adapters, nativeProgram{b, ch.id, ch.binary, ch.protocol, ch.inspect})
		}
	}
	s.catalog = agent.New(adapters...)
}
func ConfigurePrograms(s *Service, choose func(string) (string, error)) {
	if s.book != nil {
		s.book.choose = choose
	}
}
func (n nativeProgram) ID() string { return n.id }
func regularProgram(p string) bool {
	if !filepath.IsAbs(p) || strings.HasPrefix(p, `\\`) {
		return false
	}
	st, e := os.Lstat(p)
	return e == nil && st.Mode().IsRegular()
}
func (s *Service) PickProgram(id string) (string, error) {
	b := s.book
	name := channelFor(id).manual
	if b == nil || b.choose == nil || name == "" {
		return "", unavailable
	}
	p, e := b.choose(id)
	if e != nil || p == "" {
		return "", e
	}
	if id == "codex" {
		p = chosenCodex(p)
		if p == "" {
			return "", errors.New("请选择可信的 Codex CLI 或其 npm 入口")
		}
	} else if id == "zcode" {
		if !regularProgram(p) || !zLayout(p) {
			return "", errors.New("请选择 ZCode.exe 或独立包 bin/zcode.mjs")
		}
	} else if entry := nodeEntry(strings.TrimSuffix(name, ".exe"), p); entry != "" {
		p = entry
	} else if !regularProgram(p) || !strings.EqualFold(filepath.Base(p), name) {
		return "", errors.New("请指定独立 CLI " + name)
	}
	b.mu.Lock()
	defer b.mu.Unlock()
	previous := b.paths[id]
	b.paths[id] = p
	if e = os.WriteFile(b.file, encode(b.paths), 0600); e != nil {
		b.paths[id] = previous
		return "", e
	}
	return p, nil
}
func (s *Service) DesktopPresent(id string) bool {
	name := map[string]string{"agy": "Antigravity", "zcode": "ZCode"}[id]
	if name == "" {
		return false
	}
	for _, base := range []string{filepath.Join(os.Getenv("LOCALAPPDATA"), "Programs"), os.Getenv("ProgramFiles")} {
		if regularProgram(filepath.Join(base, name, name+".exe")) {
			return true
		}
	}
	return false
}
func (n nativeProgram) Inspect(ctx context.Context, i agent.Installation) agent.Installation {
	if n.inspect != nil {
		probe := ctx
		if i.Agent == "opencode" || i.Agent == "opencode-acp" {
			var cancel context.CancelFunc
			probe, cancel = context.WithTimeout(ctx, 15*time.Second)
			defer cancel()
		}
		ready := discoverModels(ctx, n.inspect(probe, i))
		if ready.Usable() {
			ready.Features.Permission = ready.Features.Permission || channelFor(i.Agent).inspectPermission
			configureAccess(&ready)
			if ready.Features.Permission {
				ready.Tools = "原生执行权限 · 在来源会话确认授权"
			}
			if ready.Agent == "opencode" {
				ready.Features.Permission = false
				ready.Tools = "Run 通道无法转发授权，请使用 OpenCode ACP 完成交互"
			}
		}
		return ready
	}
	i.Reason = "已定位程序，暂未核验协议与工具权限"
	return i
}
func (s *Service) HandoffTargets(id string) ([]agent.Installation, error) {
	s.mu.Lock()
	_, err := s.handoffLocked(id)
	if err != nil {
		s.mu.Unlock()
		return nil, err
	}
	from := s.sessions[id].Installation.Agent
	pref, e := s.preferences()
	s.mu.Unlock()
	if e != nil {
		return nil, e
	}
	return eligiblePrograms(pref, s.catalog.Preferred(func(id string) bool {
		return id != from
	})), nil
}

func (s *Service) WorkerPrograms() ([]agent.Installation, error) {
	return s.workerPrograms(func(string) bool { return true })
}

func (s *Service) workerPrograms(include func(string) bool) ([]agent.Installation, error) {
	return s.conversationPrograms(func(id string) bool { return channelFor(id).bot.worker && include(id) })
}

// Chat-only adapters are not candidates for delegation.
func (s *Service) ConversationPrograms() ([]agent.Installation, error) {
	return s.conversationPrograms(func(string) bool { return true })
}
func (s *Service) conversationPrograms(include func(string) bool) ([]agent.Installation, error) {
	if s.catalog == nil {
		return nil, unavailable
	}
	pref, e := s.Preferences()
	if e != nil {
		return nil, e
	}
	return eligiblePrograms(pref, s.catalog.Preferred(func(id string) bool {
		return external(id) && include(id) && !pref.Products[productID(id)].Disconnected
	})), nil
}

func eligiblePrograms(pref AgentPreferences, list []agent.Installation) []agent.Installation {
	return slices.DeleteFunc(list, func(i agent.Installation) bool {
		product := productID(i.Agent)
		return !i.Usable() || pref.Products[product].Disconnected || product == "opencode" && pref.OpenModel == "" && len(i.Models) == 0 && len(pref.Products[product].Extra) == 0
	})
}
