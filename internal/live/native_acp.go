package live

import (
	"argus.local/desktop/internal/agent"
	"context"
	"encoding/json"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
)

type linkedACP struct {
	name    string
	command func(context.Context, string, string, string) (*exec.Cmd, string, error)
}

// Keep the native profile and resolve the original workspace.
func linkedOpen(ctx context.Context, path, _, cwd string) (*exec.Cmd, string, error) {
	data, err := openCodeData()
	if err != nil {
		return nil, "", err
	}
	cmd := agentCommand(ctx, path, "acp")
	cmd.Dir = cwd
	return cmd, digest(encode([]string{"opencode", data})), nil
}

func openCodeData() (string, error) {
	home, err := os.UserHomeDir()
	if err != nil {
		return "", err
	}
	data := os.Getenv("XDG_DATA_HOME")
	if data == "" {
		data = filepath.Join(home, ".local", "share")
	}
	if !filepath.IsAbs(data) || os.Getenv("OPENCODE_DB") != "" {
		return "", errors.New("请核对 OpenCode 数据目录，目前只支持默认数据库")
	}
	return filepath.Clean(data), nil
}

type acpRecord struct {
	Archived                         *bool
	SessionID, Cwd, Title, UpdatedAt string
	Meta                             map[string]json.RawMessage `json:"_meta"`
}

func acpHistory(ctx context.Context, i agent.Installation, scope []Project, target string) ([]nativeRow, error) {
	spec := channelFor(i.Agent).link
	dir, e := os.MkdirTemp("", "argus-read-")
	if e != nil {
		return nil, e
	}
	defer os.RemoveAll(dir)
	global := scope == nil && target == ""
	if global {
		scope = []Project{{Directory: dir}}
	}
	cmd, namespace, e := spec.command(ctx, i.Path, dir, scope[0].Directory)
	if e != nil {
		return nil, e
	}
	c, e := startACP(cmd)
	if e != nil {
		return nil, e
	}
	defer c.close()
	c.forms = i.Agent == "agy"
	hello, e := c.initialize()
	if e != nil {
		return nil, e
	}
	caps := hello.AgentCapabilities
	if !strings.EqualFold(hello.AgentInfo.Name, spec.name) || !declares(caps.SessionCapabilities.List) || !hello.resume() && !caps.LoadSession {
		return nil, errors.New("当前 ACP 没有声明原生历史与恢复能力")
	}
	rows := []nativeRow{}
	for _, p := range scope {
		params := object{"cwd": p.Directory}
		if global {
			delete(params, "cwd")
		}
		seen := map[string]bool{}
		for {
			var page struct {
				Sessions   []acpRecord
				NextCursor string
			}
			if e = c.call("session/list", params, &page); e != nil {
				if i.Agent == "agy" && agyNeedsAuth(e) {
					return nil, errors.New("原生会话库需要授权。请先检查 agy login --status，未登录时运行 agy login 后重新查找会话。")
				}
				return nil, e
			}
			for _, record := range page.Sessions {
				if global {
					p.Directory = record.Cwd
				}
				if record.SessionID == "" || !samePath(p.Directory, record.Cwd) || target != "" && record.SessionID != target {
					continue
				}
				child := false
				for _, raw := range record.Meta {
					var sub struct {
						ParentID string
						Child    bool
					}
					if json.Unmarshal(raw, &sub) == nil && (sub.ParentID != "" || sub.Child) {
						child = true
					}
				}
				if child {
					continue
				}
				r := nativeRow{thread: record.SessionID, project: p, title: record.Title, updated: record.UpdatedAt, namespace: namespace, profile: namespace, coverage: "partial"}
				r.archiveKnown, r.archived = archiveSignal(record.Archived, record.Meta)
				if r.archived && !global {
					continue
				}
				if caps.LoadSession {
					r.coverage = "full"
				}
				if target != "" {
					if i.Agent == "dsh" {
						// Resume only the selected session. DSH does not replay old messages.
						var data acpSession
						if e = c.call("session/resume", object{"cwd": p.Directory, "sessionId": r.thread, "mcpServers": []object{}}, &data); e != nil {
							return nil, e
						}
						if data.SessionID != "" && data.SessionID != r.thread {
							return nil, stale
						}
						if declares(caps.SessionCapabilities.Close) {
							if e = c.call("session/close", object{"sessionId": r.thread}, nil); e != nil {
								return nil, e
							}
						}
						catalog, options, err := dshOptions(data)
						if err != nil {
							return nil, err
						}
						r.info = catalog
						r.model = catalog.DefaultModel
						r.provider = options[r.model].provider
						r.coverage = "partial"
					} else if caps.LoadSession {
						if e = c.replay(&r); e != nil {
							return nil, e
						}
					}
					if i.Agent == "opencode-acp" {
						if e = openStoredModel(ctx, i.Path, dir, &r); e != nil {
							return nil, e
						}
					}
					return []nativeRow{r}, nil
				}
				rows = append(rows, r)
			}
			if page.NextCursor == "" {
				break
			}
			if seen[page.NextCursor] {
				return nil, stale
			}
			seen[page.NextCursor] = true
			params["cursor"] = page.NextCursor
		}
	}
	return rows, nil
}
func declares(raw json.RawMessage) bool {
	return len(raw) > 0 && string(raw) != "null" && string(raw) != "false"
}

// session/load streams notifications before the response. This handler
// collects text and tool summaries and cannot approve requests or submit a prompt.
func (c *acpClient) replay(r *nativeRow) error {
	defer func() { c.event = nil }()
	last := ""
	tools := acpTools{}
	r.acpTools = make(map[int][]*Item)

	c.event = func(method string, id, p json.RawMessage) any {
		var u struct {
			SessionID string
			Update    struct {
				SessionUpdate, MessageID, ToolCallID, Title, Status string
				Content                                             struct{ Type, Text string }
			}
		}
		if method != "session/update" || len(id) > 0 || json.Unmarshal(p, &u) != nil || u.SessionID != r.thread {
			return nil
		}
		v := u.Update
		role := "user"
		switch v.SessionUpdate {
		case "agent_message_chunk":
			role = "assistant"
		case "user_message_chunk":
			clear(tools)
		case "tool_call", "tool_call_update":
			tool, first := tools.update(v.ToolCallID, v.Title, v.Status)
			if first {
				r.acpTools[len(r.items)] = append(r.acpTools[len(r.items)], tool)
				last = ""
			}
			return nil
		default:
			return nil
		}
		if v.Content.Type != "text" || v.Content.Text == "" {
			return nil
		}
		key := role + "/" + v.MessageID
		if last == role+"/" && v.MessageID != "" {
			last = key
			r.items[len(r.items)-1].Native = v.MessageID
		}
		if v.MessageID == "" && strings.HasPrefix(last, role+"/") {
			key = last
		}
		if key != last {
			r.items = append(r.items, Item{ID: uid(), Native: v.MessageID, Role: role, State: "complete"})
			last = key
		}
		r.items[len(r.items)-1].Text += v.Content.Text
		return nil
	}
	var response acpSession
	if e := c.call("session/load", object{"sessionId": r.thread, "cwd": r.project.Directory, "mcpServers": []object{}}, &response); e != nil {
		return e
	}
	if response.SessionID != "" && response.SessionID != r.thread {
		return stale
	}
	response.collectModels(&r.info)
	if len(r.info.Models) > 0 {
		r.info.SessionModels = true
		r.info.Features.ModelSwitch = response.canSwitchModel()
	}
	r.model = r.info.DefaultModel
	if len(r.items) == 0 {
		r.coverage = "partial"
	}
	return nil
}

// A catalog fallback in an isolated ACP process is not proof of the
// persisted provider. Read the CLI's public export, never its private DB.
func openStoredModel(ctx context.Context, path, root string, r *nativeRow) error {
	if !strings.HasPrefix(r.thread, "ses_") {
		return stale
	}
	cmd := agentCommand(ctx, path, "export", r.thread)
	cmd.Dir = root
	cmd.Env = openACPCommand(ctx, path, root).Env
	prepare(cmd)
	b, e := cmd.Output()
	var history struct {
		Info struct {
			ID, Directory string
			Model         struct{ ProviderID, ID string }
		}
		Messages []struct {
			Info struct {
				Role, ModelID, ProviderID string
				Model                     struct{ ProviderID, ModelID string }
			}
		}
	}
	if e != nil || json.Unmarshal(b, &history) != nil || history.Info.ID != r.thread || !samePath(history.Info.Directory, r.project.Directory) {
		return errors.New("无法通过 OpenCode export 核对原会话及模型")
	}
	provider, model := history.Info.Model.ProviderID, history.Info.Model.ID
	if provider == "" || model == "" {
		for _, msg := range history.Messages {
			x := msg.Info
			if x.Role == "assistant" && x.ModelID != "" {
				provider, model = x.ProviderID, x.ModelID
			}
			if x.Role == "user" && x.Model.ModelID != "" {
				provider, model = x.Model.ProviderID, x.Model.ModelID
			}
		}
	}
	if provider == "" || model == "" {
		return errors.New("OpenCode 未返回原生模型，请先在原端选择模型")
	}
	r.provider = provider
	r.model = provider + "/" + model
	return nil
}

// ACP does not require archive metadata. Only use an explicit boolean, never
// a missing page, an update timestamp, or an inactive execution status.
func archiveSignal(value *bool, meta map[string]json.RawMessage) (bool, bool) {
	if value != nil {
		return true, *value
	}
	for _, key := range []string{"archived", "isArchived"} {
		var flag *bool
		if json.Unmarshal(meta[key], &flag) == nil && flag != nil {
			return true, *flag
		}
	}
	return false, false
}
