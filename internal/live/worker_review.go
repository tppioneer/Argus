package live

// WorkerReview is attached to an immutable execution result. Each revision
// is retained in bot_revisions along with its facts and original acceptance criteria.
type WorkerReview struct {
	Native                                         bool
	Effective, MCP, EvidenceSource, ReportedMR     string
	Edited                                         bool `json:",omitempty"`
	Version                                        int
	Result, Validation, Delivery, Pending, Profile string
	Attempts                                       []string
	Commit, Push, MR, Note                         string
}

func (t Task) reviewing() bool {
	return t.Review != nil && t.Review.Result == t.ResultID && t.Review.Pending != ""
}
func (t Task) receiptKey() string {
	// Only a newly verified delivery changes the review input.
	facts := []any{t.goalKey(), t.Attempt, t.ResultID, t.Evidence}
	if v := t.Review; v != nil && v.Result == t.ResultID {
		facts = append(facts, v.Edited, v.Validation, v.Profile)
		if v.Native && v.Delivery == "done" {
			facts = append(facts, v.Commit, v.Push, v.MR)
		}
	}
	return digest(encode(facts))
}
func (t Task) reviewFacts() object {
	v := t.Review
	if v == nil || v.Result != t.ResultID {
		return nil
	}
	checks := []string{}
	for _, c := range t.Checks {
		checks = append(checks, reportExcerpt(c))
	}
	return object{"version": v.Version, "criteria": checks, "source": v.EvidenceSource, "toolCount": len(t.Evidence), "validation": v.Validation, "supplements": len(v.Attempts), "delivery": v.Delivery, "commit": v.Commit, "pushed": v.Push != "", "mrRecorded": v.MR != "", "note": reportExcerpt(v.Note)}
}
func (b *Batch) settle() {
	for _, t := range b.Tasks {
		if t.State != "deferred" && t.State != "cancelled" && !t.hasReceipt() {
			return
		}
	}
	if b.State != "cancelled" {
		b.State = "done"
	}
}

// For an explicitly approved file change use its own execution proof.
// Native worker tools additionally require the bound mandate.
func (t Task) matchesWorker(a *session) bool {
	if a.WorkerAccess != "" {
		return t.Mandate != nil && t.Mandate.ID == a.WorkerAccess
	}
	if len(a.Changes) == 0 {
		return false
	}
	x := a.Changes[len(a.Changes)-1]
	return x.ExecutionID == t.ExecutionID && x.State == "verified" && x.Exit != nil && *x.Exit == 0
}
