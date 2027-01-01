package live

import (
	"argus.local/desktop/internal/agent"
	"context"
	"encoding/json"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"time"
)

// Read only the method discriminators and their referenced parameter types.
// Other definitions can contain examples and names of unrelated methods.
type properties map[string]json.RawMessage
type protocolSchema struct {
	Properties  properties
	Definitions map[string]struct{ Properties properties }
	OneOf       []struct {
		Properties struct {
			Method struct {
				Enum  []string
				Const string
			}
			Params struct {
				Ref string `json:"$ref"`
			}
		}
	}
}

func loadSchema(root, file string) protocolSchema {
	f, e := os.Open(filepath.Join(root, file+".json"))
	if e != nil {
		return protocolSchema{}
	}
	defer f.Close()
	if info, e := f.Stat(); e != nil || info.Size() > 12<<20 {
		return protocolSchema{}
	}
	var s protocolSchema
	if json.NewDecoder(f).Decode(&s) != nil {
		return protocolSchema{}
	}
	return s
}
func (p properties) has(keys ...string) bool {
	if p == nil {
		return false
	}
	for _, key := range keys {
		if p[key] == nil {
			return false
		}
	}
	return true
}
func (s protocolSchema) method(name string, keys ...string) bool {
	for _, variant := range s.OneOf {
		p := variant.Properties
		if p.Method.Const == name || (len(p.Method.Enum) == 1 && p.Method.Enum[0] == name) {
			if len(keys) == 0 {
				return true
			}
			ref := strings.TrimPrefix(p.Params.Ref, "#/definitions/")
			return s.Definitions[ref].Properties.has(keys...)
		}
	}
	return false
}

func (c codexAdapter) Inspect(ctx context.Context, info agent.Installation) agent.Installation {
	info.Reason = "无法读取本机程序版本，请检查安装"
	dir, err := os.MkdirTemp("", "argus-protocol-")
	if err != nil {
		return info
	}
	defer os.RemoveAll(dir)
	command := func(args ...string) *exec.Cmd {
		cmd := agentCommand(ctx, info.Path, args...)
		prepare(cmd)
		cmd.Dir = dir
		cmd.WaitDelay = time.Second
		return cmd
	}
	v, err := command("--version").Output()
	fields := strings.Fields(string(v))
	if err != nil || len(fields) < 2 || fields[0] != "codex-cli" || len(fields[1]) > 100 {
		return info
	}
	info.Version = fields[1]
	info.Reason = "本机 CLI 未提供可用协议描述，请检查安装或升级"
	root := filepath.Join(dir, "protocol")
	if command("app-server", "generate-json-schema", "--experimental", "--out", root).Run() != nil {
		root = filepath.Join(dir, "stable")
		if command("app-server", "generate-json-schema", "--out", root).Run() != nil {
			return info
		}
	}
	req := loadSchema(root, "ClientRequest")
	notes := loadSchema(root, "ServerNotification")
	reverse := loadSchema(root, "ServerRequest")
	info.DeclaresRename = req.method("thread/name/set", "threadId", "name")
	info.DeclaresQuestions = reverse.method("item/tool/requestUserInput", "threadId", "questions")
	response := func(name string) bool {
		return loadSchema(root, "v2/"+name+"Response").Properties.has("sandbox", "model", "modelProvider", "cwd", "approvalPolicy", "thread")
	}
	f := &info.Features
	f.Permission = true
	f.ComposerPredictions = req.method("thread/sample", "threadId", "expectedTurnId", "prompt", "threadSource", "turnTrigger", "effort", "disableMcp", "interruptOnCancel", "responsesapiClientMetadata") &&
		req.method("thread/sample/cancel", "requestId") && loadSchema(root, "v2/ThreadSampleResponse").Properties.has("sourceTurnId", "text")
	f.ReviewInput = req.method("review/start", "threadId", "target")
	f.CompactInput = req.method("thread/compact/start", "threadId")
	f.SkillInput = req.method("skills/list", "cwds", "forceReload") && nativeInput(root, "skill")
	f.MentionInput = nativeInput(root, "mention")
	info.Tools = "原生权限 · 命令、文件和权限请求在会话确认"
	f.NativeProjects = req.method("project/list", "limit", "cursor") && req.method("thread/list", "projectId")
	f.BotProjects = f.NativeProjects && req.method("project/create", "name", "roots", "metadata", "idempotencyKey") && req.method("project/read", "projectId") && req.method("thread/start", "projectId")
	f.MoveProject = f.BotProjects && req.method("thread/metadata/update", "threadId", "projectId")
	f.ReadOnly = req.method("config/read", "cwd", "includeLayers") &&
		req.method("thread/start", "config", "cwd", "sandbox", "approvalPolicy", "developerInstructions", "environments") &&
		req.method("turn/start", "environments") && response("ThreadStart") &&
		req.method("mcpServerStatus/list", "threadId", "limit", "detail", "cursor")
	if !f.ReadOnly {
		info.Reason = "无法核对执行环境或 MCP 协议能力，暂不可发送"
		return info
	}
	f.Text = req.method("initialize", "clientInfo", "capabilities") && req.method("account/read", "refreshToken") &&
		req.method("turn/start", "input", "threadId", "clientUserMessageId") &&
		notes.method("item/completed", "threadId", "turnId", "item") && notes.method("turn/completed", "threadId", "turn")
	if !f.Text {
		info.Reason = "缺少基础通信、消息回显或完成事件，请升级 CLI"
		return info
	}
	f.Questions = info.DeclaresQuestions && reverse.method("item/tool/requestUserInput", "turnId", "itemId") && req.method("turn/start", "collaborationMode") && loadSchema(root, "ToolRequestUserInputResponse").Properties.has("answers")
	f.Queue = true
	f.Stream = notes.method("item/agentMessage/delta", "threadId", "turnId", "itemId", "delta")
	f.Steer = req.method("turn/steer", "threadId", "input", "expectedTurnId", "clientUserMessageId")
	f.Interrupt = req.method("turn/interrupt", "threadId", "turnId")
	f.Resume = req.method("thread/resume", "config", "threadId", "model", "cwd", "sandbox", "approvalPolicy", "developerInstructions") &&
		req.method("thread/read", "includeTurns", "threadId") && response("ThreadResume")
	f.SessionAccess = f.Resume && req.method("thread/start", "ephemeral") && req.method("thread/unsubscribe", "threadId") &&
		req.method("thread/settings/update", "threadId", "sandboxPolicy", "approvalPolicy", "permissions") && notes.method("thread/settings/updated", "threadId", "threadSettings")
	f.Effort = req.method("turn/start", "effort")
	f.ModelSwitch = f.Resume && req.method("turn/start", "model")
	f.StructuredEdit = f.Resume && req.method("turn/start", "outputSchema")
	f.WorkerTools = f.ReadOnly && req.method("thread/start", "dynamicTools") && reverse.method("item/tool/call", "tool", "arguments", "threadId", "turnId", "callId")
	f.ProjectRead = f.ReadOnly
	f.Propose = f.StructuredEdit
	f.Apply = f.StructuredEdit
	f.Verify = f.StructuredEdit
	f.Pagination = f.Resume && req.method("thread/resume", "excludeTurns") &&
		req.method("thread/turns/list", "threadId", "cursor", "sortDirection", "itemsView", "limit") &&
		loadSchema(root, "v2/ThreadTurnsListResponse").Properties.has("data", "nextCursor")
	info.Reason = ""
	return discoverModels(ctx, info)
}
