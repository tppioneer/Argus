// Package agent defines the desktop's shared installation and capability contract.
// Adapters translate their own protocol, never the view.
package agent

import (
	"context"
	"os"
	"sync"
	"time"
)

type Features struct {
	ComposerPredictions                                                                            bool `json:",omitempty"`
	ReviewInput                                                                                    bool `json:",omitempty"`
	CompactInput                                                                                   bool `json:",omitempty"`
	SkillInput                                                                                     bool `json:",omitempty"`
	MentionInput                                                                                   bool `json:",omitempty"`
	Effort                                                                                         bool `json:",omitempty"`
	SessionAccess                                                                                  bool `json:",omitempty"`
	WorkerTools                                                                                    bool `json:",omitempty"`
	NativeProjects                                                                                 bool `json:",omitempty"`
	BotProjects, MoveProject                                                                       bool `json:",omitempty"`
	Worktree                                                                                       bool `json:",omitempty"`
	ModelSwitch                                                                                    bool `json:",omitempty"`
	Image                                                                                          bool `json:",omitempty"`
	ProjectRead, Propose, Apply, Verify, Permission                                                bool
	Text, Stream, Queue, Steer, Interrupt, Resume, Pagination, Questions, ReadOnly, StructuredEdit bool
}

// Durations and stages only. Never expose raw configuration or RPC errors.
type ModelProbe struct {
	Config, List              string
	ConfigMs, ListMs, TotalMs int64
	Cached                    bool
}
type Installation struct {
	MissingModel bool        `json:",omitempty"`
	ModelProbe   *ModelProbe `json:",omitempty"`
	NativeEffort string      `json:",omitempty"`

	SupportsVariant bool                `json:",omitempty"`
	ContextWindows  map[string]int64    `json:",omitempty"`
	Reasoning       map[string][]string `json:",omitempty"`
	AccessModes     []string            `json:",omitempty"`
	AccessIssue     string              `json:",omitempty"`
	// A native session can have a different catalog than a newly opened one.
	SessionModels bool `json:",omitempty"`
	// Optional diagnostics for adapters that manage an isolated profile.
	// LoginAction is a hint for a copy button, never an executable command.
	SetupStage                              string `json:",omitempty"`
	LoginAction                             string `json:",omitempty"`
	ModelIssue                              string `json:",omitempty"`
	DefaultModel, ModelSource               string
	Models                                  []string
	Protocol, Account, Reply, Tools         string
	Agent, Path, Source, Version, Transport string
	Features                                Features
	// Declared denotes native support that the product may not yet expose.
	DeclaresRename    bool `json:",omitempty"`
	DeclaresQuestions bool
	Reason            string
}
type Adapter interface {
	ID() string
	Discover() []Installation
	Inspect(context.Context, Installation) Installation
}
type entry struct {
	identity os.FileInfo
	info     Installation
	checked  time.Time
}
type Catalog struct {
	probes   sync.Map
	mu       sync.Mutex
	adapters []Adapter
	cache    map[string]entry
}

func New(adapters ...Adapter) *Catalog {
	return &Catalog{adapters: adapters, cache: make(map[string]entry)}
}

// Discovery does not launch processes. Only adapter-discovered paths can be
// inspected. Helpers never take parameters supplied by the WebView.
func (c *Catalog) Discover() []Installation {
	list := []Installation{}
	for _, a := range c.adapters {
		list = append(list, a.Discover()...)
	}
	return list
}
func sameFile(a, b os.FileInfo) bool {
	return a != nil && b != nil && a.Size() == b.Size() && a.ModTime().Equal(b.ModTime()) && os.SameFile(a, b)
}

// Usable describes the minimum conversation contract, not account or model availability.
func (i Installation) Usable() bool {
	return i.Version != "" && i.Reason == "" && i.Features.Text && i.Features.ReadOnly
}

// Recognizes checks a stored binding without running protocol or model probes.
// Some ACP probes open a temporary session, which metadata operations must avoid.
func (c *Catalog) Recognizes(id, path string) bool {
	for _, a := range c.adapters {
		if a.ID() != id {
			continue
		}
		for _, i := range candidates(a, path) {
			if i.Path == path && path != "" {
				return true
			}
		}
	}
	return false
}

func candidates(a Adapter, pinned string) []Installation {
	if old, ok := a.(interface{ WithLegacy() []Installation }); pinned != "" && ok {
		return old.WithLegacy()
	}
	return a.Discover()
}

// Scan keeps source priority within each group. A pinned thread must never
// probe an alternative install, even if the original has disappeared.
func (c *Catalog) Scan(id, pinned string, force bool) []Installation {
	ready := []Installation{}
	var diagnostics []Installation
	for _, a := range c.adapters {
		if a.ID() != id {
			continue
		}
		for _, item := range candidates(a, pinned) {
			if pinned != "" && item.Path != pinned {
				continue
			}
			info := c.inspect(a, item, force)
			if info.Usable() {
				ready = append(ready, info)
			} else {
				diagnostics = append(diagnostics, info)
			}
		}
		break
	}
	return append(ready, diagnostics...)
}

// Preferred returns at most one usable program per eligible transport.
func (c *Catalog) Preferred(include func(string) bool) []Installation {
	result := []Installation{}
	for _, a := range c.adapters {
		if !include(a.ID()) {
			continue
		}
		for _, item := range a.Discover() {
			if info := c.inspect(a, item, false); info.Usable() {
				result = append(result, info)
				break
			}
		}
	}
	return result
}

func (c *Catalog) Inspect(id, path string, force bool) Installation {
	if path != "" {
		// Only a previously discovered executable with the same file identity
		// can skip PATH enumeration. Explicit rescans still rediscover candidates.
		if id == "codex" && !force {
			c.mu.Lock()
			old, ok := c.cache[id+"\x00"+path]
			c.mu.Unlock()
			if ok && old.info.Usable() && old.info.ModelIssue == "" {
				if info, e := os.Stat(path); e == nil && sameFile(old.identity, info) {
					return old.info
				}
			}
		}
		if list := c.Scan(id, path, force); len(list) > 0 {
			return list[0]
		}
	}
	return changed(id, path)
}

func changed(id, path string) Installation {
	return Installation{Agent: id, Path: path, Reason: "安装已变化，请重新检测本机 Agent"}
}

// Only host-discovered candidates reach this helper. Serialize probes for
// the same installation without delaying other products.
func (c *Catalog) inspect(a Adapter, item Installation, force bool) Installation {

	id, path := item.Agent, item.Path
	key := id + "\x00" + path
	lock, _ := c.probes.LoadOrStore(key, &sync.Mutex{})
	m := lock.(*sync.Mutex)
	m.Lock()
	defer m.Unlock()
	before, err := os.Stat(path)
	if err != nil {
		return changed(id, path)
	}
	c.mu.Lock()
	if old, ok := c.cache[key]; !force && ok && sameFile(old.identity, before) && reusable(old) {
		c.mu.Unlock()
		old.info.Source = item.Source
		if trace := old.info.ModelProbe; trace != nil {
			data := *trace
			data.Cached = true
			old.info.ModelProbe = &data
		}
		return old.info
	}
	delete(c.cache, key)
	c.mu.Unlock()
	budget := 15 * time.Second
	if id == "codex" {
		budget += 10 * time.Second
	}
	if id == "opencode" || id == "opencode-acp" {
		budget += 15 * time.Second
	}
	ctx, cancel := context.WithTimeout(context.Background(), budget)
	defer cancel()
	result := a.Inspect(ctx, item)
	// Worktree isolation is supplied by the host for the full controlled edit flow.
	f := &result.Features
	f.Worktree = result.Usable() && f.Propose && f.Apply && f.Verify
	after, _ := os.Stat(path)
	if !sameFile(before, after) {
		return changed(id, path)
	}
	c.mu.Lock()
	c.cache[key] = entry{after, result, time.Now()}
	c.mu.Unlock()
	return result
}

// Invalidate expires a probe when a live session reports a change outside
// the executable, for example an expired login. It never starts a new probe.
func (c *Catalog) Invalidate(i Installation) {
	key := i.Agent + "\x00" + i.Path
	c.mu.Lock()
	defer c.mu.Unlock()
	if old, ok := c.cache[key]; ok && old.info.Version == i.Version {
		delete(c.cache, key)
	}
}

// Restrict carries a method-not-found observation into subsequent connections.
// Never expand a capability or update a replacement executable.
func (c *Catalog) Restrict(i Installation) {
	key := i.Agent + "\x00" + i.Path
	c.mu.Lock()
	defer c.mu.Unlock()
	old, ok := c.cache[key]
	if !ok || old.info.Version != i.Version {
		return
	}
	f := &old.info.Features
	f.Steer = f.Steer && i.Features.Steer
	f.Interrupt = f.Interrupt && i.Features.Interrupt
	f.Resume = f.Resume && i.Features.Resume
	f.Pagination = f.Pagination && i.Features.Pagination && f.Resume
	c.cache[key] = old
}

func reusable(old entry) bool {
	if old.info.Agent == "codex" && old.info.ModelIssue != "" {
		return time.Since(old.checked) < 2*time.Second
	}
	return old.info.Reason == "" && old.info.ModelIssue == "" || time.Since(old.checked) < 10*time.Second
}

// Supply only declarations from the very same CLI to the next admitted turn.
// No subprocess, settings change, or modification of an in-flight request.
func (c *Catalog) RefreshEfforts(i *Installation) {
	if i.Agent != "codex" || !i.Features.Effort {
		return
	}
	c.mu.Lock()
	defer c.mu.Unlock()
	entry, ok := c.cache[i.Agent+"\x00"+i.Path]
	next := entry.info
	if ok && next.Version == i.Version && next.Protocol == i.Protocol && next.Usable() && next.Features.Effort && next.ModelIssue == "" && next.ModelSource == "Codex model/list" {
		i.Reasoning = next.Reasoning
		i.NativeEffort = next.NativeEffort
	}
}
