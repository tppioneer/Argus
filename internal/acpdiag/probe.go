package acpdiag

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"time"
)

const Version = "1.0.0"

// Local details are intentionally kept out of the export type.
type Local struct {
	Name, Version, Current string
	Models                 []string
}
type Options struct {
	local    *Local
	Exe      string
	Args     []string
	Active   bool
	SwitchTo string
}

// Only fixed vocabulary and bounded measurements leave this boundary.
// Agent identities, paths, launch parameters and protocol values never enter it.
type Check struct {
	Key     string `json:"key"`
	Status  string `json:"status"`
	Reason  string `json:"reason,omitempty"`
	Elapsed int64  `json:"elapsedMs,omitempty"`
	Count   *int   `json:"count,omitempty"`
}
type Report struct {
	Schema  int     `json:"schema"`
	Tool    string  `json:"toolVersion"`
	Mode    string  `json:"mode"`
	Result  string  `json:"result"`
	Elapsed int64   `json:"elapsedMs"`
	Prompts int     `json:"prompts"`
	Checks  []Check `json:"checks"`
}

func (r Report) JSON() []byte {
	b, _ := json.MarshalIndent(r, "", "  ")
	return append(b, '\n')
}

type probe struct {
	ctx            context.Context
	opt            Options
	progress       func(string)
	report         Report
	stage          string
	since          time.Time
	cwd, nonce, id string
	usage          bool
}

func (p *probe) begin(key string) {
	p.stage = key
	if p.progress != nil {
		p.progress(key)
	}
	p.since = time.Now()
}
func (p *probe) record(key, status, why string, elapsed int64, count *int) {
	p.report.Checks = append(p.report.Checks, Check{key, status, why, elapsed, count})
}
func (p *probe) done(status, why string) {
	p.record(p.stage, status, why, time.Since(p.since).Milliseconds(), nil)
}
func (p *probe) flag(key string, yes bool) {
	status := "not_declared"
	if yes {
		status = "declared"
	}
	p.record(key, status, "", 0, nil)
}
func (p *probe) failed(err error) {
	p.done("failed", reason(p.ctx, err))
}
func Run(parent context.Context, o Options, progress func(string)) Report {
	startTime := time.Now()
	mode, budget := "static", 35*time.Second
	if o.Active {
		mode, budget = "active", 180*time.Second
	}
	ctx, cancel := context.WithTimeout(parent, budget)
	defer cancel()
	p := probe{ctx: ctx, opt: o, progress: progress, report: Report{Schema: 1, Tool: Version, Mode: mode, Result: "completed"}}
	if err := p.run(); err != nil {
		p.failed(err)
		p.report.Result = "incomplete"
	} else {
		for _, c := range p.report.Checks {
			if c.Status == "failed" || c.Status == "unconfirmed" {
				p.report.Result = "review"
			}
		}
	}
	if ctx.Err() != nil {
		p.report.Result = reason(ctx, ctx.Err())
	}
	p.report.Elapsed = time.Since(startTime).Milliseconds()
	return p.report
}
func (p *probe) run() error {
	p.begin("program")
	if !filepath.IsAbs(p.opt.Exe) {
		return problem("select_exe")
	}
	st, err := os.Stat(p.opt.Exe)
	if err != nil || !st.Mode().IsRegular() {
		return problem("select_exe")
	}
	p.cwd, err = os.MkdirTemp("", "argus-acp-check-")
	if err != nil {
		return problem("temp_directory")
	}
	defer os.RemoveAll(p.cwd)
	p.done("passed", "")
	p.begin("initialize")
	c, err := start(p.ctx, p.opt, p.cwd)
	if err != nil {
		return err
	}
	defer c.shutdown()
	h, err := c.init()
	if err != nil {
		return err
	}
	p.done("passed", "")
	if p.opt.local != nil {
		p.opt.local.Name, p.opt.local.Version = h.AgentInfo.Name, h.AgentInfo.Version
	}
	caps := h.AgentCapabilities
	p.flag("identity", h.AgentInfo.Name != "")
	p.flag("version", h.AgentInfo.Version != "")
	p.flag("resume", declared(caps.SessionCapabilities.Resume))
	p.flag("load", caps.LoadSession)
	p.flag("list", declared(caps.SessionCapabilities.List))
	p.flag("image", caps.PromptCapabilities.Image)
	p.flag("mcp_http", caps.MCPCapabilities.HTTP)
	p.flag("mcp_sse", caps.MCPCapabilities.SSE)
	if !p.opt.Active {
		return nil
	}

	p.begin("new")
	var s session
	if err = c.call("session/new", object{"cwd": p.cwd, "mcpServers": []object{}}, &s, nil); err != nil {
		return err
	}
	if s.SessionID == "" {
		return problem("missing_thread")
	}
	p.id = s.SessionID
	p.done("passed", "")
	m := s.catalog()
	if p.opt.local != nil {
		p.opt.local.Models = m.ids
		p.opt.local.Current = m.current
	}
	n := len(m.ids)
	status := "observed"
	if n == 0 {
		status = "not_observed"
	}
	p.record("models", status, "", 0, &n)
	p.flag("default_model", m.current != "")
	p.flag("effort", m.effort)
	var b [6]byte
	if _, err = rand.Read(b[:]); err != nil {
		return problem("random_failed")
	}
	p.nonce = hex.EncodeToString(b[:])
	if err = p.turn(c, false); err != nil {
		return err
	}
	c.shutdown()
	if !declared(caps.SessionCapabilities.Resume) && !caps.LoadSession {
		p.record("restore", "unconfirmed", "no_restore", 0, nil)
		return nil
	}
	p.begin("restart")
	next, err := start(p.ctx, p.opt, p.cwd)
	if err != nil {
		return err
	}
	defer next.shutdown()
	h2, err := next.init()
	if err != nil {
		return err
	}
	if h.AgentInfo.Name != h2.AgentInfo.Name {
		return problem("identity_changed")
	}
	p.done("passed", "")
	var resumed session
	method := "session/resume"
	if !declared(h2.AgentCapabilities.SessionCapabilities.Resume) {
		if !h2.AgentCapabilities.LoadSession {
			return problem("no_restore")
		}
		method = "session/load"
	}
	// Replay traffic is deliberately ignored, never counted as fresh output.
	p.begin("restore")
	if err = next.call(method, object{"cwd": p.cwd, "sessionId": p.id, "mcpServers": []object{}}, &resumed, nil); err != nil {
		return err
	}
	if resumed.SessionID != "" && resumed.SessionID != p.id {
		return problem("thread_mismatch")
	}
	p.done("passed", strings.TrimPrefix(method, "session/"))
	if err = p.turn(next, true); err != nil {
		return err
	}
	usage := "not_observed"
	if p.usage {
		usage = "observed"
	}
	p.record("usage", usage, "", 0, nil)
	if p.opt.SwitchTo != "" {
		current := resumed.catalog()
		if current.current == "" {
			current = m
		} else if len(current.ids) == 1 && current.current == m.current {
			current.ids = m.ids
		}
		p.switchModel(next, current)
	}
	if declared(h2.AgentCapabilities.SessionCapabilities.List) {
		p.begin("history")
		var page struct{ Sessions []struct{ SessionID string } }
		if err = next.call("session/list", object{"cwd": p.cwd}, &page, nil); err != nil {
			p.failed(err)
		} else {
			for _, item := range page.Sessions {
				if item.SessionID == p.id {
					p.done("passed", "")
					return nil
				}
			}
			p.done("unconfirmed", "not_in_page")
		}
	}
	return nil
}

func (p *probe) turn(c *client, recall bool) error {
	key := "first"
	text := "请记住本次诊断短码 " + p.nonce + "。只回复 OK，不调用工具，不读写文件。"
	if recall {
		key = "second"
		text = "只回复上一条用户消息里要求记住的诊断短码，不调用工具，不读写文件。"
	}
	p.begin(key)
	var result struct {
		StopReason string
		Usage      raw
	}
	var reply strings.Builder
	chunks := 0
	var first int64
	p.report.Prompts++
	err := c.call("session/prompt", object{"sessionId": p.id, "prompt": []object{{"type": "text", "text": text}}}, &result, func(u update) {
		if u.SessionID != p.id {
			return
		}
		v := u.Update
		if v.SessionUpdate == "usage_update" {
			p.usage = true
		}
		if v.SessionUpdate != "agent_message_chunk" || v.Content.Type != "text" || v.Content.Text == "" {
			return
		}
		if chunks == 0 {
			first = time.Since(p.since).Milliseconds()
		}
		chunks++
		if reply.Len() < 4096 && recall {
			reply.WriteString(v.Content.Text)
		}
	})
	if err != nil {
		return err
	}
	if result.StopReason != "end_turn" {
		return problem("turn_incomplete")
	}
	if chunks == 0 {
		return problem("no_text")
	}
	p.done("passed", "")
	p.usage = p.usage || declared(result.Usage)
	status := "observed"
	if chunks == 1 {
		status = "single_chunk"
	}
	p.record(key+"_stream", status, "", first, &chunks)
	if recall {
		if strings.Contains(strings.ToLower(reply.String()), p.nonce) {
			p.record("memory", "passed", "", 0, nil)
		} else {
			p.record("memory", "unconfirmed", "code_not_recalled", 0, nil)
		}
	}
	return nil
}
func (p *probe) switchModel(c *client, m catalog) {
	p.begin("switch")
	if m.current == "" || m.current == p.opt.SwitchTo || !slices.Contains(m.ids, p.opt.SwitchTo) {
		p.done("unconfirmed", "choose_another")
		return
	}
	status, err := m.set(c, p.id, p.opt.SwitchTo)
	if err != nil {
		p.failed(err)
	} else {
		p.done(status, "")
	}
	p.begin("reset")
	status, err = m.set(c, p.id, m.current)
	if err != nil {
		p.failed(err)
	} else {
		p.done(status, "")
	}
}

func saveReport(p string, b []byte) (bool, error) {
	file, err := os.OpenFile(p, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0600)
	if err != nil {
		return false, errors.New("请选择新的可写文件名")
	}
	_, err = file.Write(b)
	closeErr := file.Close()
	if err != nil || closeErr != nil {
		os.Remove(p)
		return false, errors.New("保存未完成")
	}
	return true, nil
}
