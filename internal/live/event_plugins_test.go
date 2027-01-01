package live

import (
	"archive/zip"
	"io"
	"os"
	"path/filepath"
	"testing"
)

func testPackage(t *testing.T, v EventManifest) string {
	t.Helper()
	path := filepath.Join(t.TempDir(), "source.zip")
	f, e := os.Create(path)
	if e != nil {
		t.Fatal(e)
	}
	w := zip.NewWriter(f)
	m, e := w.Create("manifest.json")
	if e != nil {
		t.Fatal(e)
	}
	if _, e = m.Write(encode(v)); e != nil {
		t.Fatal(e)
	}
	if v.Runtime == "stdio" {
		program, e := w.Create("producer.exe")
		if e != nil {
			t.Fatal(e)
		}
		if _, e = io.WriteString(program, "sample fixture"); e != nil {
			t.Fatal(e)
		}
	}
	if w.Close() != nil || f.Close() != nil {
		t.Fatal("package")
	}
	return path
}
func TestSourceInstall(t *testing.T) {
	s, e := open(t.TempDir(), nil)
	if e != nil {
		t.Fatal(e)
	}
	defer Close(s)
	path := testPackage(t, EventManifest{ID: "im", Name: "样本", Protocol: 1, Runtime: "stdio", Entry: "producer.exe", Version: "1", Account: "demo", Events: []string{"mention"}, Permissions: []string{"read"}})
	src, e := s.PreviewEventSource(path)
	if e != nil {
		t.Fatal(e)
	}
	if e = s.InstallEventSource(path, src.Hash, src.Revision); e != nil {
		t.Fatal(e)
	}
	list, e := s.EventSources()
	if e != nil || len(list) != 1 || list[0].Enabled {
		t.Fatal(e)
	}
	if e = s.SetEventSource(src.Instance, list[0].Revision, "remove"); e != nil {
		t.Fatal(e)
	}
	list, e = s.EventSources()
	if e != nil || len(list) != 0 {
		t.Fatal(e)
	}
}
