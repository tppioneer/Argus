package live

import (
	"strings"
	"testing"
)

func TestObserveMR(t *testing.T) {
	sha := strings.Repeat("a", 40)
	task := Task{Ticket: &Ticket{ID: "export"}, Branch: "fix/export", ResultID: "r1", Review: &WorkerReview{Result: "r1", Commit: sha, MR: "!12", Delivery: "done"}}
	v := EventSource{Instance: "enterprise", EventManifest: EventManifest{Runtime: "mcp"}}
	e := sourceEvent{ID: "c12", Revision: "1", Resource: "review/12", Evidence: []string{"!12"}, Repo: "123", Type: "review", Head: sha, Target: "main", Branch: "fix/export"}
	r := reviewObservation(v, task, e, "123", "main", "review/12")
	if r.State != "observed" || r.Ticket != "export" {
		t.Fatal(r)
	}
	e.Type = "mr"
	e.Status = "merged"
	if reviewObservation(v, task, e, "123", "main", "review/12").State != "merged" {
		t.Fatal("merge proof")
	}
}
