// Package live owns real Agent sessions. The demo engine has no access to these tables.
package live

import (
	"argus.local/desktop/internal/agent"
	"argus.local/desktop/internal/profile"
	"context"
	"crypto/rand"
	"crypto/sha256"
	"database/sql"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"slices"
	"sync"
	"time"

	_ "modernc.org/sqlite"
)

type DispatchCard struct {
	Requirement                   string   `json:",omitempty"`
	Originals                     []string `json:",omitempty"`
	Sources, Checks, Dependencies []string
	Decision                      string
}
type Item struct {
	GoalReview                                       string          `json:",omitempty"`
	TestReport                                       *testReport     `json:",omitempty"`
	AssistantOrigin                                  string          `json:",omitempty"`
	References                                       []ToolReference `json:",omitempty"`
	ACPReceipt                                       *promptReceipt  `json:",omitempty"`
	ReceivedAt                                       int64           `json:",omitempty"`
	ElapsedMs                                        int64           `json:",omitempty"`
	Effort                                           string          `json:",omitempty"`
	EffortModel                                      string          `json:",omitempty"`
	NativeTextHash                                   string          `json:",omitempty"`
	Model                                            string          `json:",omitempty"`
	Files                                            []Attachment    `json:",omitempty"`
	ID, Native, Turn, Role, Text, State, ExecutionID string
	Assignment                                       *DispatchCard `json:",omitempty"`
}
type Session struct {
	Habits                                                                                        []habitSample    `json:",omitempty"`
	HandoffReview                                                                                 string           `json:",omitempty"`
	BotOwner, GroupState, GroupContainer, GroupScope                                              string           `json:",omitempty"`
	GroupEnabled                                                                                  bool             `json:",omitempty"`
	SteerOnEnter                                                                                  bool             `json:",omitempty"`
	InstallAdvice                                                                                 bool             `json:",omitempty"`
	RenameSpace                                                                                   string           `json:",omitempty"`
	Access                                                                                        *SessionAccess   `json:",omitempty"`
	NativeWorkspace                                                                               bool             `json:",omitempty"`
	ConnectionIssue                                                                               *ConnectionIssue `json:",omitempty"`
	WorkerReview                                                                                  *WorkerReview    `json:",omitempty"`
	MaterialRoot                                                                                  string           `json:",omitempty"`
	MaterialAnalysis                                                                              bool             `json:",omitempty"`
	WorkerOwner, WorkerRevision                                                                   string
	WorkerPolicy                                                                                  ExecutionPolicy
	WorkerAccess                                                                                  string       `json:",omitempty"`
	WorkerWrite                                                                                   bool         `json:",omitempty"`
	WorkerFacts                                                                                   []WorkerFact `json:",omitempty"`
	CodexProject                                                                                  string       `json:",omitempty"`
	Activity                                                                                      int64        `json:",omitempty"`
	Discussion                                                                                    string       `json:",omitempty"`
	ModelChoice                                                                                   string       `json:",omitempty"`
	PreviousModel                                                                                 *priorModel  `json:",omitempty"`
	Namespace, Coverage                                                                           string       `json:",omitempty"`
	Removed, SourceArchived, LocalArchived                                                        bool         `json:",omitempty"`
	Detached                                                                                      bool         `json:",omitempty"`
	ListOrder                                                                                     int64        `json:",omitempty"`
	NativeState, NativeReason                                                                     string       `json:",omitempty"`
	Automatic                                                                                     bool         `json:",omitempty"`
	Isolated                                                                                      bool         `json:",omitempty"`
	Pinned, History                                                                               bool         `json:",omitempty"`
	ListProjectID                                                                                 string       `json:",omitempty"`
	PendingNative                                                                                 bool
	NativeCursor                                                                                  int64
	NativeRequest                                                                                 string
	Ship                                                                                          *GitReceipt
	Deliveries                                                                                    []GitReceipt
	SavedBranch, SavedOrigin                                                                      string
	SubmitPlan                                                                                    *GitPlan
	Archived, Cleaned                                                                             bool
	Origin, LimitReason                                                                           string
	Snapshots                                                                                     []Change
	Imported, Promoted                                                                            bool
	TreeBase                                                                                      string `json:",omitempty"`
	Workspace, TreeKey, TaskBranch                                                                string
	BatchID, TaskID                                                                               string
	Planner                                                                                       bool
	Changes                                                                                       []Change
	Decisions                                                                                     []Decision
	ProjectID, ExecutionID                                                                        string
	Installation                                                                                  agent.Installation
	ID, Title, Directory, Program, Profile, Provider, Model, Version, Thread, Turn, State, Notice string
	Paused                                                                                        bool
	Queue                                                                                         []Item
	Items                                                                                         []Item `json:"-"`
}
type StepProgress struct{ Step, Status string }
type ContextUsage struct{ Used, Capacity int64 }
type View struct {
	PredictionTurn               string         `json:",omitempty"`
	SummaryOnly                  bool           `json:",omitempty"`
	MessageCount                 int            `json:",omitempty"`
	IndexID                      string         `json:",omitempty"`
	Context                      *ContextUsage  `json:",omitempty"`
	Steps                        []StepProgress `json:",omitempty"`
	StartedAt                    int64          `json:",omitempty"`
	AccessChoice                 string         `json:",omitempty"`
	Patch                        *MessagePatch  `json:",omitempty"`
	Timing                       *TurnLatency   `json:",omitempty"`
	LatestReply                  string         `json:",omitempty"`
	LatestCompleted              bool           `json:",omitempty"`
	LatestFailed                 bool           `json:",omitempty"`
	LocalArchiveReason           string
	ArchiveBlock, ArchiveFailure string `json:",omitempty"`
	LocalOption                  bool   `json:",omitempty"`
	Seq                          int64
	Session
	Messages []Item
}
type Snapshot struct {
	Projects  []Project
	Seq       int64
	Programs  []string
	Directory string
	Sessions  []View
}
type Command struct {
	ManualContinuation                                          bool `json:",omitempty"`
	goalReview                                                  string
	restoreTask                                                 *Batch
	coordination                                                *coordination
	AssistantRefs                                               *DraftEvidence `json:",omitempty"`
	analysis                                                    *assistantRun
	follow                                                      *FollowUp
	defaults                                                    map[string]string
	steerOnEnter                                                bool
	Destination                                                 string          `json:",omitempty"`
	References                                                  []ToolReference `json:",omitempty"`
	advice                                                      bool
	Effort                                                      string `json:",omitempty"`
	EffortModel                                                 string `json:",omitempty"`
	Access                                                      string `json:",omitempty"`
	ClientStartMs                                               int64  `json:",omitempty"`
	checkPath                                                   string
	checkMs                                                     int64
	warmSeq                                                     int64
	ObservedSeq                                                 int64 `json:",omitempty"`
	verified                                                    int64
	entered                                                     time.Time
	attempt                                                     *resumeAttempt
	correction                                                  string
	expectedTask                                                string
	expectedRevision                                            int
	Files                                                       []Attachment `json:",omitempty"`
	Isolated                                                    bool         `json:",omitempty"`
	ReadPath                                                    string       `json:",omitempty"`
	Origin, TransferScope                                       string       `json:",omitempty"`
	Agent                                                       string       `json:",omitempty"`
	Model                                                       string       `json:",omitempty"`
	EditPath                                                    string       `json:",omitempty"`
	ProjectID                                                   string       `json:",omitempty"`
	ID, Session, Action, Text, Target, Turn, Program, Directory string
}
type Service struct {
	onPrediction     predictionRecorder
	predicting       bool
	goalQueue        []goalAction
	workDone         chan struct{}
	workStop         chan struct{}
	groupMu          sync.Mutex
	helpers          map[string]*projectHelper
	notifyHelper     func(string)
	closeHelper      func()
	assistantTimer   *time.Timer
	extensions       extensionState
	inputs           inputCatalog
	queryPlans       map[string]dtsPreview
	queries          map[string]*dtsGrant
	renaming         map[string]bool
	sendStage        func(string, string)
	changed          chan struct{}
	boardCache       boardCache
	scans            map[string]catalogBatch
	scanLock         sync.Mutex
	scanning         context.CancelFunc
	turnTail         map[string]chan struct{}
	notifying        bool
	projected        bool
	projectedSeq     int64
	nativeCandidates map[string]nativeRow
	syncProjects     map[string]context.CancelFunc
	syncScopes       map[string]string
	firstTurns       []initialTurn

	integrating        context.CancelFunc
	connection         func(context.Context, *nativeTurn) *exec.Cmd
	prepareProvider    func(string)
	export             func() (string, error)
	loaded, scheduling bool
	mu                 sync.Mutex
	db                 *sql.DB
	pendingProject     Project
	pick               func() (string, error)
	programs           []string
	book               *programBook
	catalog            *agent.Catalog
	projects           []Project
	removedProjects    map[string]Project
	projectRevision    uint64
	directory          string
	sessions           map[string]*session
	order              []string
	seq                int64
	closed, broken     bool
	wg                 sync.WaitGroup
}
type session struct {
	factAttempt  string
	observing    bool
	workerLoaded map[string]bool
	prediction   *composerPrediction
	learning     *habitSample
	threadUsage  *ThreadUsage

	analysis      *assistantRun
	inputCommands []inputCommand
	toolStatus    []sessionTool
	usage         *ContextUsage
	steps         []StepProgress
	startedAt     int64
	accessChoice  string // connection-local intent, never persisted

	requestFull                    bool
	approvals                      map[string]map[string]object
	updates                        []changeSpan
	timing                         turnTiming
	observation                    turnObservation
	mergeBoardAlias                bool
	latestReply                    string
	latestCompleted                bool
	latestFailed                   bool
	coordinator                    *coordinator
	inventoryOK                    bool
	checking                       bool
	archiving                      bool
	cleanupBot                     string
	archiveFailedAt                int64
	pendingAnswer                  *nativeAnswer
	nativeGuide                    *guideSlot
	attachment                     *Change
	stopNative                     chan struct{}
	assignment, limited, limitNote string
	nextCursor                     int
	rotationKey                    string

	initialBatch *Batch
	reviewBatch  *Batch
	checkCancel  context.CancelFunc
	requests     map[string]string
	Session
	states         map[string]string
	link           *link
	index          map[string]int
	nativeActivity int64
	acpSplits      int
	dirty          map[int]bool
	seq            int64
}

const schema = `
CREATE TABLE IF NOT EXISTS live_sessions(id TEXT PRIMARY KEY, data TEXT NOT NULL, seq INTEGER NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS native_thread ON live_sessions(json_extract(data,'$.Profile'),json_extract(data,'$.Thread')) WHERE json_extract(data,'$.Thread')!='';
CREATE TABLE IF NOT EXISTS live_items(session TEXT NOT NULL, position INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY(session,position));
CREATE TABLE IF NOT EXISTS live_operations(id TEXT PRIMARY KEY, session TEXT NOT NULL, digest TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS live_events(seq INTEGER PRIMARY KEY AUTOINCREMENT,session TEXT NOT NULL);
`

var unavailable = errors.New("真实会话存储不可用，请重启 Argus 并检查本地目录")
var stale = errors.New("会话状态已改变，请核对后再操作")

func uid() string            { return rand.Text() }
func digest(b []byte) string { h := sha256.Sum256(b); return hex.EncodeToString(h[:]) }

// Only main passes a native directory chooser. The renderer cannot choose an arbitrary executable.
func Open(pick func() (string, error)) *Service {
	s, _ := OpenWithStatus(pick)
	return s
}

// OpenWithStatus keeps the simulator available when the live database cannot open.
func OpenWithStatus(pick func() (string, error)) (*Service, error) {
	home, err := os.UserHomeDir()
	if err != nil {
		return &Service{broken: true}, err
	}
	s, err := open(filepath.Join(home, ".argus"), nil)
	if err != nil {
		return &Service{broken: true}, err
	}
	s.pick = pick
	return s, nil
}
func open(root string, programs []string) (*Service, error) {
	dir := filepath.Join(root, "db")
	if err := os.MkdirAll(dir, 0700); err != nil {
		return nil, err
	}
	db, err := profile.Open(dir, profile.Live)
	if err != nil {
		return nil, err
	}
	s := &Service{db: db, sessions: make(map[string]*session), directory: filepath.Join(root, "conversation")}
	s.registerPrograms(root, programs)
	s.DiscoverAgents()
	if err = s.load(); err != nil {
		db.Close()
		return nil, err
	}
	if e := s.restartBatches(); e != nil {
		db.Close()
		return nil, e
	}
	if _, e := db.Exec("UPDATE bot_wakes SET state='review' WHERE state IN ('started','ready','pending')"); e != nil {
		db.Close()
		return nil, e
	}
	if err = s.loadAssistants(); err != nil {
		db.Close()
		return nil, err
	}
	if _, err = db.Exec("INSERT OR IGNORE INTO consumer_offsets SELECT 'project-assistant-v1',COALESCE(MAX(seq),0) FROM receipt_events"); err != nil {
		db.Close()
		return nil, err
	}
	// Reconcile committed results left by a shutdown before the coalescing timer.
	if len(s.helpers) > 0 {
		if err = s.consumeAssistant(false); err != nil {
			db.Close()
			return nil, err
		}
	}
	s.loaded = true
	if err = s.startWorkClock(); err != nil {
		db.Close()
		return nil, err
	}
	for id, h := range s.helpers {
		s.scheduleOverlap(id, h, 2*time.Second)
	}
	return s, nil
}
func (s *Service) load() error {
	if err := os.MkdirAll(s.directory, 0700); err != nil {
		return err
	}
	if path, err := filepath.EvalSymlinks(s.directory); err == nil && samePath(path, s.directory) {
		s.directory = path
	}
	version, err := profile.Upgrade(s.db, filepath.Join(filepath.Dir(s.directory), "db"), "live", profile.LiveVersion, migrateLive)
	if err != nil {
		return err
	}
	if _, err = s.db.Exec("UPDATE bot_cleanup SET state='failed',reason='上次退出时归档中断，可重试' WHERE state='pending'"); err != nil {
		return err
	}
	if err := s.projectsLoad(); err != nil {
		return err
	}
	rows, err := s.db.Query("SELECT data,seq FROM live_sessions ORDER BY seq DESC")
	if err != nil {
		return err
	}
	defer rows.Close()
	for rows.Next() {
		var raw []byte
		a := newSession()
		if rows.Scan(&raw, &a.seq) != nil || json.Unmarshal(raw, &a.Session) != nil {
			return unavailable
		}
		s.seq = max(s.seq, a.seq)
		s.order = append(s.order, a.ID)
		s.sessions[a.ID] = a
	}
	if err = rows.Err(); err != nil {
		return err
	}
	items, err := s.db.Query("SELECT session,data FROM live_items ORDER BY session,position")
	if err != nil {
		return err
	}
	defer items.Close()
	for items.Next() {
		var id string
		var raw []byte
		var it Item
		if items.Scan(&id, &raw) != nil || s.sessions[id] == nil || json.Unmarshal(raw, &it) != nil {
			return unavailable
		}
		a := s.sessions[id]
		a.remember(it, len(a.Items))
		a.Items = append(a.Items, it)
	}
	if err = items.Err(); err != nil {
		return err
	}
	if err = s.restoreObservedTurns(); err != nil {
		return err
	}
	for _, a := range s.sessions {
		// Old local conversations used a single model until switching was introduced.
		for j, it := range a.Items {
			if it.Role == "assistant" && it.Model == "" && !a.Imported && a.Model != "" && a.ModelChoice == "" {
				a.Items[j].Model = a.Model
				a.dirty[j] = true
			}
		}
		migrated := len(a.dirty) > 0
		if version < 2 && a.ProjectID == "" {
			if p, e := s.register(a.Directory); e == nil {
				a.ProjectID = p.ID
				migrated = true
			}
		}
		if a.shipping() {
			a.Ship.Stage = "reconcile"
			a.Ship.Note = "应用已重启，核对交付进度后继续"
			migrated = true
		}
		if a.State != "offline" || migrated {
			a.disconnect("已加载本地历史，请恢复连接后继续")
			if err = s.commit(a, nil); err != nil {
				return err
			}
		}
	}
	if version > 0 && version < 20 {
		if err = s.cleanupUnusedDefaultProject(); err != nil {
			return err
		}
	}
	return nil
}
func newSession() *session { return &session{index: map[string]int{}, dirty: map[int]bool{}} }
func (a *session) remember(it Item, i int) {
	a.index[it.ID] = i
	if it.Native != "" {
		a.index[it.Turn+"/"+it.Native] = i
	}
}
func (a *session) put(it Item) {
	if !a.Pinned {
		a.ListOrder = 0
	}
	i, ok := a.index[it.ID]
	if ok {
		it.AssistantOrigin = a.Items[i].AssistantOrigin
		it.ReceivedAt, it.ElapsedMs = a.Items[i].ReceivedAt, a.Items[i].ElapsedMs
	}
	if ok && it.Assignment == nil {
		it.Assignment = a.Items[i].Assignment
	}
	if it.ExecutionID == "" {
		if ok {
			it.ExecutionID = a.Items[i].ExecutionID
		}
		if it.ExecutionID == "" && it.Turn != "" && it.Turn == a.Turn {
			it.ExecutionID = a.ExecutionID
		}
	}
	if it.ExecutionID != "" && it.ExecutionID == a.ExecutionID && it.Turn == a.Turn && (it.Role == "assistant" || it.Role == "tool") {
		if it.ReceivedAt == 0 {
			it.ReceivedAt = time.Now().UnixMilli()
		}
		a.observation.Receipt = ""
		if it.Role == "assistant" && it.Text != "" && it.ExecutionID == a.timing.execution && a.timing.FirstTextMs == 0 {
			a.timing.FirstTextMs = max(1, time.Since(a.timing.entered).Milliseconds())
		}
	}
	if it.Role == "assistant" && it.Model == "" {
		if ok {
			it.Model = a.Items[i].Model
		}
		if it.Model == "" && it.ExecutionID != "" && it.ExecutionID == a.ExecutionID {
			it.Model = a.Model
		}
	}
	if !ok {
		i = len(a.Items)
		a.Items = append(a.Items, it)
	} else {
		a.Items[i] = it
	}
	a.remember(it, i)
	a.dirty[i] = true
}
func encode(v any) []byte { b, _ := json.Marshal(v); return b }
func (s *Service) commit(a *session, c *Command) error {
	return s.commitSession(a, c, "")
}
func (s *Service) commitSession(a *session, c *Command, unlinkBoard string) (err error) {
	if a.analysis != nil {
		s.recordAnalysis(a)
		return nil
	}
	defer func() {
		if err != nil {
			s.broken = true
			for _, x := range s.sessions {
				if x.link != nil {
					x.link.cancel()
				}
			}
			err = unavailable
		}
	}()
	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if c != nil {
		if _, err = tx.Exec("INSERT INTO live_operations VALUES(?,?,?)", c.ID, a.ID, digest(encode(c))); err != nil {
			return err
		}
	}
	if c != nil && c.Action == "send" && c.ManualContinuation && a.prediction != nil && a.ExecutionID != "" && len(c.Files) == 0 && len(c.References) == 0 {
		a.learning = &habitSample{Stage: a.prediction.stage, Action: habitAction(c.Text), At: time.Now().Unix(), execution: a.ExecutionID}
	}
	if c != nil && c.Action == "answer" && a.TaskID != "" {
		var owner, ticket string
		if err = tx.QueryRow("SELECT bot,id FROM bot_tickets WHERE batch=? AND task=?", a.BatchID, a.TaskID).Scan(&owner, &ticket); err == nil {
			if err = recordDecisionRoute(tx, *c, owner, ticket); err != nil {
				return err
			}
		} else if err != sql.ErrNoRows {
			return err
		}
	}
	if a.mergeBoardAlias {
		if err = mergeBoardSubject(tx, a); err != nil {
			return err
		}
	}
	if a.cleanupBot != "" && a.Archived && a.LocalArchived {
		if err = finishCleanup(tx, a); err != nil {
			return err
		}
		s.boardCache = boardCache{}
	}
	if unlinkBoard != "" {
		if _, err = tx.Exec("DELETE FROM board_members WHERE board=? AND subject=?", unlinkBoard, boardKey(a)); err != nil {
			return err
		}
		if _, err = tx.Exec("UPDATE boards SET revision=revision+1 WHERE id=?", unlinkBoard); err != nil {
			return err
		}
		s.boardCache = boardCache{}
	}
	if err = a.persistDecisions(tx); err != nil {
		return err
	}
	if err = a.persistExecution(tx, c); err != nil {
		return err
	}
	if c != nil && c.follow != nil {
		if err = s.recordFollow(tx, a, c); err != nil {
			return err
		}
	}
	if err = a.recordAllocation(tx); err != nil {
		return err
	}
	if err = a.persistBatch(tx); err != nil {
		return err
	}
	reviewed := a.reviewBatch != nil
	a.reviewBatch = nil
	a.initialBatch = nil
	if a.nativeActivity > 0 {
		a.Activity = max(a.Activity, a.nativeActivity)
		a.nativeActivity = 0
	} else if a.Activity == 0 || c != nil || len(a.dirty) > 0 {
		a.Activity = time.Now().UnixMilli()
	}
	if a.BatchID != "" && a.TaskID != "" && !a.Planner {
		stamp := a.observation.At
		if c != nil {
			stamp = max(stamp, a.Activity)
		}
		for _, d := range a.Decisions {
			stamp = max(stamp, d.WaitingSince)
		}
		if stamp > 0 {
			if _, err = tx.Exec("UPDATE bot_conversations SET active=? WHERE id=(SELECT conversation FROM bot_links WHERE batch=?) AND active<?", stamp, a.BatchID, stamp); err != nil {
				return err
			}
		}
	}
	r, err := tx.Exec("INSERT INTO live_events(session) VALUES(?)", a.ID)
	if err != nil {
		return err
	}
	n, err := r.LastInsertId()
	if err != nil {
		return err
	}
	if _, err = tx.Exec("INSERT INTO live_sessions VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data,seq=excluded.seq", a.ID, string(encode(a.Session)), n); err != nil {
		return err
	}
	if err = a.persistGroup(tx); err != nil {
		return err
	}
	if c != nil {
		for i, file := range c.Files {
			switch file.MIME {
			case "image/png", "image/jpeg", "image/webp", "image/gif":
				data, e := base64.StdEncoding.DecodeString(file.Data)
				if e != nil {
					return e
				}
				if _, err = tx.Exec("INSERT INTO sent_images VALUES(?,?,?,?)", a.ID, c.ID, i, data); err != nil {
					return err
				}
			}
		}
	}
	if a.Namespace != "" {
		if _, err = tx.Exec("INSERT INTO native_bindings VALUES(?,?,?,?,?) ON CONFLICT(session) DO NOTHING", a.ID, nativeProduct(a.Installation.Agent), a.Namespace, a.Thread, a.ProjectID); err != nil {
			return err
		}
	}
	for i := range a.dirty {
		if _, err = tx.Exec("INSERT INTO live_items VALUES(?,?,?) ON CONFLICT(session,position) DO UPDATE SET data=excluded.data", a.ID, i, string(encode(a.Items[i]))); err != nil {
			return err
		}
	}
	if n%256 == 0 {
		if _, err = tx.Exec("DELETE FROM live_events WHERE seq<=?", n-1024); err != nil {
			return err
		}
	}
	if err = tx.Commit(); err != nil {
		return err
	}
	if m := a.coordinator; m != nil && m.report != nil && len(m.report.actions) > 0 {
		s.goalQueue = append(s.goalQueue, m.report.actions...)
		m.report.actions = nil
		s.wake()
	}
	a.mergeBoardAlias = false
	s.seq = n
	a.recordChanges(n)
	a.seq = n
	select {
	case s.changed <- struct{}{}:
	default:
	}
	s.afterAssistantCommit(a, c)
	s.trackIdle(a)
	if a.prediction != nil && !a.canPredict() {
		reason := "context_changed"
		if a.ExecutionID != "" || a.Turn != "" {
			reason = "new_turn"
		}
		a.clearPrediction(reason)
	}
	clear(a.dirty)
	if a.WorkerAccess != "" && a.waiting() {
		s.signalBot()
	}
	if reviewed {
		s.signalBot()
		s.wake()
	}
	if a.TaskID != "" && len(a.states) > 0 {
		s.wake()
	}
	var terminal string
	if a.Ship != nil && a.Ship.Stage == "prompt" && a.ExecutionID == "" {
		terminal = a.states[a.Ship.Execution]
	}
	clear(a.states)
	if !reviewed && a.WorkerReview != nil && a.WorkerReview.Pending == "observe" && a.ExecutionID == "" {
		s.observeWorker(a)
	}
	if !inUse(a) && a.State != "waiting_model" {
		s.releaseFirstTurns()
	}
	if terminal != "" {
		s.finishPrompt(a, terminal)
	}
	return nil
}
func (s *Service) Snapshot() (Snapshot, error) { return s.ReadEvents(-1) }

// Coalesced latest projections for every session touched after the caller's cursor.
func (s *Service) ReadEvents(after int64) (Snapshot, error)  { return s.readEvents(after, false, nil) }
func (s *Service) ReadChanges(after int64) (Snapshot, error) { return s.readEvents(after, true, nil) }

// WorkspaceChanges keeps full history in the host. Switching the open session
// starts a fresh projection, so a message patch never targets a summary.
func (s *Service) WorkspaceChanges(after int64, open string) (Snapshot, error) {
	return s.readEvents(after, true, &open)
}

func (s *Service) readEvents(after int64, incremental bool, open *string) (Snapshot, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.broken || s.closed {
		return Snapshot{}, unavailable
	}
	snap := Snapshot{Projects: slices.Clone(s.projects), Seq: s.seq, Programs: slices.Clone(s.programs), Directory: s.directory, Sessions: []View{}}
	for _, id := range s.order {
		a := s.sessions[id]
		if a.Planner || s.projectRemoved(a.ProjectID) {
			continue
		}
		if a.seq <= after && after <= s.seq {
			continue
		}
		var patch *MessagePatch
		offset := 0
		summary := open != nil && id != *open
		if summary {
			offset = len(a.Items)
		} else if incremental && after > 0 && after < s.seq {
			patch = a.patchFrom(after)
			if patch != nil {
				offset = patch.Offset
			}
		}
		v := View{Context: a.usage, ArchiveBlock: a.archiveBlock(), ArchiveFailure: a.archiveFailure(), LocalOption: a.localOption(), AccessChoice: a.accessChoice, Patch: patch, LatestReply: a.latestReply, LatestFailed: a.latestFailed, LatestCompleted: a.latestCompleted, LocalArchiveReason: localArchiveReason(a), Seq: a.seq, Session: a.Session, Messages: slices.Clone(a.Items[offset:])}
		// Keep the same turn marker when a sidebar summary becomes the open
		// conversation. Loading history must not look like a new completion.
		if a.prediction != nil {
			v.PredictionTurn = a.prediction.turn
		}
		if open != nil {
			v.SummaryOnly = summary
			v.MessageCount = len(a.Items)
		}
		if a.Imported && a.Namespace != "" && a.Thread != "" {
			v.IndexID = indexKey(a.Installation.Agent, a.Namespace, a.Thread)
		}
		if s.projectRemoved(v.ListProjectID) {
			v.ListProjectID = ""
		}
		if a.ExecutionID != "" {
			v.Steps = slices.Clone(a.steps)
			v.StartedAt = a.startedAt
		}
		if a.TaskID != "" && !a.Archived && v.ArchiveBlock == "" && !a.checking {
			v.ArchiveBlock = s.archiveRow(a).Block
		}
		if a.timing.Command != "" {
			copy := a.timing.TurnLatency
			v.Timing = &copy
		}
		v.Queue = slices.Clone(a.Queue)
		for i := range v.Queue {
			v.Queue[i].Files = fileLabels(v.Queue[i].Files)
		}
		for i := range v.Messages {
			v.Messages[i].Files = fileLabels(v.Messages[i].Files)
		}
		v.Changes = slices.Clone(a.Changes)
		v.Decisions = slices.Clone(a.Decisions)
		snap.Sessions = append(snap.Sessions, v)
	}
	return snap, nil
}

// Close is intentionally not a Wails method.
func Close(s *Service) {
	s.mu.Lock()
	if s.workStop != nil {
		close(s.workStop)
	}
	s.closed = true
	for _, a := range s.sessions {
		a.clearPrediction("shutdown")
	}
	if s.assistantTimer != nil {
		s.assistantTimer.Stop()
	}
	if s.closeHelper != nil {
		s.closeHelper()
		s.notifyHelper = nil
	}
	for _, h := range s.helpers {
		h.stop(s)
	}
	for _, g := range s.queries {
		s.dropQuery(g)
	}
	if s.changed != nil {
		close(s.changed)
		s.changed = nil
	}
	if s.scanning != nil {
		s.scanning()
	}
	for _, cancel := range s.syncProjects {
		cancel()
	}
	if s.integrating != nil {
		s.integrating()
	}
	for _, a := range s.sessions {
		if a.checkCancel != nil {
			a.checkCancel()
		}
		if a.link != nil {
			if a.link.idle != nil {
				a.link.idle.Stop()
			}
			a.link.cancel()
		}
	}
	s.mu.Unlock()
	if s.workDone != nil {
		<-s.workDone
	}
	s.wg.Wait()
	if s.db != nil {
		s.db.Close()
	}
}

// DiscoverAgents only enumerates programs. ScanAgent validates on user entry.
func (s *Service) DiscoverAgents() []agent.Installation {
	if s.catalog == nil {
		return []agent.Installation{}
	}
	list := s.catalog.Discover()
	s.mu.Lock()
	defer s.mu.Unlock()
	s.programs = nil
	for _, item := range list {
		if item.Agent == "codex" {
			s.programs = append(s.programs, item.Path)
		}
	}
	return list
}
func (s *Service) ScanAgent(id, pinned string, force bool) ([]agent.Installation, error) {
	if s.catalog == nil {
		return nil, unavailable
	}
	return s.catalog.Scan(id, pinned, force), nil
}

func (s *Service) InspectAgent(id, path string, force bool) (agent.Installation, error) {
	if s.catalog == nil {
		return agent.Installation{}, unavailable
	}
	return s.catalog.Inspect(id, path, force), nil
}
