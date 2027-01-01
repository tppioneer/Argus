package live

// The catalog describes sources only. A root is never a grant or an inference
// of thread membership. Directory access is checked separately for every row.
type CodexOrigin struct {
	Key, Name string
	Roots     []string
}
type codexCatalog map[string]CodexOrigin

func listOrigins(call codexRPC, supported bool, scope []Project) codexCatalog {
	if !supported {
		return nil
	}
	out := codexCatalog{"": {Key: "unassigned", Name: "未关联 Codex 项目的会话"}}
	params := object{"limit": 100}
	seen := map[string]bool{}
	for {
		var page struct {
			Data []struct {
				ID, Name string
				Roots    []struct{ Path string }
			}
			NextCursor string
		}
		if !call("projects", "project/list", params, &page) {
			return nil
		}
		for _, p := range page.Data {
			if p.ID == "" {
				continue
			}
			o := CodexOrigin{Key: "project:" + p.ID, Name: p.Name}
			include := scope == nil || len(p.Roots) == 0
			for _, root := range p.Roots {
				o.Roots = append(o.Roots, root.Path)
				if _, ok := projectFor(scope, root.Path); ok {
					include = true
				}
			}
			if include {
				out[p.ID] = o
			}
		}
		if page.NextCursor == "" {
			return out
		}
		if seen[page.NextCursor] {
			return nil
		}
		seen[page.NextCursor] = true
		params["cursor"] = page.NextCursor
	}
}
func (c codexCatalog) origin(id string) CodexOrigin {
	if c == nil {
		return CodexOrigin{}
	}
	if o, ok := c[id]; ok {
		return o
	}
	return CodexOrigin{Key: "project:" + id, Name: "未列出的项目"}
}
