package live

import (
	"context"
	"errors"
	"path/filepath"
	"slices"
	"sort"
	"strings"
	"time"
)

type DiscoverRequest struct {
	Agents          []string
	Project, Folder string
}
type ApplyRequest struct {
	Scan, Project, Folder string
	Tokens                []string
	Auto                  bool
}

func (s *Service) startCatalog() (context.Context, func(), error) {
	s.scanLock.Lock()
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		s.scanLock.Unlock()
		return nil, nil, unavailable
	}
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Minute)
	s.scanning = cancel
	s.wg.Add(1)
	return ctx, func() {
		cancel()
		s.mu.Lock()
		s.scanning = nil
		s.mu.Unlock()
		s.scanLock.Unlock()
		s.wg.Done()
	}, nil
}
func projectKey(p Project) string {
	return digest([]byte(p.key))
}
func parseActivity(stamp string) int64 {
	for _, format := range []string{time.RFC3339Nano, "2006-01-02 15:04"} {
		if t, e := time.ParseInLocation(format, stamp, time.Local); e == nil {
			return t.UnixMilli()
		}
	}
	return 0
}
func (b catalogBatch) collect(raw []nativeRow, scope []Project, ag string) {
	known := map[string]Project{}
	seen := map[string]bool{}
	for _, r := range raw {
		dir := filepath.Clean(strings.TrimPrefix(r.project.Directory, `\\?\`))
		if !localPath(dir) || filepath.Dir(dir) == dir || r.namespace == "" {
			continue
		}
		p, ok := known[dir]
		if !ok {
			if p, ok = projectFor(scope, dir); !ok {
				p = Project{Directory: dir, key: identity(dir), Name: filepath.Base(dir)}
			}
			known[dir] = p
		}
		if p.key == "" {
			continue
		}
		src := sourceScope{
			SubscriptionSource: SubscriptionSource{Origin: r.origin.Key},
			Program:            r.info.Path,
			Namespace:          r.namespace,
			Profile:            r.profile,
		}
		src.Agent = ag
		src.Label = r.origin.Name
		src.Kind = "native"
		if src.Origin == "" {
			src.Label = "按目录归组"
			src.Kind = "directory"
		}
		if src.Origin == "unassigned" {
			src.Kind = "unassigned"
		}
		src.Token = digest(encode([]string{projectKey(p), ag, src.Program, r.namespace, r.profile, src.Origin}))
		g := b.groups[src.Token]
		if g == nil {
			g = &catalogGroup{p: p, source: src}
			b.groups[src.Token] = g
		}
		id := indexKey(ag, r.namespace, r.thread)
		if r.thread == "" || seen[id] {
			continue
		}
		seen[id] = true
		title := strings.TrimSpace(r.title)
		if title == "" {
			title = "未命名会话"
		}
		t := []rune(title)
		g.rows = append(g.rows, indexRecord{IndexItem: IndexItem{SourceArchived: r.archived, SourceActive: r.archiveKnown && !r.archived, ID: id, Agent: ag, Title: string(t[:min(120, len(t))]), Label: src.Label, Kind: src.Kind, Updated: parseActivity(r.updated)}, Thread: r.thread, Source: src.Token, Namespace: r.namespace, Profile: r.profile, Program: r.info.Path, OriginID: r.sourceID})
		g.source.Count++
	}
}

// Scan each installation once per cycle, irrespective of the number of projects.
// No native project path supplied by the renderer is passed to a process.
func (s *Service) scanCatalog(ctx context.Context, agents []string, scope []Project, prefs AgentPreferences, refresh bool) (catalogBatch, map[string]string) {
	b := catalogBatch{started: time.Now().UnixNano(), groups: map[string]*catalogGroup{}}
	issues := map[string]string{}
	wanted := map[string]bool{}
	for _, ag := range agents {
		if channelFor(ag).history != nil {
			wanted[ag] = true
		}
	}
	type answer struct {
		agent string
		rows  []nativeRow
		err   error
	}
	results := make(chan answer, len(wanted))
	for ag := range wanted {
		go func() {
			if prefs.Products[nativeProduct(ag)].Disconnected {
				results <- answer{ag, nil, errors.New("已断开接入")}
				return
			}
			child, cancel := context.WithTimeout(ctx, 50*time.Second)
			defer cancel()
			rows, e := s.readCatalog(child, ag, refresh)
			results <- answer{ag, rows, e}
		}()
	}
	for range wanted {
		a := <-results
		if a.err != nil {
			issues[a.agent] = a.agent + " · " + a.err.Error()
			continue
		}
		if !refresh {
			a.rows = slices.DeleteFunc(a.rows, func(r nativeRow) bool { return r.archived })
		}
		grouped, e := s.groupedThreads()
		if e != nil {
			issues[a.agent] = "无法核对子会话收纳记录"
			continue
		}
		a.rows = slices.DeleteFunc(a.rows, func(r nativeRow) bool { return grouped[nativeProduct(a.agent)+"/"+r.thread] })
		b.collect(a.rows, scope, a.agent)
	}
	b.at = time.Now()
	return b, issues
}
func (s *Service) DiscoverSync(req DiscoverRequest) (CatalogPreview, error) {
	var out CatalogPreview
	ctx, done, e := s.startCatalog()
	if e != nil {
		return out, e
	}
	defer done()
	s.mu.Lock()
	prefs, e := s.preferences()
	scope := append([]Project{}, s.projects...)
	local := s.pendingProject
	revision := s.projectRevision
	s.mu.Unlock()
	if e != nil {
		return out, e
	}
	if req.Folder != "" && req.Folder != local.ID {
		return out, stale
	}
	cfg, e := loadSubscriptions(s.db)
	if e != nil {
		return out, e
	}
	b, issues := s.scanCatalog(ctx, req.Agents, scope, prefs, false)
	for _, issue := range issues {
		out.Issues = append(out.Issues, issue)
	}
	byDir := map[string]*CatalogProject{}
	for k, g := range b.groups {
		p := g.p
		if req.Project != "" && req.Project != p.ID || req.Folder != "" && (local.key != p.key || !samePath(local.Directory, p.Directory)) {
			delete(b.groups, k)
			continue
		}
		for _, src := range cfg[p.ID].Sources {
			if src.Token == k {
				g.source.Selected = true
			}
		}
		key := projectKey(p)
		d := byDir[key]
		if d == nil {
			d = &CatalogProject{ID: p.ID, Name: p.Name, Directory: p.Directory, Auto: true}
			if c, ok := cfg[p.ID]; ok {
				d.Auto = c.Auto
			}
			byDir[key] = d
		}
		d.Sources = append(d.Sources, g.source.SubscriptionSource)
		for _, r := range g.rows {
			d.Updated = max(d.Updated, r.Updated)
		}
	}
	for _, d := range byDir {
		sort.Slice(d.Sources, func(i, j int) bool {
			a, b := d.Sources[i], d.Sources[j]
			if a.Agent == b.Agent {
				return a.Label < b.Label
			}
			return a.Agent < b.Agent
		})
		out.Projects = append(out.Projects, *d)
	}
	sort.Slice(out.Projects, func(i, j int) bool {
		a, b := out.Projects[i], out.Projects[j]
		if a.Updated == b.Updated {
			return a.Name < b.Name
		}
		return a.Updated > b.Updated
	})
	s.mu.Lock()
	defer s.mu.Unlock()
	if revision != s.projectRevision {
		return out, stale
	}
	if s.scans == nil {
		s.scans = map[string]catalogBatch{}
	}
	for k, v := range s.scans {
		if time.Since(v.at) > 10*time.Minute || len(s.scans) > 2 {
			delete(s.scans, k)
		}
	}
	out.Scan = uid()
	s.scans[out.Scan] = b
	return out, nil
}

func (s *Service) ApplySync(req ApplyRequest) (string, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	b, ok := s.scans[req.Scan]
	if !ok || time.Since(b.at) > 10*time.Minute {
		return "", errors.New("请重新查找项目")
	}
	prefs, e := s.preferences()
	if e != nil {
		return "", e
	}
	saved, e := loadSubscriptions(s.db)
	if e != nil {
		return "", e
	}
	plans := []*catalogPlan{}
	byDir := map[string]*catalogPlan{}
	ensure := func(p Project) *catalogPlan {
		key := projectKey(p)
		plan := byDir[key]
		if plan == nil {
			plan = &catalogPlan{started: b.started, p: p, cfg: subscription{Revision: uid(), Auto: req.Auto, Updated: time.Now().UnixMilli()}}
			if req.Project == "" {
				if prev, ok := saved[p.ID]; ok {
					plan.cfg.Sources = prev.Sources
					plan.cfg.Auto = prev.Auto
				}
			}
			plans = append(plans, plan)
			byDir[key] = plan
		}
		return plan
	}
	if req.Project != "" {
		for _, p := range s.projects {
			if p.ID == req.Project {
				ensure(p)
			}
		}
	}
	used := map[string]bool{}
	for _, k := range req.Tokens {
		g := b.groups[k]
		if g == nil || prefs.Products[nativeProduct(g.source.Agent)].Disconnected || req.Project != "" && g.p.ID != req.Project {
			return "", stale
		}
		if used[k] {
			continue
		}
		used[k] = true
		plan := ensure(g.p)
		src := g.source
		src.Selected = true
		exists := false
		for _, v := range plan.cfg.Sources {
			if v.Token == k {
				exists = true
			}
		}
		if !exists {
			plan.cfg.Sources = append(plan.cfg.Sources, src)
		}
		plan.rows = append(plan.rows, g.rows...)
	}
	if len(plans) == 0 {
		return "", stale
	}
	if req.Folder != "" && (s.pendingProject.ID != req.Folder || len(plans) != 1 || s.pendingProject.key != plans[0].p.key) {
		return "", stale
	}
	// Keep unavailable sources unless they are explicitly removed by managing a known scope.
	if req.Project != "" {
		for _, old := range saved[req.Project].Sources {
			if b.groups[old.Token] == nil {
				plans[0].cfg.Sources = append(plans[0].cfg.Sources, old)
			}
		}
	}
	for _, plan := range plans {
		if len(plan.cfg.Sources) == 0 {
			plan.cfg.Auto = false
		}
	}
	if e = s.persistPlans(plans, prefs, true); e != nil {
		return "", e
	}
	delete(s.scans, req.Scan)
	if req.Folder != "" {
		s.pendingProject = Project{}
	}
	return plans[0].p.ID, nil
}
