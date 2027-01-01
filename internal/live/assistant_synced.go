package live

import (
	"fmt"
	"slices"
	"strings"
)

// A synced reference is never the identity of a live execution. Only use
// snapshots already bound and materialized by the native history adapters.
const syncedPrefix = "sync/"

func canReadSynced(a *session, project string, c AssistantConfig) bool {
	return c.contextEnabled() && c.IncludeSynced && eligible(a, project) && a.Namespace != "" && a.Coverage == "full" && a.Thread != "" && !a.PendingNative && !a.archiving && a.NativeState != "missing" && a.NativeState != "unavailable"
}
func syncedEvidence(a *session) *subjectEvidence {
	return &subjectEvidence{AssistantSubject: AssistantSubject{ID: syncedPrefix + a.ID, Title: "同步历史 · " + brief(reportExcerpt(a.Title)), Phase: "同步历史", Activity: a.Activity, Version: digest(encode([]string{a.ID, a.ProjectID, a.Namespace, a.Thread, fmt.Sprint(a.seq)}))}}
}
func (s *Service) resolveSubject(x *subjectEvidence, r *assistantRun) *subjectEvidence {
	id, sync := strings.CutPrefix(x.ID, syncedPrefix)
	a := s.sessions[id]
	if !sync {
		return s.subject(a, r.project)
	}
	if canReadSynced(a, r.project, r.config) {
		return syncedEvidence(a)
	}
	return nil
}

func (s *Service) availableHistory(r *assistantRun, id string) []*subjectEvidence {
	if id != "" {
		a := s.sessions[id]
		if x := s.subject(a, r.project); x != nil {
			return []*subjectEvidence{x}
		}
		if canReadSynced(a, r.project, r.config) {
			return []*subjectEvidence{syncedEvidence(a)}
		}
		return nil
	}
	list := s.subjects(r.project)
	if !r.config.IncludeSynced {
		return list
	}
	seen := map[string]bool{}
	for _, x := range list {
		seen[x.ID] = true
	}
	for _, a := range s.sessions {
		if !seen[a.ID] && canReadSynced(a, r.project, r.config) {
			list = append(list, syncedEvidence(a))
		}
	}
	slices.SortFunc(list, func(a, b *subjectEvidence) int {
		if a.Activity > b.Activity {
			return -1
		}
		if a.Activity < b.Activity {
			return 1
		}
		return strings.Compare(a.ID, b.ID)
	})
	return list
}
