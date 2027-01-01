package performance

import (
	"archive/zip"
	"bytes"
	"encoding/json"
	"io"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestPerformanceLogWorkflow(t *testing.T) {
	dir := logs(t.TempDir())
	path := filepath.Join(t.TempDir(), "diagnostics.zip")
	service := New(func() *Activity { return &Activity{ActiveSessions: 1} }, func() (string, error) { return path, nil })
	service.sampler = newSampler(4)
	service.window = func() string { return "foreground" }
	service.read = func(map[identity]process) []process {
		return []process{{key: identity{1234, 5678}, role: Host, counters: Counters{PrivateBytes: 4096}}}
	}
	go service.run(dir)
	control := func(action string) Status {
		t.Helper()
		v, err := service.Control(action)
		if err != nil {
			t.Fatal(err)
		}
		return v
	}
	if !control("status").Enabled || control("detail").DetailUntil <= time.Now().UnixMilli() {
		t.Fatal("expected detailed recording")
	}
	control("normal")
	control("export")
	z, err := zip.OpenReader(path)
	if err != nil {
		t.Fatal(err)
	}
	defer z.Close()
	f, err := z.Open("performance.jsonl")
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	dec := json.NewDecoder(f)
	for _, event := range []string{"start", "detail", "normal"} {
		var s Sample
		if err := dec.Decode(&s); err != nil || s.Event != event || s.Groups[0].PrivateBytes != 4096 || s.Activity.ActiveSessions != 1 {
			t.Fatal(event, err)
		}
		if event == "detail" && s.Processes[0].Number != 1 {
			t.Fatal("anonymous process number")
		}
	}
	control("disable")
	control("clear")
	Stop(service)
	files, err := os.ReadDir(string(dir))
	if err != nil || len(files) != 1 || files[0].Name() != "performance.disabled" {
		t.Fatal("expected only the saved preference", files, err)
	}
}

func TestIdleRounds(t *testing.T) {
	s := newSampler(4)
	var report trends
	now := s.start
	host := process{role: Host, key: identity{123, 456}}
	for i := 0; i < 18; i++ {
		host.counters.PrivateBytes = uint64(100 + i/6)
		row := s.sample(now, "tick", "foreground", &Activity{}, []process{host}, false)
		if i > 0 && *row.Groups[0].CPUPercent != 25 {
			t.Fatal("one of four processors")
		}
		report.add(row)
		host.ticks += 600_000_000
		now = now.Add(time.Minute)
	}
	var b bytes.Buffer
	if err := report.write(&b); err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(b.String(), ",102.000,10.000,建议排查") {
		t.Fatal("expected private byte trend")
	}
}

func TestDailyRecording(t *testing.T) {
	dir := logs(t.TempDir())
	s := newSampler(4)
	for i := 0; i < 9; i++ {
		row := s.sample(s.start.AddDate(0, 0, i), "tick", "background", &Activity{}, []process{{role: Host}}, false)
		if err := dir.append(row); err != nil {
			t.Fatal(err)
		}
	}
	files, err := dir.files()
	if err != nil || len(files) != 7 {
		t.Fatal("retained days", len(files), err)
	}
	if err := dir.archive(io.Discard); err != nil {
		t.Fatal(err)
	}
}

func TestPageSampling(t *testing.T) {
	s := New(nil, nil)
	s.page.request = func(serial uint32, detailed bool) {
		result := Page{MountedMessages: 20, LoadedMessages: 2000}
		if detailed {
			result.Detail = &PageDetail{Elements: 850, Tables: 10, CodeBlocks: 10}
		}
		s.PageSample(serial, result)
	}
	if p := s.page.sample(false, s.stop); p.MountedMessages != 20 || p.LoadedMessages != 2000 {
		t.Fatal(p)
	}
	if p := s.page.sample(true, s.stop); p.Detail.Elements != 850 {
		t.Fatal(p)
	}
}
