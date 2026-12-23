package live

import (
	"encoding/json"
	"slices"
	"strings"
)

func dispatchTool() object {
	str := object{"type": "string"}
	return tool("dispatch_tasks", "Request read-only dispatch when the latest user expressly asks to proceed. Quote the entire current instruction verbatim. Also quote only the common read-only analysis requirements in analysisRequest, excluding selection and timing, or leave it empty. Use the exact intentRef and unchanged selected IDs from the snapshot or a single new read task just created. If changes are requested revise the plan first. No second dispatch.", object{
		"intentRef": str, "instruction": str, "analysisRequest": str, "selectedTaskIds": object{"type": "array", "items": str}, "batchId": str, "planRevision": object{"type": "integer"},
	}, "intentRef", "instruction", "batchId", "planRevision", "selectedTaskIds")
}
func selectedTasks(b Batch, deferred []string) []string {
	ids := []string{}
	for _, t := range b.Tasks {
		if t.State != "deferred" && t.State != "cancelled" && !slices.Contains(deferred, t.ID) {
			ids = append(ids, t.ID)
		}
	}
	return ids
}
func (m *coordinator) dispatchTasks(args json.RawMessage) (object, error) {
	var r struct {
		IntentRef, Instruction, AnalysisRequest, BatchID string
		PlanRevision                                     int
		SelectedTaskIDs                                  []string
	}
	c := m.input
	if json.Unmarshal(args, &r) != nil || r.IntentRef != c.ID || strings.TrimSpace(r.Instruction) != c.Text || len(c.Files) != 0 || m.handled != "" {
		return nil, stale
	}
	c.requirement = r.AnalysisRequest
	b := m.snapshot
	if m.created != "" {
		// New multi-item plans require a subsequent user decision on the saved card.
		if !m.direct {
			return object{"status": "needsApproval", "batchId": m.created}, nil
		}
		b = m.newPlan
		c.Deferred = nil
		c.Workers = nil
	} else if c.Revision != b.Revision || b.ID == "" {
		return nil, stale
	}
	expected := selectedTasks(b, c.Deferred)
	slices.Sort(expected)
	slices.Sort(r.SelectedTaskIDs)
	if len(expected) == 0 || !slices.Equal(expected, r.SelectedTaskIDs) || r.BatchID != b.ID || b.Revision != r.PlanRevision {
		return object{"status": "needsClarification"}, nil
	}
	s := m.host
	var saved Batch
	var err error
	switch b.State {
	case "review":
		saved, err = s.approvePlan(Approval{BatchID: b.ID, Revision: b.Revision, Mode: "read", Start: true, Deferred: c.Deferred, Workers: c.Workers}, &c)
	case "approved", "paused":
		if b.Mode != "read" {
			return object{"status": "needsApproval"}, nil
		}
		saved, err = s.controlBatch(BatchAction{BatchID: b.ID, Revision: b.Revision, Action: "start"}, &c)
	default:
		return object{"status": "alreadyTracked", "state": b.State}, nil
	}
	if err != nil {
		return nil, err
	}
	m.handled = "dispatch"
	return object{"status": "accepted", "batchId": saved.ID, "revision": saved.Revision, "planRevision": saved.Version, "selectedTaskIds": expected}, nil
}
