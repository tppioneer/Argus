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

func TestWorkerDelivery(t *testing.T) {
	ref := os.Getenv("ARGUS_TEST_CHECK_IMAGE")
	if ref == "" {
		t.Skip("requires local verification fixture")
	}
	checkProfiles["fixture"] = [2]string{ref, "/usr/local/bin/argus-check"}
	defer delete(checkProfiles, "fixture")
	s, err := open(t.TempDir(), nil)
	if err != nil {
		t.Fatal(err)
	}
	defer Close(s)
	useDefaultProject(t, s)
	d, err := s.SaveBotDeliveryDefaults(s.projects[0].ID, 0, DeliveryDefaults{Method: "mr", Pattern: "fix/{task-id}", Target: "develop", Sync: true})
	if err != nil {
		t.Fatal(err)
	}
	if again, e := s.GetBotDeliveryDefaults(s.projects[0].ID); e != nil || again != d {
		t.Fatal(again, e)
	}
	dir := s.directory
	git := func(args ...string) string {
		v, e := gitAt(dir, args...)
		if e != nil {
			t.Fatal(e)
		}
		return v
	}
	git("init", "-b", "develop")
	git("config", "user.name", "Argus")
	git("config", "user.email", "argus@example.invalid")
	git("commit", "--allow-empty", "-m", "base")
	remote := t.TempDir()
	git("init", "--bare", remote)
	git("remote", "add", "origin", remote)
	git("push", "origin", "develop")
	git("checkout", "-b", "fix/answer")
	var facts []WorkerFact
	for _, p := range []string{"answer.txt", "expected.txt"} {
		f := WorkerFact{Tool: "repo_edit"}
		if _, err := runRepoTool(dir, f.Tool, repoRequest{Path: p, After: "42\n"}, true, &f); err != nil {
			t.Fatal(err)
		}
		facts = append(facts, f)
	}
	f := WorkerFact{Tool: "repo_test"}
	if _, err := isolatedTest(context.Background(), dir, "fixture", &f); err != nil || f.Exit != 0 {
		t.Fatal(err, f)
	}
	files, check := workerFiles(dir, append(facts, f))
	if len(files) != 2 {
		t.Fatal(files)
	}
	git("config", "alias.mr", "!echo https://example.invalid/mr/42")
	origin, _ := remoteInfo(dir)
	r := GitReceipt{Verification: &check, Branch: "fix/answer", Head: git("rev-parse", "HEAD"), Origin: origin, Plan: GitPlan{Method: "mr", Target: d.Target, Sync: true}}
	state, note := deliverGit(dir, &r, "fix: answer", files, func(GitReceipt) bool { return true })
	if state != "done" || r.MR == "" || !strings.HasPrefix(git("ls-remote", "origin", "refs/heads/fix/answer"), r.Commit) {
		t.Fatal(state, note, r)
	}
	t.Log("project preference, isolated retest, committed two files, confirmed remote ref and fixture MR")
}
