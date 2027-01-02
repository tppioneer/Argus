package performance

import (
	"archive/zip"
	"encoding/json"
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestPredictionStatisticsWorkflow(t *testing.T) {
	dir := logs(t.TempDir())
	path := filepath.Join(t.TempDir(), "report.zip")
	service := New(func() *Activity { return &Activity{} }, func() (string, error) { return path, nil })
	service.sampler = newSampler(4)
	service.window = func() string { return "foreground" }
	service.read = func(map[identity]process) []process { return []process{} }
	go service.run(dir)
	defer Stop(service)

	p := Prediction{Ticket: "test-receipt", Route: "codex_shared", Outcome: "produced", Elapsed: 320 * time.Millisecond, Input: new(int64(10)), Output: new(int64(4)), Total: new(int64(14))}
	RecordPrediction(service, p)
	service.PredictionFeedback(p.Ticket, "shown")
	service.PredictionFeedback(p.Ticket, "tab")
	service.PredictionFeedback(p.Ticket, "sent_original")
	// A normal NO_PREDICTION response still consumes provider tokens.
	RecordPrediction(service, Prediction{Route: "opencode_api", Outcome: "abstained", Elapsed: 180 * time.Millisecond, Input: new(int64(8)), Output: new(int64(2)), Total: new(int64(10))})
	if _, err := service.Control("export"); err != nil {
		t.Fatal(err)
	}
	files, err := os.ReadDir(dir.path("statics"))
	if err != nil || len(files) != 1 || !predictionName.MatchString(files[0].Name()) {
		t.Fatal("daily report", files, err)
	}
	name := files[0].Name()
	report, err := readPredictionDay(dir.path(filepath.Join("statics", name)))
	if err != nil {
		t.Fatal(err)
	}
	v := report.Overall
	if v.Attempts != 2 || v.Produced != 1 || v.Abstained != 1 || v.YieldPercent != 50 || v.AverageMS != 250 || v.MaxMS != 320 || v.UsageReported != 2 || *v.InputTokens != 18 || *v.OutputTokens != 6 || *v.TotalTokens != 24 {
		t.Fatalf("prediction statistics %+v", v)
	}
	if v.Shown != 1 || v.TabAccepted != 1 || v.SentOriginal != 1 || *v.AcceptancePercent != 100 || *v.TokensPerAcceptedSend != 24 || *report.Routes[p.Route].TokensPerAcceptedSend != 14 {
		t.Fatalf("prediction adoption %+v", v)
	}
	z, err := zip.OpenReader(path)
	if err != nil {
		t.Fatal(err)
	}
	defer z.Close()
	f, err := z.Open("statics/" + name)
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	var exported predictionDay
	if err = json.NewDecoder(f).Decode(&exported); err != nil || exported.Overall.Attempts != 2 || exported.Overall.SentOriginal != 1 || exported.Routes["codex_shared"].Produced != 1 || exported.Routes["opencode_api"].Abstained != 1 {
		t.Fatal("exported statistics", err)
	}
	// The user starts typing while the next suggestion is in flight.
	RecordPrediction(service, Prediction{Route: "codex_shared", Outcome: "canceled", CancelReason: "draft_changed", Elapsed: 425 * time.Millisecond})
	if _, err = service.Control("status"); err != nil {
		t.Fatal(err)
	}
	day, err := readPredictionDay(dir.path(filepath.Join("statics", name)))
	if err != nil || day.Overall.Canceled != 1 || day.Overall.CancelReasons.DraftChanged != 1 || day.Routes[p.Route].CancelReasons.DraftChanged != 1 {
		t.Fatal("prediction cancel reasons", day.Overall, err)
	}
	if _, err = service.Control("clear"); err != nil {
		t.Fatal(err)
	}
	if files, err = os.ReadDir(dir.path("statics")); err != nil || len(files) != 0 {
		t.Fatal("clear statistics", files, err)
	}
}
