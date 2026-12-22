package live

import (
	"argus.local/desktop/internal/agent"
	"context"
	"encoding/json"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"slices"
	"strings"
	"sync"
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
	s.catalog = agent.New(codexAdapter{paths: paths, book: b}, openAdapter{},
		nativeProgram{b, "opencode-acp", "opencode", "ACP", inspectOpenACP},
		nativeProgram{b, "dsh", "dsh", "ACP", inspectDSH},
		nativeProgram{b, "agy", "agy", "ACP", inspectAgy},
		nativeProgram{b, "zcode", "zcode", "ZCode Protocol", inspectZ})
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
	name := map[string]string{"codex": "codex.exe", "opencode-acp": "opencode.exe", "agy": "agy.exe", "dsh": "dsh.exe", "zcode": "zcode.mjs"}[id]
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
			return "", errors.New("未找到原生 codex.exe，请选择可信的 Codex CLI 或其 npm 入口")
		}
	} else if !regularProgram(p) || !strings.EqualFold(filepath.Base(p), name) || id == "zcode" && !zLayout(p) {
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
func (n nativeProgram) Discover() []agent.Installation {
	n.book.mu.Lock()
	manual := n.book.paths[n.id]
	n.book.mu.Unlock()
	name := n.name
	if runtime.GOOS == "windows" {
		name += ".exe"
	}
	if n.id == "zcode" {
		name = "zcode.mjs"
	}
	path, _ := exec.LookPath(name)
	candidates := []string{manual, path, filepath.Join(os.Getenv("LOCALAPPDATA"), n.name, "bin", name)}
	if n.id == "opencode-acp" {
		for _, i := range (openAdapter{}).Discover() {
			candidates = append(candidates, i.Path)
		}
	}
	if n.id == "zcode" {
		for _, d := range filepath.SplitList(os.Getenv("PATH")) {
			candidates = append(candidates, filepath.Join(d, name))
		}
	}
	var found []agent.Installation
	for j, p := range candidates {
		if !regularProgram(p) || !strings.EqualFold(filepath.Base(p), name) || slices.ContainsFunc(found, func(x agent.Installation) bool { return x.Path == p }) {
			continue
		}
		if n.id == "zcode" && !zLayout(p) {
			continue
		}
		src := "本机"
		if j == 0 {
			src = "手动指定"
		} else if j == 1 {
			src = "PATH"
		}
		found = append(found, agent.Installation{Path: p, Agent: n.id, Source: src, Transport: n.transport})
	}
	if n.id == "dsh" {
		found = append(findDSH(), found...)
	}
	return found
}
func (n nativeProgram) Inspect(ctx context.Context, i agent.Installation) agent.Installation {
	if n.inspect != nil {
		return n.inspect(ctx, i)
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
	var out []agent.Installation
	for _, item := range s.DiscoverAgents() {
		if item.Agent == from || strings.HasPrefix(item.Agent, "opencode") && pref.OpenModel == "" {
			continue
		}
		info := s.catalog.Inspect(item.Agent, item.Path, false)
		if info.Features.Text && info.Features.ReadOnly && info.Reason == "" {
			out = append(out, info)
		}
	}
	return out, nil
}

func (s *Service) WorkerPrograms() ([]agent.Installation, error) {
	if s.catalog == nil {
		return nil, unavailable
	}
	pref, e := s.Preferences()
	if e != nil {
		return nil, e
	}
	var found = []agent.Installation{}
	for _, i := range s.catalog.Discover() {
		if !external(i.Agent) || strings.HasPrefix(i.Agent, "opencode") && pref.OpenModel == "" {
			continue
		}
		info := s.catalog.Inspect(i.Agent, i.Path, false)
		if info.Features.ReadOnly && info.Features.Text && info.Reason == "" {
			found = append(found, info)
		}
	}
	return found, nil
}
