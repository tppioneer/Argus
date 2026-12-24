package live

import (
	"argus.local/desktop/internal/agent"
	"encoding/json"
	"testing"
)

func TestCodexSourcesAtSharedRoot(t *testing.T) {
	root, other := t.TempDir(), t.TempDir()
	scope := []Project{{ID: "orbit", Directory: root}}
	call := func(_ string, method string, params object, dst any) bool {
		var reply object
		switch method {
		case "project/list":
			if params["cursor"] == nil {
				reply = object{"data": []object{{"id": "dev", "name": "功能开发", "roots": []object{{"path": root}, {"path": other}}}}, "nextCursor": "more"}
			} else {
				reply = object{"data": []object{{"id": "docs", "name": "文档设计", "roots": []object{{"path": root}}}}}
			}
		case "thread/list":
			reply = object{"data": []object{{"id": "1", "cwd": root, "projectId": "dev"}, {"id": "2", "cwd": root, "projectId": "docs"}, {"id": "3", "cwd": root, "projectId": nil}}}
		}
		return json.Unmarshal(encode(reply), dst) == nil
	}
	catalog := listOrigins(call, true, scope)
	var rows []CodexOrigin
	err := walkCodex(call, agent.Installation{}, scope, "codex", "default", catalog, func(r nativeRow, _ string) bool { rows = append(rows, r.origin); return true })
	if err != nil || len(rows) != 3 || rows[0].Name != "功能开发" || len(rows[0].Roots) != 2 || rows[1].Key != "project:docs" || rows[2].Key != "unassigned" {
		t.Fatal(rows, err)
	}
}
