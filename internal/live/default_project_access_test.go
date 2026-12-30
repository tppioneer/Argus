package live

import (
	"argus.local/desktop/internal/agent"
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"slices"
	"sync"
	"testing"
	"time"
)

func TestDefaultProjectExplicitAndUpgradeCleanup(t *testing.T) {
	// Fresh profile: do not auto-register ~/.argus/conversation.
	root := t.TempDir()
	s, err := open(root, nil)
	if err != nil {
		t.Fatal(err)
	}
	snap, err := s.Snapshot()
	if err != nil || len(snap.Projects) != 0 {
		t.Fatal("fresh profile should have no auto-registered default project", len(snap.Projects), err)
	}
	// Explicit "使用默认目录" registers once and is idempotent.
	pid, err := s.UseDefaultProject()
	if err != nil || pid == "" {
		t.Fatal("explicit default project", pid, err)
	}
	again, err := s.UseDefaultProject()
	if err != nil || again != pid || len(s.projects) != 1 {
		t.Fatal("idempotent default project", again, len(s.projects), err)
	}
	// Removing default project and restarting does not auto-restore it.
	if err = s.RemoveProject(pid); err != nil {
		t.Fatal(err)
	}
	Close(s)
	s, err = open(root, nil)
	if err != nil {
		t.Fatal(err)
	}
	snap, err = s.Snapshot()
	Close(s)
	if err != nil || len(snap.Projects) != 0 {
		t.Fatal("removed default project should stay removed across restart", len(snap.Projects), err)
	}

	// Upgrade v19 -> v20 removes unused auto-generated default conversation project,
	// while preserving user's own repo named "conversation" and any used default project.
	upRoot := t.TempDir()
	dbDir := filepath.Join(upRoot, "db")
	defaultDir := filepath.Join(upRoot, "conversation")
	userRepo := filepath.Join(t.TempDir(), "conversation")
	for _, d := range []string{dbDir, defaultDir, userRepo} {
		if err = os.MkdirAll(d, 0700); err != nil {
			t.Fatal(err)
		}
	}
	db, err := sql.Open("sqlite", filepath.Join(dbDir, "codex.db"))
	if err != nil {
		t.Fatal(err)
	}
	fullV19 := schema + workbenchSchema + decisionSchema + turnsSchema + receiptSchema + botSchema + batchSchema +
		allocationSchema + agentPrefsSchema + catalogSchema + bindingSchema + conversationSchema + botWakeSchema +
		`CREATE TABLE sent_images(session TEXT NOT NULL REFERENCES live_sessions(id) ON DELETE CASCADE,message TEXT NOT NULL,ordinal INTEGER NOT NULL,data BLOB NOT NULL,PRIMARY KEY(session,message,ordinal));
		ALTER TABLE bot_conversations ADD COLUMN removed INTEGER NOT NULL DEFAULT 0;` +
		subscriptionSchema + boardSchema + removalSchema + botBoardSchema + cleanupSchema + `PRAGMA user_version=19;`
	if _, err = db.Exec(fullV19); err != nil {
		t.Fatal(err)
	}
	if _, err = db.Exec("INSERT INTO live_projects VALUES('auto-def',?,?),('user-conv',?,?)",
		defaultDir, identity(defaultDir), userRepo, identity(userRepo)); err != nil {
		t.Fatal(err)
	}
	if err = db.Close(); err != nil {
		t.Fatal(err)
	}
	s, err = open(upRoot, nil)
	if err != nil {
		t.Fatal(err)
	}
	snap, err = s.Snapshot()
	Close(s)
	if err != nil || len(snap.Projects) != 1 || snap.Projects[0].ID != "user-conv" || snap.Projects[0].Name != "conversation" {
		t.Fatal("upgrade should clean only unused internal default project", snap.Projects, err)
	}
}

type agyYoloFixture struct{}

func (agyYoloFixture) ID() string { return "agy" }
func (agyYoloFixture) Discover() []agent.Installation {
	return []agent.Installation{{Agent: "agy", Path: os.Args[0]}}
}
func (agyYoloFixture) Inspect(_ context.Context, i agent.Installation) agent.Installation {
	i.Version = "1.6.6"
	i.Protocol = "ACP v1"
	i.AccessModes = []string{"default", "accept-edits", "auto", "plan", "yolo"}
	i.DefaultModel = "fixture"
	i.Models = []string{"fixture"}
	i.Features = agent.Features{SessionAccess: true, Resume: true, Text: true, ReadOnly: true, Queue: true, Steer: true, Interrupt: true, Questions: true, Permission: true}
	return i
}

func TestAgyDefaultYoloAndSingleOverride(t *testing.T) {
	if os.Getenv("ARGUS_AGY_YOLO_PEER") == "1" {
		dec, enc := json.NewDecoder(os.Stdin), json.NewEncoder(os.Stdout)
		tid := fmt.Sprintf("agy-thread-%d", os.Getpid())
		for {
			var req struct {
				ID     int
				Method string
				Params json.RawMessage
			}
			if dec.Decode(&req) != nil {
				os.Exit(0)
			}
			var res object
			switch req.Method {
			case "initialize":
				res = object{"protocolVersion": 1, "agentInfo": object{"name": "Antigravity ACP Server"}, "agentCapabilities": object{"loadSession": true}}
			case "session/new":
				res = object{
					"sessionId": tid,
					"configOptions": []object{
						{"id": "model", "currentValue": "fixture"},
					},
					"modes": object{
						"currentModeId": "default",
						"availableModes": []object{
							{"id": "default"}, {"id": "accept-edits"}, {"id": "auto"}, {"id": "plan"},
						},
					},
				}
			case "session/prompt":
				enc.Encode(object{"jsonrpc": "2.0", "method": "session/update", "params": object{
					"sessionId": tid,
					"update":    object{"sessionUpdate": "agent_message_chunk", "content": object{"type": "text", "text": "ok"}},
				}})
				res = object{"stopReason": "end_turn"}
			}
			enc.Encode(object{"jsonrpc": "2.0", "id": req.ID, "result": res})
		}
	}
	if !agySupportsYOLO("Flags:\n  --dangerously-skip-permissions  Auto-approve\n  --stdio  Use stdio") {
		t.Fatal("expected --dangerously-skip-permissions detection")
	}
	root := t.TempDir()
	t.Setenv("HOME", root)
	t.Setenv("USERPROFILE", root)
	s, err := open(root, []string{})
	if err != nil {
		t.Fatal(err)
	}
	defer Close(s)
	p := useDefaultProject(t, s)
	s.catalog = agent.New(agyYoloFixture{})
	var mu sync.Mutex
	var launched []bool
	s.connection = func(ctx context.Context, n *nativeTurn) *exec.Cmd {
		mu.Lock()
		launched = append(launched, n.yolo)
		mu.Unlock()
		cmd := exec.CommandContext(ctx, os.Args[0], "-test.run=^TestAgyDefaultYoloAndSingleOverride$")
		cmd.Env = append(os.Environ(), "ARGUS_AGY_YOLO_PEER=1")
		cmd.Dir = n.root
		return cmd
	}
	if err = s.SavePreferences(AgentPreferences{Products: map[string]ProductModels{"agy": {DefaultAccess: "yolo"}}}); err != nil {
		t.Fatal(err)
	}
	runOne := func(access string) View {
		t.Helper()
		id, err := s.Dispatch(Command{ID: uid(), Action: "new", Agent: "agy", Program: os.Args[0], Directory: p.Directory, ProjectID: p.ID, Text: "hi", Access: access})
		if err != nil {
			t.Fatal(err)
		}
		for end := time.Now().Add(8 * time.Second); time.Now().Before(end); {
			snap, _ := s.Snapshot()
			for _, v := range snap.Sessions {
				if v.ID == id && v.State == "ready" {
					return v
				}
			}
			time.Sleep(20 * time.Millisecond)
		}
		t.Fatal("timeout waiting for agy turn")
		return View{}
	}
	// 1. Default saved YOLO applies automatically without specifying Access.
	v1 := runOne("")
	if v1.Notice != "" || v1.Access == nil || v1.Access.Native != "yolo" || v1.Access.Source != "cli" {
		t.Fatal("expected CLI YOLO access", v1.Access, v1.Notice)
	}
	// 2. Single-session override to native launches a non-YOLO process.
	v2 := runOne("native")
	if v2.Notice != "" || v2.Access == nil || v2.Access.Native != "default" || v2.Access.Source != "acp" {
		t.Fatal("expected native ACP access on override", v2.Access, v2.Notice)
	}
	// 3. Disabling YOLO in preferences restores non-YOLO for subsequent new sessions.
	if err = s.SavePreferences(AgentPreferences{Products: map[string]ProductModels{"agy": {DefaultAccess: ""}}}); err != nil {
		t.Fatal(err)
	}
	v3 := runOne("")
	if v3.Notice != "" || v3.Access == nil || v3.Access.Native != "default" || v3.Access.Source != "acp" {
		t.Fatal("expected native ACP access after disabling preference", v3.Access, v3.Notice)
	}
	mu.Lock()
	got := slices.Clone(launched)
	mu.Unlock()
	if !slices.Equal(got, []bool{true, false, false}) {
		t.Fatal("expected launch YOLO sequence [true false false], got", got)
	}
}

func TestZCodeProbeAccessModesFor421And424(t *testing.T) {
	if os.Getenv("ARGUS_ZCODE_PROBE_PEER") == "1" {
		dec, enc := json.NewDecoder(os.Stdin), json.NewEncoder(os.Stdout)
		mode := "plan"
		rev := int64(0)
		work := os.Getenv("ARGUS_ZCODE_PROBE_DIR")
		snapshot := func() object {
			return object{
				"protocol": object{"name": "ZCode Protocol", "version": 1},
				"session":  object{"sessionId": "probe-1", "mode": mode, "status": "idle", "workspace": object{"workspacePath": work, "workspaceKey": work}},
				"settings": object{"permission": object{"mode": mode}},
				"runtime":  object{"eventSeq": rev, "stateRevision": rev},
			}
		}
		for {
			var f frame
			if dec.Decode(&f) != nil {
				os.Exit(0)
			}
			var res object
			switch f.Method {
			case "session/create":
				res = snapshot()
			case "session/setMode":
				var p struct {
					Mode             string
					ExpectedRevision int64
				}
				_ = json.Unmarshal(f.Params, &p)
				if p.ExpectedRevision != rev {
					os.Exit(2)
				}
				mode = p.Mode
				rev++
				res = snapshot()
			case "session/subscribe":
				res = object{"sessionId": "probe-1", "eventSeq": rev, "snapshot": snapshot()}
			}
			enc.Encode(object{"id": f.ID, "result": res})
		}
	}
	for _, ver := range []string{"4.2.1", "4.2.4"} {
		t.Run(ver, func(t *testing.T) {
			dir := t.TempDir()
			cmd := exec.Command(os.Args[0], "-test.run=^TestZCodeProbeAccessModesFor421And424$")
			cmd.Env = append(os.Environ(), "ARGUS_ZCODE_PROBE_PEER=1", "ARGUS_ZCODE_PROBE_DIR="+dir)
			c, err := startACP(cmd)
			if err != nil {
				t.Fatal(err)
			}
			defer c.close()
			p := zPeer{pipe: c, desktop: true}
			var snap zSnapshot
			if err = p.call("session/create", object{"workspace": zWorkspace(dir), "mode": "plan", "persistence": "deferred"}, &snap); err != nil {
				t.Fatal(err)
			}
			modes, issue := p.probeAccessModes(dir, snap)
			if issue != "" || !slices.Contains(modes, "yolo") || !slices.Contains(modes, "build") {
				t.Fatal(ver, modes, issue)
			}
			inst := agent.Installation{Agent: "zcode", Version: ver, AccessModes: modes, AccessIssue: issue}
			configureAccess(&inst)
			if !inst.Features.SessionAccess || !allowsAccess(inst, "yolo") || !allowsAccess(inst, "build") {
				t.Fatal(ver, inst.Features.SessionAccess, inst.AccessModes)
			}
		})
	}
}
