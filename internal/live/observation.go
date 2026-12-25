package live

import (
	"context"
	"encoding/json"
	"errors"
	"path/filepath"
	"sort"
	"strings"
	"time"
)

// The binding deliberately exposes neither service URLs nor native thread IDs.
type ObservationSource struct {
	Token, Project, Directory, Agent, Label, Status, Snippet string
	Count                                                    int
	Enabled                                                  bool
	Observed                                                 int64
}
type observationScope struct {
	ObservationSource
	namespace, profile string
	threads            map[string]string // native thread -> linked index id
}
type sample struct {
	group, phase, detail string
	at                   int64
}
type samples map[string]sample
type observer struct {
	scope           observationScope
	cancel          context.CancelFunc
	readings        samples
	status, snippet string
	observed        int64
}

func (s *Service) scopes() (map[string]observationScope, error) {
	cfg, e := loadSubscriptions(s.db)
	if e != nil {
		return nil, unavailable
	}
	pref, e := s.preferences()
	if e != nil {
		return nil, unavailable
	}
	projects := map[string]string{}
	sources := map[string]sourceScope{}
	available := map[string]observationScope{}
	for _, p := range s.projects {
		if p.Hidden || !p.Available {
			continue
		}
		for _, src := range cfg[p.ID].Sources {
			ag := nativeProduct(src.Agent)
			if pref.Products[ag].Disconnected || src.Token == "" || !src.Selected {
				continue
			}
			projects[src.Token] = p.ID
			sources[src.Token] = src
			available[src.Token] = observationScope{ObservationSource: ObservationSource{Token: src.Token, Project: p.Name, Directory: p.Directory, Agent: ag, Label: src.Label, Status: "仅同步会话", Observed: cfg[p.ID].Updated}, namespace: src.Namespace, profile: src.Profile, threads: map[string]string{}}
		}
	}
	rows, e := s.db.Query("SELECT DISTINCT i.data,i.project FROM board_members m JOIN session_index i ON m.subject='i/'||i.id")
	if e != nil {
		return nil, unavailable
	}
	defer rows.Close()
	for rows.Next() {
		var raw string
		var project string
		var r indexRecord
		if rows.Scan(&raw, &project) != nil || json.Unmarshal([]byte(raw), &r) != nil {
			return nil, unavailable
		}
		src, ok := sources[r.Source]
		if !ok || projects[r.Source] != project || r.Project != project || r.Agent != src.Agent || r.Program != src.Program || r.Profile != src.Profile || r.Namespace != src.Namespace || r.Thread == "" || indexKey(r.Agent, r.Namespace, r.Thread) != r.ID {
			continue
		}
		available[r.Source].threads[r.Thread] = r.ID
	}
	for k, v := range available {
		if len(v.threads) == 0 {
			delete(available, k)
		}
	}
	return available, rows.Err()
}

// Reject network paths from service replies before any filesystem operation.
// Projection compares normalized local paths without probing arbitrary files.
func observedDirectory(dir, reported string) bool {
	reported = strings.TrimPrefix(reported, `\\?\`)
	return localPath(reported) && strings.EqualFold(filepath.Clean(dir), filepath.Clean(reported))
}

// Revalidate after suspend even before an overdue timer fires.
func (s *Service) expireReadings() {
	now := time.Now().UnixMilli()
	for _, w := range s.observers {
		for id, x := range w.readings {
			if now-x.at >= hookWindow.Milliseconds() {
				delete(w.readings, id)
				s.boardCache.seq = -1
				if len(w.readings) == 0 {
					w.status = "观测已过期 · 等待新状态"
				}
			}
		}
	}
}
func (s *Service) ObservationSources() ([]ObservationSource, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return nil, unavailable
	}
	scopes, err := s.scopes()
	if err != nil {
		return nil, err
	}
	s.expireReadings()
	out := []ObservationSource{}
	for k, v := range scopes {
		row := v.ObservationSource
		row.Count = len(v.threads)
		if w := s.observers[k]; w != nil {
			row.Enabled = true
			row.Status = w.status
			row.Observed = w.observed
			row.Snippet = w.snippet
		}
		out = append(out, row)
	}
	sort.Slice(out, func(i, j int) bool {
		x, y := out[i], out[j]
		if x.Project != y.Project {
			return x.Project < y.Project
		}
		if x.Agent != y.Agent {
			return x.Agent < y.Agent
		}
		return x.Token < y.Token
	})
	return out, nil
}

func (s *Service) stopObserver(token string) {
	if w := s.observers[token]; w != nil {
		delete(s.observers, token)
		w.cancel()
		s.boardCache.seq = -1
	}
}

// Called after committed membership, project or account changes under s.mu.
func (s *Service) reconcileObservers() {
	if len(s.observers) == 0 {
		return
	}
	scopes, err := s.scopes()
	for token, w := range s.observers {
		v, ok := scopes[token]
		if err != nil || !ok || v.Directory != w.scope.Directory || v.profile != w.scope.profile || v.namespace != w.scope.namespace {
			s.stopObserver(token)
			continue
		}
		for thread := range w.readings {
			if v.threads[thread] == "" {
				delete(w.readings, thread)
			}
		}
		w.scope.threads = v.threads
	}
}
func (s *Service) SetObservation(token string, port int, secret string, enabled bool) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return unavailable
	}
	if !enabled {
		s.stopObserver(token)
		return nil
	}
	scopes, e := s.scopes()
	if e != nil {
		return e
	}
	v, ok := scopes[token]
	if !ok {
		return stale
	}
	hook := v.Agent == "agy" || v.Agent == "zcode"
	if !hook && (port < 1 || port > 65535) || len(secret) > 4096 || v.Agent == "dsh" && secret == "" {
		return errors.New("请核对本机端口和授权信息")
	}
	ctx, cancel := context.WithCancel(context.Background())
	w := &observer{scope: v, cancel: cancel, status: "正在核对原端"}
	var feed feedReader
	if hook {
		feed, w.snippet, e = hookFeed(v, func() []string {
			s.mu.Lock()
			defer s.mu.Unlock()
			var ids []string
			if s.observers[token] == w {
				for id := range w.scope.threads {
					ids = append(ids, id)
				}
			}
			return ids
		})
		if e != nil {
			cancel()
			return unavailable
		}
	} else {
		feed = newServiceFeed(v, port, secret)
	}
	if s.observers == nil {
		s.observers = map[string]*observer{}
	}
	s.stopObserver(token)
	s.observers[token] = w
	s.boardCache.seq = -1
	s.wg.Add(1)
	go func() {
		defer s.wg.Done()
		feed(ctx, func(batch samples, status string, stamp int64) {
			s.mu.Lock()
			defer s.mu.Unlock()
			if s.closed || s.observers[token] != w {
				return
			}
			next := samples{}
			for id, x := range batch {
				if w.scope.threads[id] != "" {
					next[id] = x
				}
			}
			w.status = status
			if batch == nil {
				next = nil
			}
			w.readings = next
			if stamp != 0 {
				w.observed = stamp
			}
			s.boardCache.seq = -1
		})
	}()
	return nil
}

type publishSamples func(samples, string, int64)
type feedReader func(context.Context, publishSamples)

func (s *Service) applyObservation(c *BoardCard, r indexRecord, syncTime int64) {
	if c.Source == "index" {
		c.Observed = syncTime
		c.Summary = "仅同步会话 · 尚无执行状态"
	}
	w := s.observers[r.Source]
	if w == nil || w.scope.threads[r.Thread] != r.ID || c.Source == "unavailable" {
		return
	}
	x, ok := w.readings[r.Thread]
	if c.Source == "local" {
		if c.Group == "run" || c.Group == "wait" || c.Queue > 0 || c.Phase == "等待模型" || c.Phase == "待核实" {
			if ok && (x.group == "run" || x.group == "wait") {
				c.Summary = "原端也有活动 · 请核对本端会话"
			}
			return
		}
		if ok && x.at < c.Observed {
			return
		}
	}
	c.Source = "remote"
	c.Request = ""
	c.Since = 0
	c.Group = "other"
	c.Phase = "待核实"
	c.Observed = w.observed
	c.Summary = w.status
	if !ok {
		if w.readings != nil && (len(w.readings) > 0 || w.snippet == "" && w.observed != 0) {
			c.Summary = "原端暂未返回此会话的状态"
		}
		return
	}
	c.Group = x.group
	c.Phase = x.phase
	c.Observed = x.at
	c.Summary = x.detail
}
func sampled(group, phase, detail string) sample {
	return sample{group, phase, detail, time.Now().UnixMilli()}
}
