package live

import (
	"context"
	"os"
	"strings"
	"testing"
)

func TestWorkerProjectVerification(t *testing.T) {
	ref := os.Getenv("ARGUS_TEST_CHECK_IMAGE")
	if ref == "" {
		t.Skip("requires local verification fixture")
	}
	checkProfiles["fixture"] = [2]string{ref, "/usr/local/bin/argus-check"}
	defer delete(checkProfiles, "fixture")
	dir := t.TempDir()
	a := newSession()
	a.WorkerAccess = "fixture"
	for _, name := range []string{"answer.txt", "expected.txt"} {
		fact := WorkerFact{ExecutionID: "run", Tool: "repo_edit"}
		if _, e := runRepoTool(dir, "repo_edit", repoRequest{Path: name, After: "42\n"}, true, &fact); e != nil {
			t.Fatal(e)
		}
		a.WorkerFacts = append(a.WorkerFacts, fact)
	}
	f := WorkerFact{ExecutionID: "run", Tool: "repo_test"}
	result, err := isolatedTest(context.Background(), dir, "fixture", &f)
	if err != nil || f.Exit != 0 || !strings.Contains(result["output"].(string), "comparison-ok") {
		t.Fatal(result, err)
	}
	a.WorkerFacts = append(a.WorkerFacts, f)
	task := Task{ID: "a", ExecutionID: "run"}
	state, _ := a.assessWorker(&task, "两个值相符。")
	if state != "verified" || len(task.Evidence) != 3 {
		t.Fatal(state)
	}
	t.Log("multifile verification", f.Check, f.Snapshot, f.Exit)
}
