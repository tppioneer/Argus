package live

import (
	"errors"
	"time"
)

// A single scan serves every due project. The saved revision, namespace and
// project identity are checked again after I/O, before touching the index.
func (s *Service) RefreshSubscriptions(project string, manual bool) error {
	ctx, done, e := s.startCatalog()
	if e != nil {
		return e
	}
	defer done()
	s.mu.Lock()
	prefs, e := s.preferences()
	scope := append([]Project{}, s.projects...)
	s.mu.Unlock()
	if e != nil {
		return e
	}
	cfg, e := loadSubscriptions(s.db)
	if e != nil {
		return e
	}
	var agents []string
	due := map[string]Project{}
	for _, p := range scope {
		if project != "" && p.ID != project || p.Hidden || !p.Available || p.key == "" {
			continue
		}
		c, ok := cfg[p.ID]
		if ok {
			if !manual && !c.Auto {
				continue
			}
			for _, v := range c.Sources {
				agents = append(agents, v.Agent)
			}
		} else if prefs.CodexSync[p.ID].Scope != "" {
			agents = append(agents, "codex")
		} else {
			continue
		}
		due[p.ID] = p
	}
	if len(agents) == 0 {
		return nil
	}
	b, issues := s.scanCatalog(ctx, agents, scope, prefs, true)
	s.mu.Lock()
	defer s.mu.Unlock()
	next, e := s.preferences()
	if e != nil {
		return e
	}
	latest, e := loadSubscriptions(s.db)
	if e != nil {
		return e
	}
	var plans []*catalogPlan
	var pending error
	for _, p := range s.projects {
		prior, ok := due[p.ID]
		if !ok || p.Hidden || prior.key != p.key || identity(p.Directory) != p.key || cfg[p.ID].Revision != latest[p.ID].Revision {
			continue
		}
		c, exists := latest[p.ID]
		if !exists {
			legacy := next.CodexSync[p.ID]
			if legacy.Scope == "" || legacy != prefs.CodexSync[p.ID] {
				continue
			}
			for _, g := range b.groups {
				v := g.source
				if p.ID != g.p.ID || v.Agent != "codex" || legacy.Source != "" && legacy.Source != v.Origin {
					continue
				}
				if legacy.Scope != digest(encode([]string{p.ID, p.key, v.Program, v.Namespace, v.Profile})) {
					continue
				}
				v.Selected = true
				c.Sources = append(c.Sources, v)
			}
			if len(c.Sources) == 0 {
				pending = errors.New("原 Codex 同步来源待核对，请在项目中管理同步来源")
				continue
			}
			c.Auto = true
		}
		c.Revision = uid()
		c.Issues = nil
		plan := &catalogPlan{started: b.started, p: p}
		anyOK := false
		warned := map[string]bool{}
		for i, v := range c.Sources {
			group := b.groups[v.Token]
			if group == nil || group.p.ID != p.ID || next.Products[nativeProduct(v.Agent)].Disconnected {
				if !warned[v.Agent] {
					msg := issues[v.Agent]
					if msg == "" {
						msg = v.Agent + " · 本次未列出原来源，已保留原记录"
					}
					c.Issues = append(c.Issues, msg)
					warned[v.Agent] = true
				}
				continue
			}
			anyOK = true
			c.Sources[i] = group.source
			c.Sources[i].Selected = true
			for _, row := range group.rows {
				row.Fresh = exists
				plan.rows = append(plan.rows, row)
			}
		}
		if anyOK {
			c.Updated = time.Now().UnixMilli()
		}
		plan.cfg = c
		plans = append(plans, plan)
	}
	if len(plans) > 0 {
		if e = s.persistPlans(plans, next, false); e != nil {
			return e
		}
	}
	return pending
}
