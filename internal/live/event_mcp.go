package live

import (
	"bytes"
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"strings"
	"time"
)

type SourceTool struct{ Target, Server, Source, Agent string }

func (s *Service) SourceServices() ([]SourceTool, error) {
	ts, err := s.ListToolTargets("")
	if err != nil {
		return nil, err
	}
	out := []SourceTool{}
	for _, t := range ts {
		for _, v := range botSourcesFor(t) {
			out = append(out, SourceTool{t.ID, v.Server, v.Source, t.Agent})
		}
	}
	return out, nil
}
func (s *Service) resolveSource(x SourceTool) (botSource, error) {
	ts, e := s.ListToolTargets("")
	if e != nil {
		return botSource{}, e
	}
	for _, t := range ts {
		if t.ID == x.Target && t.Agent == x.Agent {
			v, ok := botSourcesFor(t)[x.Server]
			if ok && v.Source == x.Source {
				return v, nil
			}
		}
	}
	return botSource{}, toolChanged
}
func (s *Service) SourceReadTools(x SourceTool) ([]string, error) {
	v, e := s.resolveSource(x)
	if e != nil {
		return nil, e
	}
	ctx, cancel := context.WithTimeout(context.Background(), 25*time.Second)
	defer cancel()
	peer, e := connectBotSource(ctx, v)
	if e != nil {
		return nil, e
	}
	defer peer.close()
	names := []string{}
	for name := range peer.tools {
		names = append(names, name)
	}
	slices.Sort(names)
	return names, nil
}

type SourceMapping struct {
	Service                                         SourceTool
	Account, Tool, Kind, Params, Rows, Next, Cursor string
	Fields                                          map[string]string
	Interval                                        int
}
type MappedPreview struct {
	ID   string
	Rows []sourceEvent
	More bool
}
type pendingSource struct {
	v     EventSource
	until time.Time
}

func field(data any, path string) any {
	if path == "" {
		return nil
	}
	for _, part := range strings.Split(path, ".") {
		switch o := data.(type) {
		case object:
			data = o[part]
		case map[string]any:
			data = o[part]
		default:
			return nil
		}
	}
	return data
}
func scalar(v any) string {
	switch n := v.(type) {
	case string:
		return n
	case json.Number:
		return n.String()
	case float64:
		return fmt.Sprint(n)
	}
	return ""
}
func mapPage(cfg SourceMapping, raw json.RawMessage) ([]sourceEvent, string, error) {
	var body any
	decoder := json.NewDecoder(bytes.NewReader(raw))
	decoder.UseNumber()
	if decoder.Decode(&body) != nil {
		return nil, "", stale
	}
	list := body
	if cfg.Rows != "" {
		list = field(body, cfg.Rows)
	}
	rows, ok := list.([]any)
	if !ok || len(rows) > 500 {
		return nil, "", errors.New("请核对列表路径或分页大小")
	}
	out := make([]sourceEvent, 0, len(rows))
	for _, row := range rows {
		get := func(k string) string { return scalar(field(row, cfg.Fields[k])) }
		e := sourceEvent{ID: get("id"), Revision: get("revision"), Resource: get("resource"), Type: cfg.Kind, Summary: get("summary"), Status: get("status"), Assignee: get("assignee"), Actor: get("actor"), Thread: get("thread"), OccurredAt: get("time"), Repo: get("repo"), Head: get("sha"), Branch: get("branch"), Target: get("target"), Parent: get("parent")}
		e.Reference = get("reference")
		if cfg.Kind == "review" && cfg.Fields["kind"] != "" {
			switch kind := get("kind"); kind {
			case "mr", "review", "check":
				e.Type = kind
			default:
				return nil, "", stale
			}
		}
		if ref := get("mr"); ref != "" {
			e.Evidence = []string{ref}
		}
		if e.Resource == "" || e.ID == "" || e.Revision == "" {
			return nil, "", errors.New("请核对事件、资源及修订字段")
		}
		out = append(out, e)
	}
	return out, scalar(field(body, cfg.Next)), nil
}

func (s *Service) readPage(parent context.Context, cfg SourceMapping, cursor, pin string) ([]sourceEvent, string, string, error) {
	ctx, cancel := context.WithTimeout(parent, 40*time.Second)
	defer cancel()
	v, e := s.resolveSource(cfg.Service)
	if e != nil || !v.permits(cfg.Tool) {
		return nil, "", "", toolChanged
	}
	var args object
	dec := json.NewDecoder(strings.NewReader(cfg.Params))
	dec.UseNumber()
	if dec.Decode(&args) != nil || args == nil {
		return nil, "", "", stale
	}
	if cursor != "" && cfg.Cursor != "" {
		args[cfg.Cursor] = cursor
	}
	peer, e := connectBotSource(ctx, v)
	if e != nil {
		return nil, "", "", unavailable
	}
	defer peer.close()
	spec := peer.tools[cfg.Tool]
	fingerprint := digest(encode([]any{spec, v.config}))
	if spec == nil || pin != "" && fingerprint != pin {
		return nil, "", "", toolChanged
	}
	var result struct {
		IsError           bool
		StructuredContent json.RawMessage
		Content           []struct{ Type, Text string }
	}
	if peer.call("tools/call", object{"name": cfg.Tool, "arguments": args}, &result) != nil || result.IsError {
		return nil, "", "", unavailable
	}
	raw := result.StructuredContent
	if len(raw) == 0 && len(result.Content) == 1 && result.Content[0].Type == "text" {
		raw = json.RawMessage(result.Content[0].Text)
	}
	rows, next, err := mapPage(cfg, raw)
	if err != nil {
		return nil, "", "", toolChanged
	}
	return rows, next, fingerprint, err
}

func (s *Service) PreviewSourceMapping(cfg SourceMapping) (MappedPreview, error) {
	if cfg.Interval < 30 || cfg.Interval > 86400 || cfg.Account == "" || !toolID.MatchString(cfg.Tool) || !toolID.MatchString(cfg.Kind) || len(encode(cfg)) > 16000 || (cfg.Next == "") != (cfg.Cursor == "") {
		return MappedPreview{}, stale
	}
	rows, next, pin, err := s.readPage(context.Background(), cfg, "", "")
	if err != nil {
		return MappedPreview{}, err
	}
	instance := digest(encode(cfg))
	v := EventSource{Instance: instance, Hash: pin, EventManifest: EventManifest{Name: cfg.Service.Server + " · " + cfg.Tool, ID: instance, Account: cfg.Account, Version: "1", Runtime: "mcp", Protocol: 1, Permissions: []string{cfg.Tool}, Events: []string{cfg.Kind}}, Mapping: &cfg}
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed {
		return MappedPreview{}, unavailable
	}
	if s.mappingPreviews == nil {
		s.mappingPreviews = map[string]pendingSource{}
	}
	for k, m := range s.mappingPreviews {
		if time.Now().After(m.until) {
			delete(s.mappingPreviews, k)
		}
	}
	id := uid()
	s.mappingPreviews[id] = pendingSource{v, time.Now().Add(5 * time.Minute)}
	return MappedPreview{id, rows[:min(3, len(rows))], next != ""}, nil
}
func (s *Service) ConfirmSourceMapping(id string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	m, ok := s.mappingPreviews[id]
	delete(s.mappingPreviews, id)
	if s.closed || !ok || time.Now().After(m.until) {
		return stale
	}
	v := m.v
	old, e := loadEventSource(s.db, v.Instance)
	if e != nil && e != sql.ErrNoRows {
		return e
	}
	if old.Enabled {
		return errors.New("同一采集规则已启用，请复用该来源")
	}
	v.Revision = old.Revision + 1
	_, e = s.db.Exec("INSERT INTO event_sources VALUES(?,?,?,0,0) ON CONFLICT(id) DO UPDATE SET manifest=excluded.manifest,revision=excluded.revision,removed=0", v.Instance, v.Revision, string(encode(v)))
	return e
}

func (s *Service) pollMCP(ctx context.Context, v EventSource, p *sourceProcess) {
	if v.Mapping == nil {
		return
	}
	cfg := *v.Mapping
	prod := producer{v.Instance, v.Account, v.Hash}
	delay := time.Duration(cfg.Interval) * time.Second
	wait := delay
	pages := 0
	for ctx.Err() == nil {
		cursor, err := prod.cursor(s.db)
		if err != nil {
			return
		}
		rows, next, _, err := s.readPage(ctx, cfg, cursor, v.Hash)
		s.mu.Lock()
		if ctx.Err() != nil || s.closed || s.producers[v.Instance] != p {
			s.mu.Unlock()
			return
		}
		if err == nil {
			_, err = prod.accept(s.db, rows, []string{"observe"}, cursor, next)
		}
		if err != nil {
			p.health = "查询失败 · 将退避重试"
			if errors.Is(err, toolChanged) || errors.Is(err, stale) {
				p.health = "映射或工具变化 · 请停用后重新核对"
				s.mu.Unlock()
				<-ctx.Done()
				return
			}
			wait = min(4*delay, max(delay, wait*2))
		} else {
			if len(rows) > 0 {
				s.wake()
			}
			p.health = fmt.Sprintf("观察中 · %s · 本页 %d 项", time.Now().Format("15:04:05"), len(rows))
			wait = delay
			if next != "" && next != cursor && len(rows) > 0 && pages < 20 {
				pages++
				wait = time.Second
			} else {
				pages = 0
			}
		}
		s.mu.Unlock()
		select {
		case <-ctx.Done():
			return
		case <-time.After(wait):
		}
	}
}
