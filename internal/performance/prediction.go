package performance

import (
	"archive/zip"
	"encoding/json"
	"errors"
	"math"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"time"
)

// Prediction contains only counters and fixed classifications. It never carries
// user text, model names, session identifiers, endpoint or exception strings.
type Prediction struct {
	Ticket                       string `json:"-"`
	Route, Outcome, CancelReason string
	Elapsed                      time.Duration
	Input, Output, Total         *int64
}

// RecordPrediction is not a Wails method. Serialize updates with clear, disable
// and export, without waiting for disk I/O on a conversation's response path.
func RecordPrediction(s *Service, p Prediction) {
	select {
	case s.requests <- request{action: "prediction", prediction: &p, at: time.Now().UTC()}:
	default:
	}
}

// Fixed fields keep untrusted strings out of both daily reports and ZIP exports.
type predictionCancellations struct {
	DraftChanged    int64 `json:"draft_changed"`
	Composition     int64 `json:"composition"`
	Escape          int64 `json:"escape"`
	EditorClosed    int64 `json:"editor_closed"`
	ContextChanged  int64 `json:"context_changed"`
	NewTurn         int64 `json:"new_turn"`
	SettingsChanged int64 `json:"settings_changed"`
	Shutdown        int64 `json:"shutdown"`
	Unknown         int64 `json:"unknown"`
}

func (c *predictionCancellations) add(reason string) {
	switch reason {
	case "draft_changed":
		c.DraftChanged++
	case "composition":
		c.Composition++
	case "escape":
		c.Escape++
	case "editor_closed":
		c.EditorClosed++
	case "context_changed":
		c.ContextChanged++
	case "new_turn":
		c.NewTurn++
	case "settings_changed":
		c.SettingsChanged++
	case "shutdown":
		c.Shutdown++
	default:
		c.Unknown++
	}
}

type predictionStats struct {
	Attempts              int64                   `json:"attempts"`
	Shown                 int64                   `json:"shown"`
	TabAccepted           int64                   `json:"tab_accepted"`
	Dismissed             int64                   `json:"dismissed"`
	SentOriginal          int64                   `json:"sent_original"`
	SentEdited            int64                   `json:"sent_edited"`
	ManualExact           int64                   `json:"manual_exact"`
	ManualNormalized      int64                   `json:"manual_normalized"`
	AcceptancePercent     *float64                `json:"acceptance_percent"`
	TokensPerAcceptedSend *float64                `json:"tokens_per_accepted_send"`
	Produced              int64                   `json:"produced"`
	YieldPercent          float64                 `json:"yield_percent"`
	Abstained             int64                   `json:"abstained"`
	Invalid               int64                   `json:"invalid"`
	Unavailable           int64                   `json:"unavailable"`
	Failed                int64                   `json:"failed"`
	Canceled              int64                   `json:"canceled"`
	CancelReasons         predictionCancellations `json:"cancel_reasons"`
	Timeout               int64                   `json:"timeout"`
	Stale                 int64                   `json:"stale"`
	ElapsedMS             int64                   `json:"elapsed_ms"`
	AverageMS             float64                 `json:"average_ms"`
	MaxMS                 int64                   `json:"max_ms"`
	InputTokens           *int64                  `json:"input_tokens"`
	OutputTokens          *int64                  `json:"output_tokens"`
	TotalTokens           *int64                  `json:"total_tokens"`
	UsageReported         int64                   `json:"usage_reported"`
	UsageUnknown          int64                   `json:"usage_unknown"`
}

func addTokens(sum **int64, value *int64) {
	if value == nil || *value < 0 {
		return
	}
	if *sum == nil {
		*sum = new(int64)
	}
	**sum += *value
}

func (s *predictionStats) add(p Prediction) {
	s.Attempts++
	switch p.Outcome {
	case "produced":
		s.Produced++
	case "abstained":
		s.Abstained++
	case "invalid":
		s.Invalid++
	case "unavailable":
		s.Unavailable++
	case "canceled":
		s.Canceled++
		s.CancelReasons.add(p.CancelReason)
	case "timeout":
		s.Timeout++
	case "stale":
		s.Stale++
	default:
		s.Failed++
	}
	ms := p.Elapsed.Milliseconds()
	s.ElapsedMS += ms
	s.MaxMS = max(s.MaxMS, ms)
	s.AverageMS = math.Round(100*float64(s.ElapsedMS)/float64(s.Attempts)) / 100
	s.YieldPercent = math.Round(10000*float64(s.Produced)/float64(s.Attempts)) / 100
	addTokens(&s.InputTokens, p.Input)
	addTokens(&s.OutputTokens, p.Output)
	if p.Total == nil && p.Input != nil && p.Output != nil && *p.Input >= 0 && *p.Output >= 0 {
		total := *p.Input + *p.Output
		p.Total = &total
	}
	if p.Total != nil && *p.Total >= 0 {
		s.UsageReported++
		addTokens(&s.TotalTokens, p.Total)
	} else {
		s.UsageUnknown++
	}
}

type predictionDay struct {
	Overall predictionStats             `json:"overall"`
	Routes  map[string]*predictionStats `json:"by_route"`
}

var predictionRoutes = []string{"codex_shared", "codex_isolated", "opencode_acp", "opencode_api", "dsh_api", "unresolved"}
var predictionName = regexp.MustCompile(`^input-prediction-([0-9]{8})\.json$`)

func readPredictionDay(path string) (predictionDay, error) {
	day := predictionDay{Routes: make(map[string]*predictionStats)}
	info, err := os.Lstat(path)
	if os.IsNotExist(err) {
		return day, nil
	}
	if err != nil {
		return day, err
	}
	if !info.Mode().IsRegular() || info.Size() > 64<<10 {
		return day, os.ErrInvalid
	}
	b, err := os.ReadFile(path)
	if err != nil {
		return day, err
	}
	if err = json.Unmarshal(b, &day); err != nil || day.Routes == nil {
		return day, os.ErrInvalid
	}
	// .252 wrote totals without any cause fields.
	day.Overall.restoreLegacyCancellations()
	for route, row := range day.Routes {
		if row == nil || !slices.Contains(predictionRoutes, route) {
			return day, os.ErrInvalid
		}
		row.restoreLegacyCancellations()
	}
	return day, nil
}

func (s *predictionStats) restoreLegacyCancellations() {
	if s.Canceled > 0 && s.CancelReasons == (predictionCancellations{}) {
		s.CancelReasons.Unknown = s.Canceled
	}
}

// The app is single-instance, with a single diagnostics worker. Replace the
// day atomically so a restart can resume from the last complete snapshot.
func (dir logs) updatePrediction(at time.Time, route string, update func(*predictionStats)) error {
	folder := dir.path("statics")
	if err := os.Mkdir(folder, 0700); err != nil && !os.IsExist(err) {
		return err
	}
	info, err := os.Lstat(folder)
	if err != nil || !info.IsDir() || !slices.Contains(predictionRoutes, route) {
		return os.ErrInvalid
	}
	path := filepath.Join(folder, "input-prediction-"+at.UTC().Format("20060102")+".json")
	day, err := readPredictionDay(path)
	if err != nil {
		return err
	}
	if day.Routes[route] == nil {
		day.Routes[route] = new(predictionStats)
	}
	for _, row := range []*predictionStats{&day.Overall, day.Routes[route]} {
		update(row)
		row.TokensPerAcceptedSend = nil
		if row.Shown > 0 {
			row.AcceptancePercent = new(math.Round(10000*float64(row.TabAccepted)/float64(row.Shown)) / 100)
		}
		if n := row.SentOriginal + row.SentEdited; n > 0 && row.UsageUnknown == 0 && row.TotalTokens != nil {
			row.TokensPerAcceptedSend = new(math.Round(100*float64(*row.TotalTokens)/float64(n)) / 100)
		}
	}
	f, err := os.CreateTemp(folder, ".prediction-*.tmp")
	if err != nil {
		return err
	}
	defer os.Remove(f.Name())
	enc := json.NewEncoder(f)
	enc.SetIndent("", "  ")
	if err = errors.Join(enc.Encode(day), f.Close()); err != nil {
		return err
	}
	return os.Rename(f.Name(), path)
}

// Only touch our own regular files. Other statistics may share this directory.
func (dir logs) predictionFiles(visit func(path, day string) error) error {
	folder := dir.path("statics")
	info, err := os.Lstat(folder)
	if os.IsNotExist(err) {
		return nil
	}
	if err != nil || !info.IsDir() {
		return os.ErrInvalid
	}
	files, err := os.ReadDir(folder)
	if err != nil {
		return err
	}
	for _, f := range files {
		match := predictionName.FindStringSubmatch(f.Name())
		if match == nil || !f.Type().IsRegular() {
			continue
		}
		if err = visit(filepath.Join(folder, f.Name()), match[1]); err != nil {
			return err
		}
	}
	return nil
}

func (dir logs) prunePredictions(now time.Time) error {
	first := now.UTC().AddDate(0, 0, -6).Format("20060102")
	last := now.UTC().Format("20060102")
	return dir.predictionFiles(func(path, day string) error {
		if now.IsZero() || day < first || day > last {
			return os.Remove(path)
		}
		return nil
	})
}

func (dir logs) exportPredictions(z *zip.Writer) error {
	return dir.predictionFiles(func(path, day string) error {
		report, err := readPredictionDay(path)
		if err != nil {
			return err
		}
		w, err := z.Create("statics/" + filepath.Base(path))
		if err != nil {
			return err
		}
		return json.NewEncoder(w).Encode(report)
	})
}
