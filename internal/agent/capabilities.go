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
	ProjectRead, Propose, Apply, Verify, Permission                                                bool
	Text, Stream, Queue, Steer, Interrupt, Resume, Pagination, Questions, ReadOnly, StructuredEdit bool
}
type Installation struct {
	DefaultModel                            string
	Models                                  []string
	Protocol, Account, Reply, Tools         string
	Agent, Path, Source, Version, Transport string
	Features                                Features
	// Declared denotes native support that the product may not yet expose.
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
}
type Catalog struct {
	probe    sync.Mutex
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
func (c *Catalog) Inspect(id, path string, force bool) Installation {
	c.probe.Lock()
	defer c.probe.Unlock()
	for _, a := range c.adapters {
		if a.ID() != id {
			continue
		}
		for _, item := range a.Discover() {
			if item.Path != path {
				continue
			}
			key := id + "\x00" + path
			before, err := os.Stat(path)
			if err != nil {
				break
			}
			c.mu.Lock()
			if old, ok := c.cache[key]; !force && ok && sameFile(old.identity, before) {
				c.mu.Unlock()
				return old.info
			}
			delete(c.cache, key)
			c.mu.Unlock()
			ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
			result := a.Inspect(ctx, item)
			cancel()
			after, _ := os.Stat(path)
			if !sameFile(before, after) {
				break
			}
			if result.Reason == "" {
				c.mu.Lock()
				c.cache[key] = entry{after, result}
				c.mu.Unlock()
			}
			return result
		}
	}
	return Installation{Agent: id, Path: path, Reason: "安装已变化，请重新检测本机 Agent"}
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
