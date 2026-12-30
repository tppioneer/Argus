package live

import "testing"

func useDefaultProject(t *testing.T, s *Service) Project {
	t.Helper()
	id, err := s.UseDefaultProject()
	if err != nil {
		t.Fatal(err)
	}
	for _, p := range s.projects {
		if p.ID == id {
			return p
		}
	}
	t.Fatal("default project missing")
	return Project{}
}
