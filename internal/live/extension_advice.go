package live

import (
	"errors"
	"fmt"
	"time"
)

func (a *session) restrictedContext() bool { return a.Planner || a.InstallAdvice }
func installPrompt(p ToolPlan) string {
	scope := "用户"
	if p.target.Scope == "project" {
		scope = "当前项目"
	}
	source := "已在本机核对，具体地址、路径和参数已隐去"
	if p.Mode == "npx" || p.Mode == "npm" {
		source = p.Summary
	}
	return fmt.Sprintf("请仅规划如何为 %s 在%s范围安装 %s %s（方式 %s，来源 %s）。列出需要用户确认的依赖、权限及登录步骤，保留已有配置和共享资源。说明如何在原端独立复查，再验证普通会话。仅给出方案，不执行命令、不修改文件、不访问外部服务、不索取凭据。执行由用户回到 Argus 预览后单独确认。", p.target.Agent, scope, p.Kind, p.Name, p.Mode, source)
}
func (s *Service) BuildInstallPrompt(id string) (string, error) {
	x := &s.extensions
	x.mu.Lock()
	defer x.mu.Unlock()
	p, ok := x.plans[id]
	if !ok || p.Expires <= time.Now().Unix() {
		return "", reviewAgain
	}
	return installPrompt(p), nil
}
func (s *Service) StartInstallSession(id, executor string) (string, error) {
	prompt, e := s.BuildInstallPrompt(id)
	if e != nil {
		return "", e
	}
	x := &s.extensions
	x.mu.Lock()
	p := x.plans[id]
	if p.ID == "" || p.assisted {
		x.mu.Unlock()
		return "", reviewAgain
	}
	p.assisted = true
	x.plans[id] = p
	x.mu.Unlock()
	t, e := s.toolTarget(p.request.Project, executor)
	if e != nil || t.Agent != "codex" {
		return "", errors.New("仅已验证隔离的 Codex 可以规划")
	}
	if _, e = s.toolTarget(p.request.Project, p.target.ID); e != nil {
		return "", e
	}
	s.mu.Lock()
	dir := s.directory
	if p.request.Project != "" {
		project, err := s.botProject(p.request.Project)
		if err != nil {
			s.mu.Unlock()
			return "", err
		}
		dir = project.Directory
	}
	s.mu.Unlock()
	return s.Dispatch(Command{ID: uid(), Action: "new", Directory: dir, ProjectID: p.request.Project, Text: prompt, Program: t.program, Agent: t.Agent, advice: true})
}

type AdviceReply struct{ State, Text string }

func (s *Service) ReadInstallAdvice(id string) (AdviceReply, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	a := s.sessions[id]
	if a == nil || !a.InstallAdvice {
		return AdviceReply{}, stale
	}
	out := AdviceReply{State: a.State}
	for _, it := range a.Items {
		if it.Role == "assistant" {
			out.Text = it.Text
		}
	}
	return out, nil
}
