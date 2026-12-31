package live

import (
	"argus.local/desktop/internal/agent"
	"context"
	"encoding/json"
	"errors"
	"os/exec"
	"slices"
	"strings"
	"time"
)

var errAccessReceipt = errors.New("无法核实原生权限，未发送消息。请重新核对会话与当前安装。")

// Persistable preferences are distinct from the choices advertised by an
// installation. A pending choice is not an authorization receipt.
type permissionProvider struct {
	defaults    []string
	configure   func(*agent.Installation)
	keepDefault bool
	onChoice    func(*session, string)
}

func zModes(i *agent.Installation) {
	if len(i.AccessModes) == 0 && i.AccessIssue == "" && (i.Version == "4.2.0" || zDesktopLayout(i.Path) && strings.HasPrefix(i.Version, "4.2.")) {
		i.AccessModes = []string{"default", "build", "guarded", "plan", "yolo"}
	}
}
func openModes(i *agent.Installation) { i.AccessModes = []string{"default", "auto"} }
func dshModes(i *agent.Installation) {
	if dshBundles(i.Path) {
		i.AccessModes = []string{"default", "workspace-write", "danger-full-access"}
	}
}
func clearPreset(a *session, _ string) { a.Access = nil }
func openChoice(a *session, _ string)  { a.Access = openAccess(a.accessChoice) }
func agyChoice(a *session, mode string) {
	if mode == "yolo" || a.Access != nil && a.Access.Source == "cli" {
		a.Access = nil
	}
}
func configureAccess(i *agent.Installation) {
	policy := channelFor(i.Agent).permission
	if policy.configure != nil {
		policy.configure(i)
	}
	i.Features.SessionAccess = len(policy.defaults) > 0 && (len(i.AccessModes) > 1 || policy.keepDefault && slices.Contains(i.AccessModes, "yolo"))
}

func allowsAccess(i agent.Installation, mode string) bool {
	if !i.Features.SessionAccess {
		return false
	}
	if mode == "native" {
		return true
	}
	if i.Agent == "codex" {
		return mode == "default" || mode == "full"
	}
	return mode != "" && slices.Contains(i.AccessModes, mode)
}

func (a *session) clearProcessAccess() {
	if a.Access != nil && (a.Access.Source == "preset" || a.Access.Source == "argus" || a.Access.Source == "run" || a.Access.Source == "cli") {
		a.Access = nil
	}
}

func agyYOLOAccess(ctx context.Context, cmd *exec.Cmd, path string, skipProbe bool) (*SessionAccess, error) {
	if !skipProbe {
		check, cancel := context.WithTimeout(ctx, 8*time.Second)
		defer cancel()
		if !agySupportsYOLO(cliOutput(check, path, "acp", "--help")) {
			return nil, errAccessReceipt
		}
	}
	cmd.Args = append(cmd.Args, "--dangerously-skip-permissions")
	return &SessionAccess{Native: "yolo", Source: "cli"}, nil
}

func openAccess(choice string) *SessionAccess {
	if choice == "auto" {
		return &SessionAccess{Native: "auto", Source: "argus"}
	}
	return &SessionAccess{Native: "default", Source: "argus"}
}

// Do not interpret OpenCode's build/plan agent selector as a permission.
func (s acpSession) agyModes() (key, current string, modes []string) {
	var values []string
	for _, o := range s.ConfigOptions {
		if o.ID == "mode" || o.Category == "mode" && o.ID != "" {
			if json.Unmarshal(o.CurrentValue, &current) != nil {
				continue
			}
			key = o.ID
			values = acpOptionValues(o.Options)
			break
		}
	}
	if len(values) == 0 {
		key, current = "", s.Modes.CurrentModeID
		for _, m := range s.Modes.AvailableModes {
			values = append(values, m.ID)
		}
	}
	for _, v := range []string{"default", "accept-edits", "auto", "plan"} {
		if slices.Contains(values, v) {
			modes = append(modes, v)
		}
	}
	if !slices.Contains(modes, current) || !slices.Contains(modes, "default") {
		return "", "", nil
	}
	return
}

func (data *acpSession) applyAgy(c *acpClient, thread, want string) (*SessionAccess, error) {
	key, current, choices := data.agyModes()
	if want != "" && current != want {
		if !slices.Contains(choices, want) {
			return nil, errAccessReceipt
		}
		var reply acpSession
		if key != "" {
			if c.call("session/set_config_option", object{"sessionId": thread, "configId": key, "value": want}, &reply) != nil {
				return nil, errAccessReceipt
			}
			_, current, _ = reply.agyModes()
			if reply.SessionID != "" && reply.SessionID != thread {
				return nil, errAccessReceipt
			}
		} else {
			previous := c.event
			defer func() { c.event = previous }()
			c.event = func(method string, id, p json.RawMessage) any {
				var v struct {
					SessionID string
					Update    struct{ SessionUpdate, CurrentModeID string }
				}
				if method == "session/update" && len(id) == 0 && json.Unmarshal(p, &v) == nil && v.SessionID == thread && v.Update.SessionUpdate == "current_mode_update" {
					current = v.Update.CurrentModeID
				}
				return nil
			}
			if c.call("session/set_mode", object{"sessionId": thread, "modeId": want}, nil) != nil {
				return nil, errAccessReceipt
			}
		}
		if current != want {
			return nil, errAccessReceipt
		}
	}
	if current == "" {
		return data.access(), nil
	}
	return &SessionAccess{Native: current, Source: "acp"}, nil
}

// Verify the composed ACP profile, including user overrides. Never persist
// the dump: it may contain credentials. Only the child receives the preset.
func dshAccess(ctx context.Context, cmd *exec.Cmd, path, choice string) (*SessionAccess, error) {
	if choice == "" {
		return nil, nil
	}
	if choice != "workspace-write" && choice != "danger-full-access" || !dshBundles(path) {
		return nil, errAccessReceipt
	}
	check, cancel := context.WithTimeout(ctx, 8*time.Second)
	defer cancel()
	probe := agentCommand(check, path, "--profile", "acp", "--dump-config")
	probe.Dir = cmd.Dir
	prepare(probe)
	probe.WaitDelay = time.Second
	b, e := probe.Output()
	if e != nil || !dshPresetProfile(string(b)) {
		return nil, errAccessReceipt
	}
	cmd.Env = append(isolatedEnv("DSH_PERMISSION_MODE="), "DSH_PERMISSION_MODE="+choice)
	return &SessionAccess{Source: "preset", Native: choice}, nil
}

func dshPresetProfile(profile string) bool {
	text := strings.Join(strings.Fields(profile), " ")
	return strings.Count(text, "- id: sandbox-policy ") == 1 && strings.Count(text, "- id: approval ") == 1 &&
		strings.Contains(text, "- id: sandbox-policy name: '@deepseek-ai/dsh-sandbox-policy' config: mode: !!js process.env.DSH_PERMISSION_MODE ?? 'workspace-write' ") &&
		strings.Contains(text, `- id: approval name: '@deepseek-ai/dsh-user-approval' config: policy: !!js "(process.env.DSH_PERMISSION_MODE ?? 'workspace-write') === 'danger-full-access' ? 'never' : 'ask'" - id:`)
}
