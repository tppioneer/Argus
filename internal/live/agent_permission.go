package live

import (
	"encoding/json"
	"fmt"
	"strings"
)

// Wire values remain in the process that received the request. The renderer
// can only select an advertised option under the original decision scope.
type permissionChoices struct {
	question Question
	replies  map[string]object
}

// Keep credentials out of persisted permission descriptions. The agent
// receives a decision only, never a reconstruction of its input.
func permissionInput(raw json.RawMessage) string {
	var value any
	if json.Unmarshal(raw, &value) != nil {
		return ""
	}
	var redact func(any)
	redact = func(v any) {
		switch o := v.(type) {
		case []any:
			for _, item := range o {
				redact(item)
			}
		case map[string]any:
			for k, item := range o {
				switch strings.ToLower(strings.NewReplacer("-", "", "_", "").Replace(k)) {
				case "apikey", "password", "secret", "authorization", "cookie", "token", "accesstoken", "refreshtoken", "env", "headers":
					o[k] = "[已隐藏]"
				default:
					redact(item)
				}
			}
		}
	}
	redact(value)
	return string(encode(value))
}

func permissionPrompt(title, detail string) permissionChoices {
	return permissionChoices{Question{ID: "permission", Header: detail, Question: title}, map[string]object{}}
}
func (p *permissionChoices) add(label, detail string, v object) {
	label = strings.TrimSpace(label)
	if label == "" {
		return
	}
	if _, ok := p.replies[label]; ok {
		base := label
		for j := 2; p.replies[label] != nil; j++ {
			label = fmt.Sprintf("%s (%d)", base, j)
		}
	}
	p.question.Options = append(p.question.Options, Option{Label: label, Description: detail})
	p.replies[label] = v
}
func (a *session) permissionSource() string {
	return strings.Join([]string{a.Installation.Agent, a.Title, a.writeDir()}, " · ")
}
func (s *Service) permissionOrigin(a *session) string {
	source := a.permissionSource()
	if a.BatchID != "" {
		if b, e := batchFrom(s.db, a.BatchID); e == nil {
			if bot, e := s.bot(b.BotID); e == nil {
				for _, task := range b.Tasks {
					if task.ID == a.TaskID && task.SessionID == a.ID && task.Title != a.Title {
						source = task.Title + " · " + source
						break
					}
				}
				source = "Bot " + bot.Name + " · " + source
			}
		}
	}
	return source
}

const codexMCPApproval = "mcpServer/elicitation/request"

// Codex requests MCP approval via an empty form with tagged metadata.
// Other forms and URL challenges cannot be answered as tool approvals.
func mcpPermission(raw json.RawMessage) (permissionChoices, bool) {
	var r struct {
		ServerName, Mode, Message string
		RequestedSchema           struct {
			Type       string
			Properties map[string]json.RawMessage
			Required   []string
		}
		Meta struct {
			Kind        string          `json:"codex_approval_kind"`
			Tool        string          `json:"tool_name"`
			Description string          `json:"tool_description"`
			Params      json.RawMessage `json:"tool_params"`
			Persist     json.RawMessage
		} `json:"_meta"`
	}
	if json.Unmarshal(raw, &r) != nil || r.ServerName == "" || r.Mode != "form" || r.Meta.Kind != "mcp_tool_call" || r.Meta.Tool == "" || r.RequestedSchema.Type != "object" || r.RequestedSchema.Properties == nil || len(r.RequestedSchema.Properties) != 0 || len(r.RequestedSchema.Required) != 0 {
		return permissionChoices{}, false
	}
	target := r.ServerName + " / " + r.Meta.Tool
	p := permissionPrompt("调用 MCP 工具", strings.Join([]string{target, r.Message, r.Meta.Description, permissionInput(r.Meta.Params)}, "\n"))
	p.add("允许一次", "仅本次调用", object{"action": "accept", "content": object{}})
	var grant string
	var grants []string
	if json.Unmarshal(r.Meta.Persist, &grant) == nil {
		grants = []string{grant}
	} else {
		_ = json.Unmarshal(r.Meta.Persist, &grants)
	}
	for _, scope := range grants {
		label := map[string]string{"session": "本会话允许", "always": "始终允许"}[scope]
		detail := target
		if scope == "always" {
			detail += " · Codex 将保存此工具的授权"
		}
		if p.replies[label] == nil {
			p.add(label, detail, object{"action": "accept", "content": object{}, "_meta": object{"persist": scope}})
		}
	}
	p.add("拒绝", "不执行此次调用", object{"action": "decline"})
	p.add("取消本轮", "停止此次请求", object{"action": "cancel"})
	return p, true
}

func isApproval(method string) bool {
	return method == codexMCPApproval || method == "item/commandExecution/requestApproval" || method == "item/fileChange/requestApproval" || method == "item/permissions/requestApproval"
}
func (a *session) approveRequest(f frame) (action, bool, string) {
	var r struct {
		ThreadID, TurnID, ItemID, Command, Cwd, Reason, GrantRoot  string
		Permissions, AdditionalPermissions, NetworkApprovalContext json.RawMessage
		AvailableDecisions                                         []json.RawMessage
	}
	if a.restrictedContext() || a.State != "running" || a.ExecutionID == "" || json.Unmarshal(f.Params, &r) != nil || r.ThreadID != a.Thread || r.TurnID != a.Turn || (f.Method != codexMCPApproval && r.ItemID == "") || len(f.ID) == 0 {
		return action{}, true, "无法确认本次授权来源，未代为批准"
	}
	key := string(f.ID)
	if a.requests == nil {
		a.requests = map[string]string{}
	}
	if a.requests[key] != "" {
		return action{}, false, ""
	}
	title := "执行命令"
	detail := strings.Join([]string{r.Cwd, r.Command, r.Reason, permissionInput(r.NetworkApprovalContext), permissionInput(r.AdditionalPermissions)}, "\n")
	if f.Method == "item/fileChange/requestApproval" {
		title = "修改文件"
		detail = strings.TrimSpace(r.GrantRoot + "\n" + r.Reason)
		if idx, ok := a.index[a.Turn+"/"+r.ItemID]; ok {
			detail += "\n" + a.Items[idx].Text
		}
	}
	p := permissionPrompt(title, strings.TrimSpace(detail))
	if f.Method == "item/commandExecution/requestApproval" && r.Command != "" {
		p.question.Execution = &ApprovalCommand{r.Command, r.Cwd, r.Reason, strings.TrimSpace(permissionInput(r.NetworkApprovalContext) + "\n" + permissionInput(r.AdditionalPermissions))}
	}
	if f.Method == codexMCPApproval {
		var ok bool
		p, ok = mcpPermission(f.Params)
		if !ok {
			return action{}, true, "此 MCP 请求需要其他表单或登录验证，未代为批准"
		}
	} else if f.Method == "item/permissions/requestApproval" {
		if len(r.Permissions) == 0 {
			return action{}, true, "未收到完整权限范围，无法确认"
		}
		p = permissionPrompt("申请额外权限", strings.TrimSpace(r.Cwd+"\n"+r.Reason+"\n"+permissionInput(r.Permissions)))
		p.add("仅本轮允许", "仅限所列范围", object{"permissions": r.Permissions, "scope": "turn"})
		p.add("本会话允许", "仅限所列范围", object{"permissions": r.Permissions, "scope": "session"})
		p.add("拒绝", "", object{"permissions": object{}, "scope": "turn"})
	} else {
		opts := r.AvailableDecisions
		if opts == nil {
			opts = []json.RawMessage{encode("accept"), encode("acceptForSession"), encode("decline"), encode("cancel")}
		}
		for _, opt := range opts {
			var value string
			if json.Unmarshal(opt, &value) == nil {
				label := map[string]string{"accept": "允许一次", "acceptForSession": "本会话允许", "decline": "拒绝", "cancel": "取消本轮"}[value]
				p.add(label, map[string]string{"accept": "仅限本次请求", "acceptForSession": "按原生规则在本会话内生效", "decline": "拒绝本次请求", "cancel": "停止本轮执行"}[value], object{"decision": value})
			} else {
				var rule map[string]json.RawMessage
				if json.Unmarshal(opt, &rule) == nil && (rule["acceptWithExecpolicyAmendment"] != nil || rule["applyNetworkPolicyAmendment"] != nil) {
					p.add("按所示规则更新策略", string(opt), object{"decision": opt})
				}
			}
		}
	}
	if len(p.replies) == 0 {
		return action{}, true, "当前版本无法转发该授权类型，未替你选择"
	}
	d := Decision{Access: a.Access, ID: uid(), Kind: "question", SessionID: a.ID, ExecutionID: a.ExecutionID, Turn: a.Turn, Revision: 1, Blocking: true, Permission: true, State: "pending", Questions: []Question{p.question}, Origin: a.permissionSource()}
	d.Scope = digest(encode([]any{a.ID, a.Thread, a.TaskID, a.ExecutionID, a.Turn, d.ID, key, f.Method, f.Params}))
	if a.approvals == nil {
		a.approvals = map[string]map[string]object{}
	}
	a.approvals[d.ID] = p.replies
	a.requests[key] = d.ID
	a.Decisions = append(a.Decisions, d)
	return action{}, true, ""
}
