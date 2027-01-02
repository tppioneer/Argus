package live

import (
	"argus.local/desktop/internal/agent"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"strings"
)

// Preferences are scoped to the Bot's default installation. They never
// confer a task mandate or follow a handoff to another installation.
type ExecutionPolicy struct {
	Autonomous  bool
	MCP         string
	Tools       []BotTool
	Instruction string
	Trust       string
}
type WorkerCapabilities struct {
	Channel, Version, Mode, Restriction             string
	Write, Questions, Resume, Autonomous, StrictMCP bool
}

func workerCapabilities(i agent.Installation) WorkerCapabilities {
	c := WorkerCapabilities{Channel: i.Agent, Version: i.Version, Questions: i.Features.Questions, Resume: i.Features.Resume, Restriction: "仅提示约束"}
	switch i.Agent {
	case "codex":
		c.Write = i.Features.SessionAccess
		c.StrictMCP = i.Features.ReadOnly
		c.Mode = "full"
		c.Restriction = "原生工具清单"
	case "opencode-acp":
		c.Write = i.Features.Text
		c.Mode = "auto"
	case "dsh":
		c.Write = allowsAccess(i, "workspace-write")
		c.Mode = "danger-full-access"
	case "agy", "zcode":
		c.Write = i.Agent == "agy" && allowsAccess(i, "default") || i.Agent == "zcode" && allowsAccess(i, "guarded")
		c.Mode = "yolo"
	default:
		c.Restriction = "仅材料分析"
	}
	c.Autonomous = c.Write && allowsAccess(i, c.Mode)
	return c
}
func (p ExecutionPolicy) validate(id, path string) error {
	if len(p.Instruction) > 4096 || len(p.Tools) > 64 {
		return errors.New("请精简子任务执行配置")
	}
	switch p.MCP {
	case "", "native":
	case "off", "selected":
		if id != "codex" {
			return errors.New("该通道不能强制限制 MCP，请选择支持的执行者")
		}
		if p.MCP == "selected" {
			if len(p.Tools) == 0 {
				return errors.New("请选择允许使用的工具")
			}
			_, e := (ProjectBot{HostAgent: id, Program: path, Tools: p.Tools}).allowed()
			return e
		}
	default:
		return stale
	}
	if len(p.Tools) > 0 {
		return stale
	}
	return nil
}
func policyDigest(p ExecutionPolicy) string { p.Trust = ""; return digest(encode(p)) }
func policyID(b ProjectBot, dir string, i agent.Installation) string {
	st, e := os.Stat(i.Path)
	if e != nil {
		return ""
	}
	p := b.Execution
	p.Trust = ""
	return digest(encode([]any{b.ProjectID, b.ID, identity(dir), i.Path, i.Agent, i.Version, st.Size(), st.ModTime().UnixNano(), p}))
}
func (s *Service) preparePolicy(v *ExecutionPreview, r ExecutionChange) error {
	b := &v.Bot
	previous := b.Execution
	if r.Execution != nil {
		b.Execution = *r.Execution
		if b.Execution.MCP == "native" {
			b.Execution.MCP = ""
		}
		if len(b.Execution.Tools) == 0 {
			b.Execution.Tools = nil
		}
		if policyDigest(v.Bot.Execution) == policyDigest(previous) {
			b.Execution.Trust = previous.Trust
		} else {
			b.Execution.Trust = ""
		}
	}
	id, path := b.defaultExecutor()
	if err := b.Execution.validate(id, path); err != nil {
		return err
	}
	if !b.Execution.Autonomous {
		b.Execution.Trust = ""
		return nil
	}
	i, err := s.InspectAgent(id, path, false)
	if err != nil || !workerCapabilities(i).Autonomous {
		return errors.New("该安装尚未核实自主执行能力")
	}
	s.mu.Lock()
	project, err := s.botProject(b.ProjectID)
	s.mu.Unlock()
	if err != nil {
		return err
	}
	key := policyID(*b, project.Directory, i)
	if key == "" {
		return stale
	}
	if b.Execution.Trust != key {
		v.TrustKey = key
	}
	b.Execution.Trust = key
	return nil
}
func (s *Service) bindExecution(a *session, b *Batch, t *Task, i agent.Installation) error {
	if b.Contract != 1 {
		return nil
	}
	if !b.permits(*t) || t.Mandate == nil {
		return stale
	}
	if t.Mode == "read" && t.MaterialOnly {
		a.MaterialAnalysis = true
		a.MaterialRoot = filepath.Join(filepath.Dir(s.directory), "sessions", a.ID, "materials")
		return os.MkdirAll(a.MaterialRoot, 0700)
	}
	owner, e := s.bot(b.BotID)
	if e != nil {
		return e
	}
	caps := workerCapabilities(i)
	p := owner.Execution
	id, path := owner.defaultExecutor()
	if id != i.Agent || path != i.Path {
		if p.MCP == "selected" {
			return errors.New("指定工具清单绑定原安装，请重新核对执行者")
		}
		p.Autonomous = false
		p.Trust = ""
	}
	if t.Mode == "read" {
		if i.Agent != "codex" {
			return errors.New("当前通道无法强制只读访问代码，请选择 Codex 或明确仅分析材料")
		}
		p = ExecutionPolicy{MCP: "off"}
	} else {
		if !caps.Write {
			return errors.New("当前执行者未核实原生修改能力，请核对安装和权限")
		}
		if t.Lease == nil || t.Lease.State != "ready" || t.Lease.Owner != t.ID || t.Workspace == "" || t.Lease.Key != t.TreeKey {
			return baselineChanged
		}
		if p.Autonomous && (!caps.Autonomous || p.Trust == "" || p.Trust != policyID(owner, a.Directory, i)) {
			return errors.New("项目或安装已变更，请重新确认自主执行")
		}
	}
	if err := p.validate(i.Agent, i.Path); err != nil {
		return err
	}
	a.WorkerAccess = t.Mandate.ID
	a.WorkerWrite = t.Mode != "read"
	a.WorkerPolicy = p
	a.WorkerOwner = owner.ID
	a.WorkerRevision = digest(encode(owner.Execution))
	t.Capabilities = &caps
	return nil
}
func (s *Service) currentWorker(a *session) bool {
	if a.WorkerAccess == "" {
		return true
	}
	b, e := s.bot(a.WorkerOwner)
	if e != nil || a.WorkerRevision != digest(encode(b.Execution)) || !a.validTree() || a.WorkerPolicy.validate(a.Installation.Agent, a.Program) != nil {
		return false
	}
	if a.WorkerPolicy.Autonomous && policyID(b, a.Directory, a.Installation) != a.WorkerPolicy.Trust {
		return false
	}
	return true
}
func (s *Service) stopOldWorkers(b ProjectBot) {
	rev := digest(encode(b.Execution))
	for _, a := range s.sessions {
		if a.WorkerOwner != b.ID || a.WorkerRevision == rev {
			continue
		}
		if a.link != nil {
			a.link.cancel()
		}
		if a.checkCancel != nil {
			a.checkCancel()
		}
		a.Notice = "执行配置已变更，已请求停止旧执行。请核对已完成的操作"
	}
}
func (a *session) workerMode() string {
	if !a.WorkerWrite {
		return ""
	}
	if a.WorkerPolicy.Autonomous {
		return workerCapabilities(a.Installation).Mode
	}
	switch a.Installation.Agent {
	case "dsh":
		return "workspace-write"
	case "zcode":
		return "guarded"
	case "agy":
		return "default"
	}
	return ""
}
func (p ExecutionPolicy) toolMap() map[string][]string {
	m := map[string][]string{}
	for _, t := range p.Tools {
		m[t.Server] = append(m[t.Server], t.Name)
	}
	return m
}
func (p ExecutionPolicy) limited() bool { return p.MCP == "off" || p.MCP == "selected" }
func (p ExecutionPolicy) guidance() string {
	if strings.TrimSpace(p.Instruction) == "" {
		return ""
	}
	return "\n执行偏好（不可更改任务范围）：" + string(encode(p.Instruction))
}

func (a *session) checkWorkerServers(payload []byte) error {
	var v struct {
		Config struct {
			Servers map[string]map[string]any `json:"mcp_servers"`
		}
	}
	if json.Unmarshal(payload, &v) != nil {
		return toolChanged
	}
	owner := ProjectBot{HostAgent: "codex", Program: a.Program, Tools: a.WorkerPolicy.Tools}
	if _, e := owner.allowed(); e != nil {
		return e
	}
	sources := sourcesForBot(owner)
	for _, tool := range owner.Tools {
		raw := v.Config.Servers[tool.Server]
		if raw == nil || raw["enabled"] == false || !(botSource{config: raw}).permits(tool.Name) {
			return toolChanged
		}
		for _, key := range []string{"command", "url", "args", "cwd"} {
			if string(encode(sources[tool.Server].config[key])) != string(encode(raw[key])) {
				return toolChanged
			}
		}
	}
	return nil
}
