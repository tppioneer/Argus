package live

import (
	"encoding/json"
	"path/filepath"
)

func nativeInput(root, kind string) bool {
	b, e := readNativeFile(filepath.Join(root, "v2", "TurnStartParams.json"))
	if e != nil {
		return false
	}
	var doc struct {
		Definitions struct {
			UserInput struct {
				OneOf []struct {
					Properties struct {
						Type       struct{ Enum []string }
						Name, Path json.RawMessage
					}
				}
			}
		}
	}
	if json.Unmarshal(b, &doc) != nil {
		return false
	}
	for _, v := range doc.Definitions.UserInput.OneOf {
		p := v.Properties
		if len(p.Type.Enum) == 1 && p.Type.Enum[0] == kind && p.Name != nil && p.Path != nil {
			return true
		}
	}
	return false
}

type ToolReference struct{ ID, Name, Kind, Path, Agent, Description, Scope, Stamp string }
type sessionTool struct {
	Name, State string
	Count       int
}

func (s *Service) ReadSessionTools(id string) []sessionTool {
	s.mu.Lock()
	defer s.mu.Unlock()
	if a := s.sessions[id]; a != nil && a.link != nil && !a.restrictedContext() && a.BatchID == "" {
		return append([]sessionTool{}, a.toolStatus...)
	}
	return []sessionTool{}
}
