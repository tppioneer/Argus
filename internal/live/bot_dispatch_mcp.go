package live

import (
	"encoding/json"
	"slices"
	"strings"
)

func dispatchTool() object {
	str := object{"type": "string"}
	return tool("dispatch_tasks", "Dispatch only the latest explicit request. Default is analysis. For explicit local repairs request outcome=local. For Git delivery request approval on the saved plan instead. Quote the entire current instruction verbatim. Also quote only the common read-only analysis requirements in analysisRequest, excluding selection and timing, or leave it empty. Use the exact intentRef and unchanged selected IDs from the snapshot or the just-created plan if directReadEligible. Use planVersion and expectedRevision from the response. If changes are requested revise the plan first. After acceptance end this turn with a brief acknowledgement. Argus wakes on results. Do not poll or wait.", object{
		"outcome": object{"type": "string", "enum": []string{"analyze", "local"}}, "intentRef": str, "instruction": str, "analysisRequest": str, "selectedTaskIds": object{"type": "array", "items": str}, "batchId": str, "planVersion": object{"type": "integer"}, "expectedRevision": object{"type": "integer"}, "planRevision": object{"type": "integer"},
	}, "intentRef", "instruction", "batchId", "selectedTaskIds")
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

// A card can be approved while the planner is still producing its reply.
// Only acknowledge a receipt from this exact plan. Never re-apply the tool's
// proposed selection, executor or mode over a user's saved decision.
func (m *coordinator) cardReceipt(db dbReader) (Batch, bool) {
	plan := m.newPlan
	if plan.ID == "" || m.run == "" {
		return Batch{}, false
	}
	b, err := batchFrom(db, plan.ID)
	if err != nil || b.PlannerID != m.run || b.BotID != m.bot || b.ConversationID != m.conversation || b.Version != plan.Version || b.Revision <= plan.Revision || b.Authorization == "" {
		return Batch{}, false
	}
	for _, t := range b.Tasks {
		if g := t.Mandate; g != nil && (g.Source == "approval" || g.Source == "handoff") && b.permits(t) {
			return b, true
		}
	}
	return Batch{}, false
}

func (m *coordinator) confirmedPlan() object {
	s := m.host
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return nil
	}
	b, ok := m.cardReceipt(s.db)
	if !ok {
		return nil
	}
	m.handled = "dispatch"
	return object{"terminal": true, "status": "alreadyTracked", "state": b.State, "batchId": b.ID, "planVersion": b.Version, "revision": b.Revision, "next": "User confirmed the card. Acknowledge its current state and end this turn."}
}

func (m *coordinator) dispatchTasks(args json.RawMessage) (object, error) {
	var r struct {
		Outcome, IntentRef, Instruction, AnalysisRequest, BatchID string
		PlanVersion, ExpectedRevision, PlanRevision               int
		SelectedTaskIDs                                           []string
	}
	c := m.input
	if json.Unmarshal(args, &r) != nil || r.IntentRef != c.ID || strings.TrimSpace(r.Instruction) != c.Text || len(c.Files) != 0 || m.handled != "" {
		return nil, stale
	}
	c.requirement = r.AnalysisRequest
	b := m.snapshot
	if m.created != "" {
		if r.BatchID == m.created {
			if receipt := m.confirmedPlan(); receipt != nil {
				return receipt, nil
			}
		}
		// Only current-turn sources can be dispatched without a second decision.
		if !m.direct {
			return object{"status": "needsApproval", "batchId": m.created}, nil
		}
		b = m.newPlan
		c.Deferred = nil
		c.Workers = nil
	} else if c.Revision != b.Revision || b.ID == "" {
		return nil, stale
	}
	if (len(b.Tasks) == 1 && b.Tasks[0].Once != nil) || previewOnly.MatchString(c.Text) {
		return object{"status": "needsApproval", "batchId": b.ID}, nil
	}
	if r.ExpectedRevision == 0 && r.PlanVersion == 0 {
		r.ExpectedRevision = r.PlanRevision
		r.PlanVersion = b.Version
	}
	expected := selectedTasks(b, c.Deferred)
	slices.Sort(expected)
	slices.Sort(r.SelectedTaskIDs)
	if len(expected) == 0 || !slices.Equal(expected, r.SelectedTaskIDs) || r.BatchID != b.ID || b.Revision != r.ExpectedRevision || b.Version != r.PlanVersion {
		return object{"status": "needsClarification"}, nil
	}
	mode := "read"
	if r.Outcome == "local" {
		if b.Contract != 1 || b.State != "review" || !explicitLocal(c.Text) {
			return object{"status": "needsApproval", "batchId": b.ID}, nil
		}
		mode = "verify"
	} else if r.Outcome != "" && r.Outcome != "analyze" {
		return nil, stale
	}
	s := m.host
	var saved Batch
	var err error
	switch b.State {
	case "review":
		saved, err = s.approvePlan(Approval{BatchID: b.ID, Revision: b.Revision, Mode: mode, Start: true, Deferred: c.Deferred, Workers: c.Workers}, &c)
	case "approved", "paused":
		if b.Mode != "read" {
			return object{"status": "needsApproval"}, nil
		}
		saved, err = s.controlBatch(BatchAction{BatchID: b.ID, Revision: b.Revision, Action: "start"}, &c)
	default:
		return object{"status": "alreadyTracked", "state": b.State}, nil
	}
	if err != nil {
		if err == stale && m.created != "" {
			if receipt := m.confirmedPlan(); receipt != nil {
				return receipt, nil
			}
		}
		return nil, err
	}
	m.handled = "dispatch"
	var items []object
	for _, t := range saved.Tasks {
		if slices.Contains(expected, t.ID) {
			goal := "analyze"
			if t.Mandate != nil {
				goal = t.Mandate.Outcome
			}
			state := t.State
			if state == "ready" {
				state = "queued"
			}
			items = append(items, object{"taskId": t.ID, "outcome": goal, "state": state})
		}
	}
	return object{"terminal": true, "completion": "event", "items": items, "planVersion": saved.Version, "status": "accepted", "batchId": saved.ID, "revision": saved.Revision, "planRevision": saved.Version, "selectedTaskIds": expected}, nil
}
