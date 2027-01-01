package live

import (
	"archive/zip"
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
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
func TestEventBridgeDelivery(t *testing.T) {
	s, e := open(t.TempDir(), nil)
	if e != nil {
		t.Fatal(e)
	}
	defer Close(s)
	v := EventManifest{ID: "inbox", Version: "1", Account: "demo", Name: "消息", Runtime: "bridge", Protocol: 1, Events: []string{"mention"}, Permissions: []string{"read"}}
	path := testPackage(t, v)
	src, e := s.PreviewEventSource(path)
	if e != nil {
		t.Fatal(e)
	}
	if e = s.InstallEventSource(path, src.Hash, 0); e != nil {
		t.Fatal(e)
	}
	if e = s.SetEventSource(src.Instance, 1, "enable"); e != nil {
		t.Fatal(e)
	}
	var pair BridgePair
	for range 100 {
		pair, e = s.pairEventBridge(src.Instance, 2)
		if e == nil {
			break
		}
		time.Sleep(10 * time.Millisecond)
	}
	if e != nil {
		t.Fatal(e)
	}
	evt := sourceEvent{ID: "m1", Revision: "1", Type: "mention", Resource: "im/dev/1", Thread: "thread1", Actor: "dev", Summary: "请看这条检视意见"}
	req, _ := http.NewRequest("POST", pair.Endpoint, bytes.NewReader(encode(evt)))
	req.Header.Set("Authorization", "Bearer "+pair.Token)
	res, e := http.DefaultClient.Do(req)
	if e != nil {
		t.Fatal(e)
	}
	defer res.Body.Close()
	var ack intakeAck
	if json.NewDecoder(res.Body).Decode(&ack) != nil || ack.Receipt == "" || ack.Status != "accepted" {
		t.Fatal("no receipt", res.StatusCode)
	}
	if e = s.SetEventSource(src.Instance, 2, "disable"); e != nil {
		t.Fatal(e)
	}
	var thread string
	if e = s.db.QueryRow("SELECT json_extract(data,'$.threadId') FROM bot_incoming WHERE receipt=?", ack.Receipt).Scan(&thread); e != nil || thread != "thread1" {
		t.Fatal(e)
	}
}

func TestManagedSourceProtocol(t *testing.T) {
	s, e := open(t.TempDir(), nil)
	if e != nil {
		t.Fatal(e)
	}
	defer Close(s)
	v := EventSource{Instance: "producer", EventManifest: EventManifest{Account: "fixture", Runtime: "stdio", Events: []string{"mention"}}}
	p := &sourceProcess{cancel: func() {}}
	s.producers = map[string]*sourceProcess{v.Instance: p}
	v.Enabled = true
	v.Revision = 1
	if _, e = s.db.Exec("INSERT INTO event_sources VALUES(?,1,?,1,0)", v.Instance, string(encode(v))); e != nil {
		t.Fatal(e)
	}
	var lines bytes.Buffer
	for _, r := range []string{`{"jsonrpc":"2.0","id":1,"result":{"protocol":1}}`, `{"jsonrpc":"2.0","id":2,"method":"event","params":{"eventId":"m1","revision":"1","resource":"im/dev/1","type":"mention","summary":"review"}}`} {
		lines.WriteString(r + "\n")
	}
	var out bytes.Buffer
	s.pluginRPC(context.Background(), v, p, &out, &lines)
	if !strings.Contains(out.String(), `"status":"accepted"`) {
		t.Fatal("no ack")
	}
}
