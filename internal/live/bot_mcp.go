package live

import (
	"context"
	"crypto/subtle"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"os/exec"
	"reflect"
	"slices"
	"strings"
	"sync"
	"sync/atomic"
	"time"
)

// Each coordinator owns a fresh endpoint. No MCP identity is deserialized from the UI.
type coordinator struct {
	question       *factRequest
	check          *workCheck
	analysis       bool
	routes         map[string]toolRoute
	peers          []*botPeer
	owner          ProjectBot
	allowed        map[string][]string
	loaded         map[string]bool
	grants         map[string]*dtsGrant
	identified     bool
	query          dtsTurn
	report         *synthesis
	done           chan struct{}
	newPlan        Batch
	direct         bool
	handled        string
	sources, prior []string
	snapshot       Batch
	created        string

	host                            *Service
	run, project, conversation, bot string
	input                           PlanIntent
	url, token                      string
	tools                           map[string]object
	ready                           atomic.Bool
	calls                           sync.Mutex
}

func tool(name, description string, props object, required ...string) object {
	schema := object{"type": "object", "properties": props, "additionalProperties": false}
	if len(required) > 0 {
		schema["required"] = required
	}
	return object{"name": name, "description": description, "inputSchema": schema}
}
func (m *coordinator) defineTools() {
	if m.check != nil {
		m.tools = checkTools()
		return
	}
	if m.analysis {
		m.tools = assistantTools()
		return
	}
	str := object{"type": "string"}
	if m.question != nil {
		m.tools = map[string]object{
			"get_pending_requests": tool("get_pending_requests", "Read the bound question and available fact references.", object{}),
			"answer_task_question": tool("answer_task_question", "Supply an exact known fact once. Never approve or select a new course of action.", object{"request": str, "fact": str}, "request", "fact"),
		}
		return
	}
	m.tools = map[string]object{
		"dispatch_tasks":  dispatchTool(),
		"create_tasks":    planTool(),
		"list_projects":   tool("list_projects", "Current bound project", object{}),
		"list_agents":     tool("list_agents", "Available project worker IDs", object{}),
		"get_task_status": tool("get_task_status", "Find project tasks and source identifiers, optionally by ID or literal search", object{"batchId": str, "taskId": str, "search": str, "cursor": object{"type": "integer"}}),
		"get_task_result": tool("get_task_result", "Read a verified worker result by exact binding", object{"taskId": str, "executionId": str, "resultId": str}, "taskId", "executionId", "resultId"),
	}
	if m.report != nil {
		m.tools = map[string]object{"get_task_result": m.tools["get_task_result"]}
		return
	}
	m.interactionTools()
	m.tools["wait_for_tasks"] = waitTool()
	m.addQueries()
}
func (m *coordinator) listen(ctx context.Context, cmd *exec.Cmd) (func(), error) {
	ln, e := net.Listen("tcp4", "127.0.0.1:0")
	if e != nil {
		return nil, e
	}
	m.defineTools()
	if m.check != nil {
		if e := m.mountCheck(ctx); e != nil {
			ln.Close()
			return nil, e
		}
	} else if cmd == nil && !m.analysis {
		if e := m.mount(ctx); e != nil {
			ln.Close()
			return nil, e
		}
	}
	m.url = "http://" + ln.Addr().String() + "/mcp"
	m.token = uid() + uid()
	if cmd != nil {
		cmd.Env = isolatedEnv("ARGUS_MCP_TOKEN=", "NODE_OPTIONS=", "NODE_PATH=")
	}
	srv := &http.Server{ReadHeaderTimeout: 4 * time.Second, ReadTimeout: 10 * time.Second, IdleTimeout: 15 * time.Second, Handler: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if ctx.Err() != nil || r.Host != ln.Addr().String() || r.URL.RequestURI() != "/mcp" || r.Header.Get("Origin") != "" || subtle.ConstantTimeCompare([]byte(r.Header.Get("Authorization")), []byte("Bearer "+m.token)) != 1 {
			http.NotFound(w, r)
			return
		}
		if r.Method != "POST" {
			w.Header().Set("Allow", "POST")
			w.WriteHeader(405)
			return
		}
		m.rpc(w, r)
	})}
	go srv.Serve(ln)
	return func() { m.ready.Store(false); srv.Close(); m.calls.Lock(); m.calls.Unlock() }, nil
}
func (m *coordinator) config() object {
	return object{"url": m.url, "enabled": true, "required": true, "http_headers": object{"Authorization": "Bearer " + m.token}, "default_tools_approval_mode": "approve"}
}
func (m *coordinator) rpc(w http.ResponseWriter, r *http.Request) {
	serveTools(w, r, m.queryTools(), &m.calls, m.call, m)
}
func serveTools(w http.ResponseWriter, r *http.Request, available map[string]object, mu *sync.Mutex, invoke func(string, json.RawMessage) (object, error), owner ...*coordinator) {
	var in struct {
		JSONRPC, Method string
		ID              json.RawMessage
		Params          struct {
			ProtocolVersion, Name string
			Arguments             json.RawMessage
		}
	}
	d := json.NewDecoder(http.MaxBytesReader(w, r.Body, 256<<10))
	if d.Decode(&in) != nil || d.Decode(new(any)) != io.EOF || in.JSONRPC != "2.0" {
		w.WriteHeader(400)
		return
	}
	if len(in.ID) == 0 {
		w.WriteHeader(202)
		return
	}
	out := object{"jsonrpc": "2.0", "id": in.ID}
	switch in.Method {
	case "initialize":
		version := in.Params.ProtocolVersion
		switch version {
		case "2025-03-26", "2025-06-18", "2025-11-25":
		default:
			version = "2025-11-25"
		}
		out["result"] = object{"protocolVersion": version, "capabilities": object{"tools": object{}}, "serverInfo": object{"name": "argus", "version": "1"}}
	case "notifications/initialized", "ping":
		out["result"] = object{}
	case "tools/list":
		var names []string
		for k := range available {
			names = append(names, k)
		}
		slices.Sort(names)
		var tools []object
		for _, name := range names {
			tools = append(tools, available[name])
		}
		out["result"] = object{"tools": tools}
	case "tools/call":
		mu.Lock()
		defer mu.Unlock()
		var data object
		var err error
		name := in.Params.Name
		if len(owner) > 0 && (name == queryList || name == queryDetail) {
			m := owner[0]
			t := &m.query
			if t.requests == nil {
				t.requests = map[string]bool{}
			}
			key := digest(in.ID)
			if t.requests[key] || len(t.requests) >= 12 {
				err = stale
			} else {
				t.requests[key] = true
				data, err = invoke(name, in.Params.Arguments)
			}
			m.host.mu.Lock()
			if !m.currentQuery(m.grants[name], true) {
				data, err = nil, stale
			}
			m.host.mu.Unlock()
		} else {
			data, err = invoke(name, in.Params.Arguments)
		}
		if err != nil {
			data = object{"error": "请求未受理，请核对当前任务、选择及权限，不得重复提交"}
			if name == queryList || name == queryDetail {
				data = object{"error": "只读取数未完成，请核对授权、账号、范围和额度，或手动提供材料。不得视为无匹配记录。"}
			}
		}
		out["result"] = object{"isError": err != nil, "structuredContent": data, "content": []object{{"type": "text", "text": string(encode(data))}}}
	default:
		out["error"] = object{"code": -32601, "message": "unsupported method"}
	}
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(out)
}
func (m *coordinator) verify(origin, url string, tools map[string]json.RawMessage) bool {
	if origin != strings.TrimSuffix(m.url, "/mcp") || url != "" && url != m.url || len(tools) != len(m.tools) {
		return false
	}
	for k, t := range m.tools {
		var got struct {
			Name        string
			InputSchema object
		}
		if json.Unmarshal(tools[k], &got) != nil || got.Name != k {
			return false
		}
		var expected object
		if json.Unmarshal(encode(t["inputSchema"]), &expected) != nil || !reflect.DeepEqual(got.InputSchema, expected) {
			return false
		}
	}
	return true
}
func (m *coordinator) call(name string, args json.RawMessage) (object, error) {
	if !m.ready.Load() || m.tools[name] == nil {
		return nil, stale
	}
	if len(args) == 0 {
		args = json.RawMessage("{}")
	}
	var values map[string]json.RawMessage
	if json.Unmarshal(args, &values) != nil || values == nil {
		return nil, stale
	}
	// serveTools serializes calls for this turn. An accepted dispatch owns
	// its wake, so late status requests need no scheduler or upstream read.
	// Keep explicit subscriptions for clients using the earlier contract.
	if m.handled == "dispatch" && name != "wait_for_tasks" {
		return object{"status": "turnEnded", "terminal": true, "completion": "event", "next": "Reply now. No further tools this turn."}, nil
	}
	if m.check != nil {
		return m.checkCall(name, args)
	}
	if route, ok := m.routes[name]; ok {
		return m.forward(route, args)
	}
	props := m.tools[name]["inputSchema"].(object)["properties"].(object)
	for key := range values {
		if props[key] == nil {
			return nil, stale
		}
	}
	if m.analysis {
		return m.readProject(name, args)
	}
	s := m.host
	s.mu.Lock()
	a := s.sessions[m.run]
	live := !s.closed && !s.broken && a != nil && a.coordinator == m && a.ExecutionID != "" && a.Discussion == m.conversation && a.ProjectID == m.project
	s.mu.Unlock()
	if !live {
		return nil, unavailable
	}
	start := time.Now()
	data, e := m.execute(name, args)
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return nil, unavailable
	}
	if name == "create_tasks" && e == nil && data["status"] == "accepted" {
		name = "create_tasks + dispatch_tasks"
	}
	status := "已返回"
	if e != nil {
		status = "未受理"
	} else if name == queryList || name == queryDetail {
		status = fmt.Sprintf("%s · %d 条 · 仅作资料", data["sourceRef"], data["count"])
	}
	_, err := s.db.Exec("INSERT INTO bot_messages(id,conversation,kind,body,ref) VALUES(?,?,'activity',?,?)", uid(), m.conversation, fmt.Sprintf("Argus MCP · %s · %s · %dms", name, status, time.Since(start).Milliseconds()), m.run)
	return data, errors.Join(e, err)
}
func (m *coordinator) execute(name string, args json.RawMessage) (object, error) {
	if name == queryList || name == queryDetail {
		return m.fetchDTS(name, args)
	}
	if m.query.used && name != "list_projects" && name != "list_agents" && name != "get_task_status" && name != "get_task_result" {
		return nil, stale
	}
	s := m.host
	switch name {
	case "get_pending_requests", "answer_task_question":
		return m.answerFact(name, args)
	case "wait_for_tasks":
		return m.subscribe(args)
	case "request_approval", "continue_task":
		return m.interact(name, args)
	case "dispatch_tasks":
		return m.dispatchTasks(args)
	case "create_tasks":
		return m.createTasks(args)
	case "list_projects":
		s.mu.Lock()
		defer s.mu.Unlock()
		p, e := s.botProject(m.project)
		if e != nil {
			return nil, e
		}
		return object{"projectId": p.ID, "name": p.Name}, nil
	case "list_agents":
		workers, e := s.WorkerPrograms()
		if e != nil {
			return nil, e
		}
		ids := []string{}
		if m.owner.hostID() == "codex" {
			ids = append(ids, "codex")
		} else if s.catalog != nil {
			for _, i := range s.catalog.Preferred(func(id string) bool { return id == "codex" }) {
				if i.Usable() {
					ids = append(ids, "codex")
					break
				}
			}
		}
		for _, w := range workers {
			if w.Usable() && !slices.Contains(ids, w.Agent) {
				ids = append(ids, w.Agent)
			}
		}
		return object{"workerIds": ids}, nil
	}
	var q struct {
		BatchID, TaskID, ExecutionID, ResultID, Search string
		Cursor                                         int
	}
	if json.Unmarshal(args, &q) != nil || q.Cursor < 0 {
		return nil, stale
	}
	if m.report != nil && !slices.Contains(m.report.ids, q.TaskID) {
		return nil, stale
	}
	rows, e := s.BotBatches(m.bot)
	if e != nil {
		return nil, e
	}
	items := []object{}
	pos := 0
	for _, b := range rows {
		if b.ProjectID != m.project || q.BatchID != "" && q.BatchID != b.ID {
			continue
		}
		for _, t := range b.Tasks {
			if q.TaskID != "" && q.TaskID != t.ID {
				continue
			}
			if name == "get_task_result" {
				if t.ID == q.TaskID && q.ExecutionID == t.ExecutionID && q.ResultID != "" && t.ResultID == q.ResultID && t.hasReceipt() {
					if m.report != nil {
						for _, ref := range m.report.evidence {
							if ref.TaskID == t.ID && ref.ExecutionID == t.ExecutionID && ref.ResultID == t.ResultID && ref.SessionID == t.SessionID {
								return object{"taskId": t.ID, "executionId": t.ExecutionID, "resultId": t.ResultID, "state": t.State, "review": t.reviewFacts(), "summary": evidenceExcerpt(t.Summary, 40, 4000)}, nil
							}
						}
						return nil, stale
					}
					return object{"taskId": t.ID, "executionId": t.ExecutionID, "resultId": t.ResultID, "state": t.State, "review": t.reviewFacts(), "summary": taskBrief(t.Summary), "checks": t.Checks}, nil
				}
				continue
			}
			if q.Search != "" && !strings.Contains(t.Title, q.Search) && !b.references(t, q.Search) {
				continue
			}
			pos++
			if pos <= q.Cursor {
				continue
			}
			if len(items) == 20 {
				return object{"items": items, "cursor": pos - 1}, nil
			}
			if t.State == "interrupted" && t.Stage == "未发送" {
				items = append(items, object{"batchId": b.ID, "taskId": t.ID, "executionId": t.ExecutionID, "state": t.State, "stage": "not_sent", "analysisAvailable": false, "reason": t.Summary})
				continue
			}
			items = append(items, object{"stage": t.Stage, "batchId": b.ID, "version": b.Version, "revision": b.Revision, "taskId": t.ID, "title": t.Title, "state": t.State, "executionId": t.ExecutionID, "sessionId": t.SessionID, "resultId": t.ResultID, "worker": t.Agent})
		}
	}
	if name != "get_task_status" {
		return nil, stale
	}
	if m.created == "" {
		body, ref := describeTasks(rows, m.input.Text)
		s.mu.Lock()
		if !s.closed {
			_, _ = s.db.Exec("INSERT OR IGNORE INTO bot_messages(id,conversation,kind,body,ref) VALUES(?,?,'query',?,?)", m.run+"-status", m.conversation, body, ref)
		}
		s.mu.Unlock()
	}
	return object{"items": items}, nil
}
