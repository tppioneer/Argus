// Package performance collects local numeric diagnostics. OS identities never
// cross the boundary into the JSON schema.
package performance

import (
	"crypto/rand"
	"math"
	"runtime/metrics"
	"time"

	"argus.local/desktop/internal/product"
)

type Role string

const (
	Host     Role = "argus"
	Browser  Role = "webview-browser"
	Renderer Role = "webview-renderer"
	GPU      Role = "webview-gpu"
	Other    Role = "webview-other"
	Agent    Role = "agent"
	MCP      Role = "mcp"
)

var roles = []Role{Host, Browser, Renderer, GPU, Other, Agent, MCP}

type Activity struct {
	ActiveSessions, Running, Queued, Bots, Assistants int
}

type Counters struct {
	PrivateBytes, WorkingSet uint64
	CPUPercent               *float64
	Handles, Threads         uint64
}
type Group struct {
	Role                   Role
	Count, Started, Exited int
	Counters
}
type Detail struct {
	Role   Role
	Number int
	Counters
}
type Heap struct {
	AllocatedBytes, LiveAfterGCBytes, GCCycles, Goroutines uint64
}
type Sample struct {
	Page                 *Page           `json:",omitempty"`
	System               *SystemMemory   `json:",omitempty"`
	WebViewGPU           *GraphicsMemory `json:",omitempty"`
	UTC                  time.Time
	Version, Run, Event  string
	UptimeMS, IntervalMS int64
	Window               string
	Activity             *Activity
	Go                   Heap
	Groups               []Group
	Processes            []Detail `json:",omitempty"`
}

func heapStats() Heap {
	data := []metrics.Sample{
		{Name: "/memory/classes/heap/objects:bytes"},
		{Name: "/gc/heap/live:bytes"},
		{Name: "/gc/cycles/total:gc-cycles"},
		{Name: "/sched/goroutines:goroutines"},
	}
	metrics.Read(data)
	return Heap{data[0].Value.Uint64(), data[1].Value.Uint64(), data[2].Value.Uint64(), data[3].Value.Uint64()}
}

type identity struct {
	pid     uint32
	created int64
}
type process struct {
	key      identity
	role     Role
	ticks    int64 // 100 ns, kernel + user
	number   int
	counters Counters
}

type sampler struct {
	start, last time.Time
	run         string
	next        int
	previous    map[identity]process
	cores       int
}

func newSampler(cores int) *sampler {
	return &sampler{start: time.Now(), run: rand.Text(), cores: cores}
}

func (s *sampler) sample(now time.Time, event, window string, load *Activity, list []process, detailed bool) Sample {
	row := Sample{UTC: now.UTC(), Version: product.Version, Run: s.run, Event: event, Window: window,
		UptimeMS: now.Sub(s.start).Milliseconds(), Activity: load, Go: heapStats()}
	elapsed := now.Sub(s.last)
	if !s.last.IsZero() {
		row.IntervalMS = elapsed.Milliseconds()
	}
	s.last = now
	if list == nil {
		// Do not turn an unavailable snapshot into mass exits or measure CPU across a gap.
		s.previous = nil
		return row
	}
	current := make(map[identity]process, len(list))
	groups := make(map[Role]*Group, len(roles))
	for _, r := range roles {
		groups[r] = &Group{Role: r, Counters: Counters{CPUPercent: new(float64)}}
	}
	for _, p := range list {
		g := groups[p.role]
		prev, ok := s.previous[p.key]
		if ok {
			p.number = prev.number
			if elapsed > 0 && p.ticks >= prev.ticks && s.cores > 0 {
				pct := float64(p.ticks-prev.ticks) * 10000 / float64(elapsed) / float64(s.cores)
				p.counters.CPUPercent = &pct
			}
		} else {
			s.next++
			p.number = s.next
			g.Started++
		}
		current[p.key] = p
		c := p.counters
		g.Count++
		g.PrivateBytes += c.PrivateBytes
		g.WorkingSet += c.WorkingSet
		g.Threads += c.Threads
		g.Handles += c.Handles
		if c.CPUPercent == nil {
			g.CPUPercent = nil
		} else if g.CPUPercent != nil {
			*g.CPUPercent += *c.CPUPercent
		}
		if detailed {
			row.Processes = append(row.Processes, Detail{p.role, p.number, c})
		}
	}
	for k, p := range s.previous {
		if _, ok := current[k]; !ok {
			groups[p.role].Exited++
		}
	}
	s.previous = current
	for _, r := range roles {
		g := groups[r]
		if g.CPUPercent != nil {
			*g.CPUPercent = math.Round(*g.CPUPercent*1000) / 1000
		}
		row.Groups = append(row.Groups, *g)
	}
	return row
}
