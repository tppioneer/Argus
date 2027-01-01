package live

import (
	"bytes"
	"context"
	"errors"
	"io/fs"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"time"
)

// Keep source text out of SQLite. A locator, not an arbitrary filename, is
// accepted by preview/pin. File and project identity are checked again on use.
type ProjectSource struct {
	Kind, Path, Version string
	Line                int
	Session, Message    string `json:",omitempty"`
	Excerpt             string `json:",omitempty"`
	score               int
}
type ProjectEvidence struct {
	Sources []ProjectSource
	Partial bool
}
type sourceFile struct{ path, kind, version, text, lower string }
type projectLibrary struct {
	cancelled atomic.Bool
	mu        sync.Mutex
	files     []sourceFile
	until     time.Time
	partial   bool
}

func (s *Service) evidenceScope(id string, rev int64) (Project, *projectHelper, error) {
	h := s.helpers[id]
	if s.closed || s.broken || s.projectRemoved(id) || h == nil || !h.config.Enabled || !h.config.ReadRepository || h.config.Revision != rev {
		return Project{}, nil, stale
	}
	p, e := s.botProject(id)
	return p, h, e
}

var (
	sourceExt     = regexp.MustCompile(`(?i)\.(go|ts|tsx|js|jsx|vue|svelte|html|css|scss|sql|rs|py|rb|java|kt|swift|cpp|cc|c|hpp|h|cs|php|scala|sh|ps1|proto|md|mdx|rst|txt)$`)
	sensitivePath = regexp.MustCompile(`(?i)(^|/)(build|coverage|fixtures|__snapshots__|out|logs?|cache|generated|third.party|packages.cache|bin|obj)(/|$)|credential|secret|password|private.key|\.min\.`)
	sensitiveLine = regexp.MustCompile(`(?i)(private.key|passwd|token\s*[:=]|[a-zA-Z0-9_/+=-]{56,})`)
)

func allowedSource(path string) bool {
	return sourceExt.MatchString(path) && !sensitivePath.MatchString(path) && !privateEvidence.MatchString(path) && projectSource(path) && !strings.ContainsAny(path, "\r\n\t")
}
func safeLine(line string) bool {
	return len(line) <= 1024 && !privateEvidence.MatchString(line) && !sensitiveLine.MatchString(line)
}
func sourceKind(path string) string {
	switch strings.ToLower(filepath.Ext(path)) {
	case ".md", ".mdx", ".rst", ".txt":
		return "document"
	}
	return "code"
}

// Only internal callers supply plumbing arguments. Never invoke a shell,
// checkout, external diff, textconv, clean filter or lazy remote fetch.
type boundedOutput struct {
	data  bytes.Buffer
	limit int
}

func (b *boundedOutput) Write(p []byte) (int, error) {
	if b.data.Len()+len(p) > b.limit {
		return 0, errors.New("本地 Git 记录超出范围")
	}
	return b.data.Write(p)
}
func localGit(dir string, args ...string) (string, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 4*time.Second)
	defer cancel()
	cmd := exec.CommandContext(ctx, "git", append([]string{"--no-replace-objects", "--literal-pathspecs", "-c", "core.fsmonitor=false", "-c", "core.hooksPath=", "-c", "log.showSignature=false", "-c", "core.quotePath=false", "-C", dir}, args...)...)
	prepare(cmd)
	for _, v := range os.Environ() {
		if !strings.HasPrefix(strings.ToUpper(v), "GIT_") {
			cmd.Env = append(cmd.Env, v)
		}
	}
	cmd.Env = append(cmd.Env, "GIT_OPTIONAL_LOCKS=0", "GIT_TERMINAL_PROMPT=0", "GIT_NO_LAZY_FETCH=1", "GIT_CONFIG_NOSYSTEM=1", "GIT_CONFIG_GLOBAL="+os.DevNull, "GIT_ALLOW_PROTOCOL=", "GIT_CEILING_DIRECTORIES="+filepath.Dir(dir))
	out := boundedOutput{limit: 4 << 20}
	cmd.Stdout = &out
	if cmd.Run() != nil {
		return "", stale
	}
	return out.data.String(), nil
}
func (l *projectLibrary) index(p Project) ([]sourceFile, bool, error) {
	l.mu.Lock()
	defer l.mu.Unlock()
	if l.cancelled.Load() {
		return nil, false, stale
	}
	if time.Now().Before(l.until) {
		return l.files, l.partial, nil
	}
	root, e := os.OpenRoot(p.Directory)
	if e != nil {
		return nil, false, stale
	}
	defer root.Close()
	var files []sourceFile
	budget, visits := 20<<20, 20000
	partial := false
	e = fs.WalkDir(root.FS(), ".", func(path string, d fs.DirEntry, err error) error {
		if l.cancelled.Load() {
			return stale
		}
		visits--
		if visits <= 0 || budget <= 0 {
			partial = true
			return fs.SkipAll
		}
		if err != nil {
			partial = true
			return nil
		}
		if path == "." {
			return nil
		}
		if d.IsDir() {
			if !projectSource(path) || sensitivePath.MatchString(path) {
				return fs.SkipDir
			}
			return nil
		}
		if !d.Type().IsRegular() || !allowedSource(path) {
			return nil
		}
		st, err := d.Info()
		if err != nil || st.Size() > 512<<10 || st.Size() > int64(budget) {
			partial = true
			return nil
		}
		b, _, err := sourceBytes(root, path)
		if err != nil {
			partial = true
			return nil
		}
		budget -= len(b)
		text := string(b)
		files = append(files, sourceFile{path, sourceKind(path), digest(b), text, strings.ToLower(text)})
		return nil
	})
	if e != nil || l.cancelled.Load() {
		return nil, false, stale
	}
	if st, err := root.Lstat(".git"); err == nil && st.IsDir() {
		log, err := localGit(p.Directory, "log", "-80", "--no-show-signature", "--format=%H%x09%s", "HEAD")
		if err == nil {
			for _, row := range strings.Split(log, "\n") {
				hash, title, ok := strings.Cut(row, "\t")
				if ok && len(hash) >= 40 && safeLine(title) {
					files = append(files, sourceFile{hash[:10], "commit", hash, title, strings.ToLower(title)})
				}
			}
		}
	}
	l.files, l.until, l.partial = files, time.Now().Add(45*time.Second), partial
	deadline := l.until
	time.AfterFunc(45*time.Second, func() {
		l.mu.Lock()
		defer l.mu.Unlock()
		if l.until == deadline {
			l.files = nil
		}
	})
	return files, partial, nil
}

var words = regexp.MustCompile(`[\p{Han}]+|[\p{Latin}\p{Cyrillic}\d_][\p{Latin}\p{Cyrillic}\d_.-]*`)
var han = regexp.MustCompile(`^\p{Han}`)

func evidenceTerms(q string) []string {
	var out []string
	add := func(v string) {
		if len(v) > 1 && !slices.Contains(out, v) && len(out) < 18 && !strings.Contains(" 为什么 哪个 什么 如何 哪里 之前 这个 实现 项目 代码 选择一个 请问 the how for this what where ", " "+v+" ") {
			out = append(out, v)
		}
	}
	for _, t := range words.FindAllString(strings.ToLower(q), 40) {
		if han.MatchString(t) {
			r := []rune(t)
			for i := 1; i < len(r); i++ {
				add(string(r[i-1 : i+1]))
			}
		} else {
			add(t)
			for _, part := range strings.FieldsFunc(t, func(r rune) bool { return r == '.' || r == '_' || r == '-' }) {
				add(part)
			}
		}
	}
	return out
}
func termScore(text string, terms []string) int {
	score := 0
	for _, v := range terms {
		if strings.Contains(text, v) {
			score += min(len(v), 12)
		}
	}
	return score
}
func fileMatch(f sourceFile, terms []string) ProjectSource {
	r := ProjectSource{Kind: f.kind, Path: f.path, Version: f.version}
	var matched []string
	for _, v := range terms {
		if strings.Contains(f.lower, v) {
			matched = append(matched, v)
		}
	}
	if len(matched) == 0 {
		return r
	}
	pathScore := termScore(strings.ToLower(f.path), terms)
	n := 0
	for line := range strings.SplitSeq(f.lower, "\n") {
		n++
		if len(line) > 1024 {
			continue
		}
		score := termScore(line, matched)
		if score == 0 {
			continue
		}
		if f.kind == "code" && strings.HasPrefix(strings.TrimSpace(line), "//") {
			continue
		}
		if score <= r.score || !safeLine(line) {
			continue
		}
		r.score = score
		r.Line = n
	}
	if r.Line > 0 {
		r.score += min(pathScore, 8) + min(len(matched)-1, 4)
		r.Excerpt = strings.TrimSpace(strings.SplitN(f.text, "\n", r.Line+1)[r.Line-1])
	}
	return r
}
func (s *Service) QueryProjectEvidence(id string, rev int64, q string, draft bool) (ProjectEvidence, error) {
	var result ProjectEvidence
	if len(q) > 12000 || strings.TrimSpace(q) == "" {
		return result, stale
	}
	s.mu.Lock()
	p, h, err := s.evidenceScope(id, rev)
	if err == nil && draft && h.config.Mode != "assist" {
		err = stale
	}
	s.mu.Unlock()
	if err != nil {
		return result, err
	}
	terms := evidenceTerms(q)
	if len(terms) == 0 {
		return result, nil
	}
	files, partial, err := h.library.index(p)
	if err != nil {
		return result, err
	}
	result.Partial = partial
	var all []ProjectSource
	for _, f := range files {
		if h.library.cancelled.Load() {
			return result, stale
		}
		r := fileMatch(f, terms)
		if r.score > 0 {
			all = append(all, r)
		}
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if _, _, err = s.evidenceScope(id, rev); err != nil {
		return ProjectEvidence{}, err
	}
	if !draft {
		all = append(all, s.matchHistory(id, terms)...)
	}
	slices.SortStableFunc(all, func(a, b ProjectSource) int { return b.score - a.score })
	counts := map[string]int{}
	for _, x := range all {
		if draft && (x.Kind == "commit" || x.score < 6 || !strongMatch(x.Excerpt, terms)) {
			continue
		}
		if counts[x.Kind] >= 3 {
			continue
		}
		counts[x.Kind]++
		result.Sources = append(result.Sources, x)
		if len(result.Sources) == 8 {
			break
		}
	}
	if draft && (counts["code"] < 1 || len(result.Sources) < 2) {
		result.Sources = nil
	}
	if !draft {
		h.lastQuestion = q
		h.lastSources = slices.Clone(result.Sources)
	}
	return result, nil
}
func (r ProjectSource) location() string {
	if r.Kind == "commit" || r.Kind == "session" {
		return r.Path
	}
	return r.Path + "#L" + strconv.Itoa(r.Line)
}

// Match earlier locally executed turns too. A native history import alone
// never makes its prior messages evidence for the assistant.
func (s *Service) matchHistory(id string, terms []string) []ProjectSource {
	var hits []ProjectSource
	for _, a := range s.sessions {
		if !eligible(a, id) {
			continue
		}
		var best ProjectSource
		for i := len(a.Items) - 1; i >= 0; i-- {
			it := &a.Items[i]
			if it.Role != "user" || it.ExecutionID == "" || it.AssistantOrigin != "" || it.State == "queued" || it.State == "unsent" {
				continue
			}
			text := reportExcerpt(it.Text)
			score := termScore(strings.ToLower(text), terms)
			if score <= best.score {
				continue
			}
			var bound int
			if s.db.QueryRow("SELECT 1 FROM executions WHERE project_id=? AND session_id=? AND execution_id=? AND state NOT IN ('removed','queued')", id, a.ID, it.ExecutionID).Scan(&bound) != nil {
				continue
			}
			best = ProjectSource{Kind: "session", Path: a.Title, Session: a.ID, Message: it.ID, Version: digest([]byte(text)), Excerpt: text, score: score}
		}
		if best.score > 0 {
			hits = append(hits, best)
		}
	}
	return hits
}
func locateSource(p Project, r ProjectSource) (string, error) {
	if !allowedSource(r.Path) || sourceKind(r.Path) != r.Kind {
		return "", stale
	}
	root, err := os.OpenRoot(p.Directory)
	if err != nil {
		return "", stale
	}
	defer root.Close()
	data, _, err := sourceBytes(root, r.Path)
	if err != nil || digest(data) != r.Version {
		return "", errors.New("来源已变化，请重新检索")
	}
	lines := strings.Split(string(data), "\n")
	if r.Line < 1 || r.Line > len(lines) || !safeLine(lines[r.Line-1]) {
		return "", stale
	}
	return string(data), nil
}

type EvidencePreview struct {
	Start int
	Lines []string
}

func (s *Service) ResolveEvidence(id string, rev int64, r ProjectSource) (EvidencePreview, error) {
	s.mu.Lock()
	p, _, err := s.evidenceScope(id, rev)
	s.mu.Unlock()
	if err != nil {
		return EvidencePreview{}, err
	}
	data, err := locateSource(p, r)
	if err != nil {
		return EvidencePreview{}, err
	}
	lines := strings.Split(data, "\n")
	start := max(1, r.Line-8)
	out := EvidencePreview{Start: start}
	for _, line := range lines[start-1 : min(len(lines), r.Line+14)] {
		if !safeLine(line) {
			line = "〔已隐藏〕"
		}
		out.Lines = append(out.Lines, line)
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if _, _, e := s.evidenceScope(id, rev); e != nil {
		return EvidencePreview{}, e
	}
	return out, nil
}
func (s *Service) PinProjectSource(id string, rev int64, r ProjectSource, on bool) error {
	if on {
		if _, e := s.ResolveEvidence(id, rev, r); e != nil {
			return e
		}
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if _, _, e := s.evidenceScope(id, rev); e != nil {
		return e
	}
	key := "pin/" + digest(encode([]string{id, r.location()}))
	tx, e := s.db.Begin()
	if e != nil {
		return e
	}
	defer tx.Rollback()
	if _, e = tx.Exec("DELETE FROM assistant_activity WHERE project=? AND id=?", id, key); e != nil {
		return e
	}
	if on {
		loc := ProjectSource{Kind: r.Kind, Path: r.Path, Line: r.Line, Version: r.Version}
		if e = logHelper(tx, id, AssistantActivity{ID: key, Kind: "pin", Text: loc.location(), Sources: []ProjectSource{loc}}); e != nil {
			return e
		}
	}
	if e = tx.Commit(); e == nil {
		s.helperChanged(id)
	}
	return e
}

// The user elects to share locations with this new conversation. Never put
// matched source text or historical conversations into the outgoing command.
type DraftEvidence struct {
	Revision int64
	Sources  []ProjectSource
}

func (s *Service) checkDraftEvidence(c Command) error {
	d := c.AssistantRefs
	if d == nil {
		return nil
	}
	p, h, e := s.evidenceScope(c.ProjectID, d.Revision)
	if e != nil || h.config.Mode != "assist" || c.Action != "new" || c.Session != "" || c.Directory != p.Directory || len(d.Sources) == 0 || len(d.Sources) > 3 {
		return assistantStale
	}
	for _, r := range d.Sources {
		if _, e = locateSource(p, r); e != nil {
			return e
		}
	}
	return nil
}

func strongMatch(text string, terms []string) bool {
	text = strings.ToLower(text)
	matched := 0
	for _, v := range terms {
		if !strings.Contains(text, v) {
			continue
		}
		if !han.MatchString(v) && len(v) >= 6 {
			return true
		}
		matched++
	}
	return matched >= 2
}
