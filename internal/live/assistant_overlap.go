package live

import (
	"crypto/sha1" // Git object identifiers, not security decisions
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"os"
	"regexp"
	"slices"
	"strings"
	"time"

	"github.com/pmezard/go-difflib/difflib"
)

type WorkspaceSide struct {
	Session, Branch, Title, Version, Before, After, Action string
	Start, End                                             int
}
type WorkspaceOverlap struct {
	ID, Version, Path, Base, Symbol, State string
	Start, End                             int
	Sides                                  [2]WorkspaceSide
	Until                                  int64
}
type workspaceScan struct {
	id, title, dir, key, base, branch, root, turn, action, stamp string
	active                                                       bool
}

func (s *Service) scanInputs(id string) []workspaceScan {
	var list []workspaceScan
	for _, a := range s.sessions {
		if !eligible(a, id) || !a.Isolated || a.TreeBase == "" || a.TreeKey == "" || a.Cleaned {
			continue
		}
		subject := s.subject(a, id)
		if subject == nil {
			continue
		}
		action := ""
		if !a.waiting() && !a.unconfirmed() && !a.Paused {
			switch a.State {
			case "running":
				action = "enqueue"
				if a.Installation.Features.Steer && a.Turn != "" {
					action = "steer"
				}
			case "ready":
				if len(a.Queue) == 0 {
					action = "send"
				}
			}
		}
		list = append(list, workspaceScan{a.ID, a.Title, a.Workspace, a.TreeKey, a.TreeBase, a.TaskBranch, a.Directory, a.Turn, action, subject.Version, a.ExecutionID != ""})
	}
	slices.SortFunc(list, func(a, b workspaceScan) int { return strings.Compare(a.id, b.id) })
	return list
}
func (w workspaceScan) verified() bool {
	if w.key == "" || identity(w.dir) != w.key || !validBranch(w.branch) {
		return false
	}
	meta, e := localGit(w.dir, "rev-parse", "--path-format=absolute", "--show-toplevel", "--git-common-dir", "--symbolic-full-name", "HEAD")
	v := strings.Split(strings.TrimSpace(strings.ReplaceAll(meta, "\r", "")), "\n")
	if e != nil || len(v) != 3 || !samePath(v[0], w.dir) || v[2] != "refs/heads/"+w.branch {
		return false
	}
	common, e := localGit(w.root, "rev-parse", "--path-format=absolute", "--git-common-dir")
	return e == nil && samePath(v[1], strings.TrimSpace(common))
}
func hasNotice(h *projectHelper) bool {
	for _, x := range h.overlaps {
		if x.State == "new" {
			return true
		}
	}
	return false
}

var objID = regexp.MustCompile(`^([a-f0-9]{40}|[a-f0-9]{64})$`)
var definition = regexp.MustCompile(`^\s*(?:(?:export|public|private|static|async|pub)\s+)*(?:func(?:\s+\([^)]*\))?|function|fn|def|class|interface|type|const)\s+([a-zA-Z_$][\w$]*)`)

func symbolAt(lines []string, n int) string {
	for i := n - 1; i >= 0 && i >= n-180; i-- {
		if m := definition.FindStringSubmatch(lines[i]); len(m) > 0 {
			return m[1]
		}
	}
	return ""
}
func blobID(b []byte, width int) string {
	header := fmt.Sprintf("blob %d\x00", len(b))
	if width == 64 {
		h := sha256.New()
		h.Write([]byte(header))
		h.Write(b)
		return fmt.Sprintf("%x", h.Sum(nil))
	}
	h := sha1.New()
	h.Write([]byte(header))
	h.Write(b)
	return fmt.Sprintf("%x", h.Sum(nil))
}

type workFile struct{ path, object, text, version string }
type treeEvidence struct {
	workspaceScan
	files map[string]workFile
}

func readTree(w workspaceScan, limitedTo string) (treeEvidence, error) {
	out := treeEvidence{w, map[string]workFile{}}
	if !objID.MatchString(w.base) || !w.verified() {
		return out, stale
	}
	args := []string{"ls-tree", "-rz", w.base}
	if limitedTo != "" {
		args = append(args, "--", limitedTo)
	}
	raw, e := localGit(w.root, args...)
	if e != nil {
		return out, e
	}
	root, e := os.OpenRoot(w.dir)
	if e != nil {
		return out, e
	}
	defer root.Close()
	budget := 32 << 20
	for record := range strings.SplitSeq(raw, "\x00") {
		meta, path, ok := strings.Cut(record, "\t")
		if !ok || sourceKind(path) != "code" || !allowedSource(path) {
			continue
		}
		fields := strings.Fields(meta)
		if len(fields) != 3 || !strings.HasPrefix(fields[0], "100") || !objID.MatchString(fields[2]) {
			continue
		}
		b, _, err := sourceBytes(root, path)
		if err != nil || len(b) > 256<<10 {
			continue
		}
		budget -= len(b)
		if budget < 0 || len(out.files) > 4000 {
			break
		}
		file := workFile{path: path, object: fields[2]}
		if blobID(b, len(file.object)) != file.object {
			file.text = strings.ReplaceAll(string(b), "\r\n", "\n")
			file.version = digest(b)
		}
		out.files[path] = file
	}
	return out, nil
}
func overlapExcerpt(lines []string) string {
	if len(lines) == 0 {
		return "（删除）"
	}
	out := []string{}
	for _, l := range lines[:min(6, len(lines))] {
		if !safeLine(l) {
			l = "〔已隐藏〕"
		}
		out = append(out, l)
	}
	return strings.Join(out, "\n")
}
func changesAt(base []string, tree treeEvidence, file workFile) []WorkspaceSide {
	next := strings.Split(file.text, "\n")
	var out []WorkspaceSide
	for _, op := range difflib.NewMatcher(base, next).GetOpCodes() {
		if op.Tag == 'e' || op.I1 == op.I2 {
			continue
		}
		old, newLines := base[op.I1:op.I2], next[op.J1:op.J2]
		if strings.TrimSpace(strings.Join(old, "\n")) == strings.TrimSpace(strings.Join(newLines, "\n")) {
			continue
		}
		out = append(out, WorkspaceSide{tree.id, tree.branch, tree.title, file.version, overlapExcerpt(old), overlapExcerpt(newLines), tree.action, op.I1 + 1, op.I2})
	}
	return out
}

// A missing/deleted file, unverified checkout or partial scan cannot clear an alert.
func compareTrees(a, b treeEvidence) ([]WorkspaceOverlap, map[string]bool) {
	var found []WorkspaceOverlap
	checked := map[string]bool{}
	if a.key == b.key || a.base != b.base {
		return nil, checked
	}
	var paths []string
	for path := range a.files {
		paths = append(paths, path)
	}
	slices.Sort(paths)
	reads := 0
	for _, path := range paths {
		x, y := a.files[path], b.files[path]
		if y.object == "" || x.object != y.object {
			continue
		}
		if x.version == "" || y.version == "" || x.version == y.version {
			checked[path] = true
			continue
		}
		if reads >= 24 {
			continue
		}
		reads++
		raw, e := localGit(a.root, "cat-file", "blob", x.object)
		if e != nil || len(raw) > 256<<10 || strings.Count(raw, "\n") > 5000 || strings.Count(x.text, "\n") > 5000 || strings.Count(y.text, "\n") > 5000 {
			continue
		}
		base := strings.Split(strings.ReplaceAll(raw, "\r\n", "\n"), "\n")
		left, right := changesAt(base, a, x), changesAt(base, b, y)
		checked[path] = true
		for _, l := range left {
			for _, r := range right {
				from, to := max(l.Start, r.Start), min(l.End, r.End)
				if from > to {
					continue
				}
				symbol := symbolAt(base, from)
				if symbol == "" || symbol != symbolAt(base, to) {
					continue
				}
				key := digest(encode([]string{a.id, b.id, a.base, path, symbol}))
				if slices.ContainsFunc(found, func(v WorkspaceOverlap) bool { return v.ID == key }) {
					continue
				}
				found = append(found, WorkspaceOverlap{ID: key, Version: digest(encode([]string{key, x.version, y.version, a.stamp, b.stamp, a.turn, b.turn, a.action, b.action})), Path: path, Base: a.base, Symbol: symbol, Start: from, End: to, Sides: [2]WorkspaceSide{l, r}, State: "new"})
				if len(found) >= 12 {
					return found, checked
				}
			}
		}
	}
	return found, checked
}
func (s *Service) scheduleOverlap(id string, h *projectHelper, delay time.Duration) {
	if h == nil || h.reviewing || !h.config.Enabled || !h.config.ReadRepository || h.config.Mode != "assist" || s.closed {
		return
	}
	if h.reviewTimer != nil {
		if time.Until(h.reviewAt) <= delay {
			return
		}
		if !h.reviewTimer.Stop() {
			return
		}
	}
	h.reviewAt = time.Now().Add(delay)
	h.reviewTimer = time.AfterFunc(delay, func() {
		s.mu.Lock()
		if s.closed || s.helpers[id] != h {
			s.mu.Unlock()
			return
		}
		h.reviewTimer = nil
		s.wg.Add(1)
		s.mu.Unlock()
		defer s.wg.Done()
		s.reviewWorkspaces(id, h.config.Revision, false)
	})
}
func (s *Service) ReviewWorkspaces(id string, rev int64) ([]WorkspaceOverlap, error) {
	return s.reviewWorkspaces(id, rev, true)
}
func (s *Service) reviewWorkspaces(id string, rev int64, explicit bool) ([]WorkspaceOverlap, error) {
	s.mu.Lock()
	p, h, e := s.evidenceScope(id, rev)
	if e != nil || !explicit && h.config.Mode != "assist" {
		s.mu.Unlock()
		return nil, stale
	}
	if h.reviewing {
		result := h.overlaps
		s.mu.Unlock()
		return result, nil
	}
	trees := s.scanInputs(id)
	old := s.savedOverlaps(id)
	h.reviewing = true
	s.mu.Unlock()
	var results []WorkspaceOverlap
	active := false
	var scans []treeEvidence
	for _, w := range trees {
		if w.active {
			active = true
		}
		if len(trees) < 2 || !samePath(p.Directory, w.root) || h.library.cancelled.Load() {
			continue
		}
		if !explicit && !w.active && !slices.ContainsFunc(old, func(x WorkspaceOverlap) bool {
			return x.State != "resolved" && x.State != "useful" && x.State != "incorrect" && (x.Sides[0].Session == w.id || x.Sides[1].Session == w.id)
		}) {
			continue
		}
		if tree, err := readTree(w, ""); err == nil {
			scans = append(scans, tree)
		}
	}
	for i, a := range scans {
		for _, b := range scans[i+1:] {
			matches, checked := compareTrees(a, b)
			for _, prior := range old {
				if prior.Sides[0].Session != a.id || prior.Sides[1].Session != b.id {
					continue
				}
				idx := slices.IndexFunc(matches, func(x WorkspaceOverlap) bool { return x.ID == prior.ID })
				if idx < 0 {
					if checked[prior.Path] && prior.State != "useful" && prior.State != "incorrect" {
						prior.State = "resolved"
						results = append(results, prior)
					}
					continue
				}
				if prior.State != "resolved" && prior.State != "useful" && prior.State != "incorrect" && !(prior.State == "later" && prior.Until <= time.Now().UnixMilli()) {
					matches[idx].State = prior.State
					matches[idx].Until = prior.Until
				}
			}
			results = append(results, matches...)
		}
	}
	// Re-read only implicated paths. A partial write must not close a review.
	if len(results) > 0 {
		time.Sleep(350 * time.Millisecond)
		results = slices.DeleteFunc(results, func(x WorkspaceOverlap) bool {
			for _, side := range x.Sides {
				idx := slices.IndexFunc(scans, func(w treeEvidence) bool { return w.id == side.Session })
				if idx < 0 {
					return true
				}
				before := scans[idx]
				root, err := os.OpenRoot(before.dir)
				if err != nil {
					return true
				}
				data, _, err := sourceBytes(root, x.Path)
				root.Close()
				if err != nil || identity(before.dir) != before.key {
					return true
				}
				f := before.files[x.Path]
				if f.version != "" {
					if digest(data) != f.version {
						return true
					}
				} else if blobID(data, len(f.object)) != f.object {
					return true
				}
			}
			return false
		})
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	h.reviewing = false
	if _, _, err := s.evidenceScope(id, rev); err != nil {
		return nil, err
	}
	if active && len(trees) >= 2 {
		s.scheduleOverlap(id, h, 10*time.Second)
	}
	if !slices.Equal(trees, s.scanInputs(id)) || !slices.Equal(old, s.savedOverlaps(id)) {
		s.scheduleOverlap(id, h, time.Second)
		return nil, assistantStale
	}
	if e = s.applyOverlaps(id, h, old, results); e != nil {
		return nil, e
	}
	return h.overlaps, nil
}
func (s *Service) savedOverlaps(id string) []WorkspaceOverlap {
	rows, e := s.db.Query("SELECT data FROM assistant_activity WHERE project=? AND id LIKE 'overlap/%' ORDER BY seq DESC LIMIT 100", id)
	if e != nil {
		return nil
	}
	defer rows.Close()
	var out []WorkspaceOverlap
	for rows.Next() {
		var raw []byte
		var x WorkspaceOverlap
		if rows.Scan(&raw) == nil && json.Unmarshal(raw, &x) == nil {
			out = append(out, x)
		}
	}
	return out
}
func (s *Service) applyOverlaps(id string, h *projectHelper, old, results []WorkspaceOverlap) error {
	tx, e := s.db.Begin()
	if e != nil {
		return e
	}
	defer tx.Rollback()
	for _, x := range results {
		i := slices.IndexFunc(old, func(v WorkspaceOverlap) bool { return v.ID == x.ID })
		if i >= 0 && old[i].Version == x.Version && old[i].State == x.State && old[i].Until == x.Until {
			continue
		}
		stored := x
		for i := range stored.Sides {
			stored.Sides[i].Before = ""
			stored.Sides[i].After = ""
		}
		if _, e = tx.Exec("INSERT OR REPLACE INTO assistant_activity(project,id,data) VALUES(?,?,?)", id, "overlap/"+x.ID, string(encode(stored))); e != nil {
			return e
		}
		if i < 0 || old[i].State != x.State {
			label := map[string]string{"new": "发现工作区重叠", "later": "30 分钟后复核", "ignored": "已忽略重叠", "guided": "已发送协调消息，等待复核", "resolved": "本次重叠已消除", "useful": "提醒有帮助", "incorrect": "已标为误报"}[x.State]
			if e = logHelper(tx, id, AssistantActivity{Kind: "coordination", Session: x.Sides[0].Session, Text: label + " · " + x.Symbol + " · " + x.Path}); e != nil {
				return e
			}
		}
	}
	if e = tx.Commit(); e != nil {
		return e
	}
	for _, x := range results {
		if x.State == "later" && x.Until > time.Now().UnixMilli() {
			s.scheduleOverlap(id, h, time.Until(time.UnixMilli(x.Until)))
		}
	}
	if !slices.Equal(h.overlaps, results) {
		h.overlaps = results
		s.helperChanged(id)
	}
	return nil
}

type CoordinationRequest struct {
	Project, ID, Version, Target, Action, Text string
	Revision                                   int64
}
type coordination struct {
	request CoordinationRequest
	trees   []workspaceScan
}

func currentOverlap(h *projectHelper, r CoordinationRequest) (WorkspaceOverlap, error) {
	for _, x := range h.overlaps {
		if x.ID == r.ID && x.Version == r.Version {
			return x, nil
		}
	}
	return WorkspaceOverlap{}, assistantStale
}
func (s *Service) validCoordination(a *session, c Command) bool {
	req := c.coordination.request
	_, h, e := s.evidenceScope(req.Project, req.Revision)
	if e != nil || a == nil || a.ID != req.Target || a.Turn != c.Turn {
		return false
	}
	x, e := currentOverlap(h, req)
	return e == nil && x.State == "new" && slices.Equal(s.scanInputs(req.Project), c.coordination.trees)
}
func (s *Service) ActOnOverlap(r CoordinationRequest) (string, error) {
	s.mu.Lock()
	_, h, err := s.evidenceScope(r.Project, r.Revision)
	if err != nil {
		s.mu.Unlock()
		return "", err
	}
	x, err := currentOverlap(h, r)
	if err != nil {
		s.mu.Unlock()
		return "", err
	}
	switch r.Action {
	case "later", "ignored", "useful", "incorrect":
		if (x.State == "resolved") != (r.Action == "useful" || r.Action == "incorrect") {
			s.mu.Unlock()
			return "", assistantStale
		}
		x.State = r.Action
		if r.Action == "later" {
			x.Until = time.Now().Add(30 * time.Minute).UnixMilli()
		}
		err = s.markOverlap(r.Project, h, x)
		s.mu.Unlock()
		return "", err
	}
	if x.State != "new" || strings.TrimSpace(r.Text) == "" || len(r.Text) > 12000 {
		s.mu.Unlock()
		return "", assistantStale
	}
	trees := s.scanInputs(r.Project)
	var a, b *workspaceScan
	for i := range trees {
		if trees[i].id == x.Sides[0].Session {
			a = &trees[i]
		}
		if trees[i].id == x.Sides[1].Session {
			b = &trees[i]
		}
	}
	if a == nil || b == nil || r.Target != a.id && r.Target != b.id {
		s.mu.Unlock()
		return "", assistantStale
	}
	target := s.sessions[r.Target]
	key := "pa4-" + digest(encode([]string{r.Project, x.ID, x.Version}))
	c := Command{coordination: &coordination{r, trees}, ID: key, Session: r.Target, ProjectID: r.Project, Turn: target.Turn, Directory: target.Directory, Agent: target.Installation.Agent, Program: target.Program, ObservedSeq: target.seq, Text: r.Text, Action: r.Action}
	s.mu.Unlock()
	// No service lock during Git I/O. The dispatch critical section rechecks
	// session, turn, configuration and the user's intended delivery mode.
	first, e := readTree(*a, x.Path)
	if e != nil {
		return "", assistantStale
	}
	second, e := readTree(*b, x.Path)
	if e != nil {
		return "", assistantStale
	}
	fresh, _ := compareTrees(first, second)
	valid := false
	for _, v := range fresh {
		if v.ID == x.ID && v.Version == x.Version {
			for _, side := range v.Sides {
				if side.Session == r.Target && side.Action != "" && side.Action == r.Action {
					valid = true
				}
			}
		}
	}
	if !valid {
		return "", assistantStale
	}
	id, e := s.Dispatch(c)
	if e != nil {
		return "", e
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if !s.closed && s.helpers[r.Project] == h {
		if y, e := currentOverlap(h, r); e == nil && y.State == "new" {
			y.State = "guided"
			_ = s.markOverlap(r.Project, h, y)
		}
		s.scheduleOverlap(r.Project, h, time.Second)
	}
	return id, nil
}
func (s *Service) markOverlap(id string, h *projectHelper, x WorkspaceOverlap) error {
	next := slices.Clone(h.overlaps)
	for i, row := range next {
		if row.ID == x.ID {
			next[i] = x
		}
	}
	return s.applyOverlaps(id, h, s.savedOverlaps(id), next)
}
