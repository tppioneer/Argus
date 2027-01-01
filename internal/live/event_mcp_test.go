package live

import (
	"encoding/json"
	"testing"
)

func TestSourceTemplates(t *testing.T) {
	for _, kind := range []string{"dts", "mr"} {
		cfg := SourceMapping{Kind: kind, Rows: "data.rows", Next: "next", Fields: map[string]string{"id": "key", "resource": "key", "revision": "rev", "summary": "title", "sha": "head.sha"}}
		rows, next, e := mapPage(cfg, json.RawMessage(`{"data":{"rows":[{"key":25761008,"rev":"2","title":"导出","head":{"sha":"abc"}}]},"next":"p2"}`))
		if e != nil || len(rows) != 1 || rows[0].ID != "25761008" || rows[0].Head != "abc" || next != "p2" {
			t.Fatal(e)
		}
	}
}
