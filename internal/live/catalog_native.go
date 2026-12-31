package live

import (
	"argus.local/desktop/internal/agent"
	"context"
	"errors"
	"os"
	"strings"
)

// Only native catalog adapters use a nil scope. An empty user selection in
// DiscoverNative is still rejected. List requests must not create a session.
func (s *Service) readCatalog(ctx context.Context, id string, refresh bool) ([]nativeRow, error) {
	var found []agent.Installation
	if id == "codex" {
		found = s.catalog.Scan(id, "", false)
	} else {
		for _, i := range s.catalog.Discover() {
			if i.Agent == id {
				found = append(found, i)
			}
		}
	}
	issue := errors.New("未检测到可用的本机安装")
	for _, i := range found {
		if ctx.Err() != nil {
			return nil, errors.New("查找超时，请重试")
		}
		if id == "codex" {
			if !i.Usable() {
				continue
			}
			return codexCatalogRows(ctx, i, refresh)
		}
		if id == "opencode-acp" && !strings.Contains(cliOutput(ctx, i.Path, "acp", "--help"), "--pure") {
			continue
		}
		rows, e := channelFor(id).history(ctx, i, nil, "")
		if e != nil {
			if id == "agy" {
				issue = errors.New("请检查原生会话库授权及 agy login --status")
			} else {
				issue = errors.New("未能读取原生会话列表，请核对安装和登录")
			}
			continue
		}
		if id == "opencode-acp" && refresh {
			rows = s.openArchiveEvidence(ctx, i.Path, rows)
		}
		for j := range rows {
			rows[j].info = i
		}
		return rows, nil
	}
	return nil, issue
}
func codexCatalogRows(ctx context.Context, i agent.Installation, refresh bool) ([]nativeRow, error) {
	dir, e := os.MkdirTemp("", "argus-catalog-")
	if e != nil {
		return nil, e
	}
	defer os.RemoveAll(dir)
	var rows []nativeRow
	e = withCodexHistory(ctx, i, Project{Directory: dir}, func(call codexRPC, ns, profile string) error {
		catalog := listOrigins(call, i.Features.NativeProjects, nil)
		if i.Features.NativeProjects && catalog == nil {
			return errors.New("读取 Codex 项目失败，请重试")
		}
		for _, origin := range catalog {
			for _, root := range origin.Roots {
				rows = append(rows, nativeRow{info: i, origin: origin, namespace: ns, profile: profile, project: Project{Directory: root}})
			}
		}
		collect := func(r nativeRow, _ string) bool { rows = append(rows, r); return ctx.Err() == nil }
		if err := walkCodex(call, i, nil, ns, profile, catalog, collect); err != nil {
			return err
		}
		if refresh && ctx.Err() == nil {
			// Optional on earlier App Servers. Never discard the regular listing.
			_ = walkCodexState(call, i, nil, ns, profile, catalog, true, collect)
		}
		return ctx.Err()
	})
	return rows, e
}
