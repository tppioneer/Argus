//go:build agx_example

package live

import (
	"argus.local/desktop/internal/agxsample"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"testing"
	"time"
)

func TestAdditionalACP(t *testing.T) {
	dir := t.TempDir()
	bin := filepath.Join(dir, agxsample.ID)
	if runtime.GOOS == "windows" {
		bin += ".exe"
	}
	build := exec.Command("go", "build", "-mod=readonly", "-tags", "agx_example", "-o", bin, "../agxsample/cmd")
	if out, e := build.CombinedOutput(); e != nil {
		t.Fatalf("%v %s", e, out)
	}
	t.Setenv("PATH", dir+string(os.PathListSeparator)+os.Getenv("PATH"))
	root := t.TempDir()
	start := func() *Service {
		s, e := open(root, []string{})
		if e != nil {
			t.Fatal(e)
		}
		return s
	}
	s := start()
	defer func() { Close(s) }()
	d := s.AgentDirectory()
	count := 0
	for _, p := range d.Products {
		count += len(p.Channels)
	}
	if len(d.Products) != 6 || count != 7 || d.Products[5].ProductID != agxsample.ID || productID(agxsample.ID) != agxsample.ID {
		t.Fatal(d)
	}
	programs, e := s.ScanAgent(agxsample.ID, "", false)
	if e != nil || len(programs) != 1 || !programs[0].Usable() {
		t.Fatal(e, programs)
	}
	pref, e := s.Preferences()
	if e != nil {
		t.Fatal(e)
	}
	pref.DefaultAgent = agxsample.ID
	if e = s.SavePreferences(pref); e != nil {
		t.Fatal(e)
	}
	c := Command{Agent: agxsample.ID, Program: programs[0].Path, Directory: s.directory, ProjectID: useDefaultProject(t, s).ID, Text: "hello"}
	for _, step := range []string{"new", "close", "resume", "send"} {
		c.Action, c.ID = step, uid()
		id, e := s.Dispatch(c)
		if e != nil {
			t.Fatal(step, e)
		}
		c.Session = id
		if step == "close" {
			Close(s)
			s = start()
			saved, e := s.Preferences()
			if e != nil || saved.DefaultAgent != agxsample.ID {
				t.Fatal("saved selection", e)
			}
			continue
		}
		if step == "resume" {
			continue
		}
		want := "sample first"
		if step == "send" {
			want = "sample resumed"
		}
		chunk := false
		for end := time.Now().Add(12 * time.Second); ; time.Sleep(5 * time.Millisecond) {
			snap, e := s.Snapshot()
			if e != nil || len(snap.Sessions) != 1 {
				t.Fatal(step, e)
			}
			v := snap.Sessions[0]
			last := v.Messages[len(v.Messages)-1]
			if last.State == "streaming" && last.Text == "sample " {
				chunk = true
			}
			if v.State == "ready" && last.Text == want && v.Thread == "sample-thread" && chunk {
				t.Log(step, v.Thread, last.Text)
				break
			}
			if time.Now().After(end) {
				t.Fatal(step, v.State, v.Notice, last.State, last.Text, chunk)
			}
		}
	}
}
