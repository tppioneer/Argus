package live

import (
	"errors"
	"strings"
)

// Recommendations only. A preference never schedules a delivery.
type DeliveryDefaults struct {
	Revision                int
	Method, Target, Pattern string
	Sync                    bool
}

func (s *Service) GetBotDeliveryDefaults(project string) (DeliveryDefaults, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return DeliveryDefaults{}, unavailable
	}
	if _, err := s.botProject(project); err != nil {
		return DeliveryDefaults{}, err
	}
	p, e := s.preferences()
	return p.Delivery[project], e
}
func (s *Service) SaveBotDeliveryDefaults(project string, revision int, d DeliveryDefaults) (DeliveryDefaults, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return DeliveryDefaults{}, unavailable
	}
	if _, err := s.botProject(project); err != nil {
		return DeliveryDefaults{}, err
	}
	p, e := s.preferences()
	if e != nil || p.Delivery[project].Revision != revision {
		return DeliveryDefaults{}, stale
	}
	if d.Method != "read" && d.Method != "verify" && !automatic(d.Method) {
		return DeliveryDefaults{}, stale
	}
	if d.Method != "mr" {
		d.Target = ""
		d.Sync = false
	} else if !validBranch(d.Target) {
		return DeliveryDefaults{}, errors.New("请填写目标分支")
	}
	if !validPattern(d.Pattern) {
		return DeliveryDefaults{}, errors.New("分支模板需包含一次 {task-id}")
	}
	d.Revision = revision + 1
	if p.Delivery == nil {
		p.Delivery = map[string]DeliveryDefaults{}
	}
	p.Delivery[project] = d
	_, e = s.db.Exec("UPDATE agent_preferences SET data=?", string(encode(p)))
	return d, e
}
func validPattern(v string) bool {
	return len(v) <= 140 && strings.Count(v, "{task-id}") == 1 && validBranch(strings.ReplaceAll(v, "{task-id}", "task"))
}
func branchFor(pattern, id string) string {
	if !validPattern(pattern) {
		pattern = "fix/argus-{task-id}"
	}
	return strings.ReplaceAll(pattern, "{task-id}", strings.ToLower(id[:min(12, len(id))]))
}
