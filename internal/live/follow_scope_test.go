package live

import (
	"strings"
	"testing"
)

func TestExplainFinishedTask(t *testing.T) {
	t1 := Task{ID: "export", State: "verified", Mode: "mr", ResultID: "result", ExecutionID: "exec"}
	if !canExplain(t1) || !strings.Contains(analysisFollow("上一次提交为什么没有解决问题？"), explainScope) {
		t.Fatal("missing read-only context")
	}
	v := Ticket{Goal: "review", State: "completed", Evidence: "!24"}
	t1.Readback = "second"
	t1.ExecutionID = "second"
	t1.State = "running"
	v.reconcile(t1)
	if v.Evidence != "!24" || v.State != "completed" {
		t.Fatal(v)
	}
}
