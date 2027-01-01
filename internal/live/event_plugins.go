package live

import (
	"archive/zip"
	"bytes"
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strings"
	"time"
)

const pluginSchema = `
CREATE TABLE event_sources(id TEXT PRIMARY KEY,revision INTEGER NOT NULL,manifest TEXT NOT NULL,enabled INTEGER NOT NULL,removed INTEGER NOT NULL);
`

type EventManifest struct {
	ID, Name, Version, Runtime, Entry, Account string
	Protocol                                   int
	Events, Permissions                        []string
	Config                                     map[string]string
}
type EventSource struct {
	Mapping *SourceMapping `json:",omitempty"`
	EventManifest
	Instance, Hash, Binary, Health string
	Revision                       int
	Enabled                        bool
}
type sourceProcess struct {
	endpoint, token string
	cancel          context.CancelFunc
	health          string
}

var pluginID = regexp.MustCompile(`^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,70}$`)

func readPlugin(path string) (EventSource, []byte, error) {
	var src EventSource
	if !filepath.IsAbs(path) || strings.HasPrefix(path, `\\`) {
		return src, nil, stale
	}
	f, e := os.Open(path)
	if e != nil {
		return src, nil, errors.New("请填写本机插件包的完整路径")
	}
	defer f.Close()
	info, e := f.Stat()
	if e != nil || !info.Mode().IsRegular() || info.Size() > 64<<20 {
		return src, nil, stale
	}
	data, e := io.ReadAll(io.LimitReader(f, 64<<20))
	if e != nil {
		return src, nil, stale
	}
	z, e := zip.NewReader(bytes.NewReader(data), int64(len(data)))
	if e != nil || len(z.File) > 2 {
		return src, nil, errors.New("需要包含 manifest.json 的 ZIP 插件包")
	}
	var program []byte
	for _, file := range z.File {
		if !file.Mode().IsRegular() {
			return src, nil, stale
		}
		limit := int64(65536)
		if file.Name == "producer.exe" {
			limit = 64 << 20
		} else if file.Name != "manifest.json" {
			return src, nil, stale
		}
		r, err := file.Open()
		if err != nil {
			return src, nil, err
		}
		raw, err := io.ReadAll(io.LimitReader(r, limit+1))
		r.Close()
		if err != nil || int64(len(raw)) > limit {
			return src, nil, stale
		}
		if file.Name == "manifest.json" {
			if json.Unmarshal(raw, &src.EventManifest) != nil {
				return src, nil, stale
			}
		} else {
			program = raw
		}
	}
	if src.Protocol != 1 || !pluginID.MatchString(src.ID) || src.Name == "" || src.Account == "" || src.Version == "" || len(src.Events) == 0 || len(src.Permissions) == 0 {
		return src, nil, errors.New("清单信息不完整或协议不兼容")
	}
	switch src.Runtime {
	case "stdio":
		if src.Entry != "producer.exe" || len(program) == 0 {
			return src, nil, stale
		}
		src.Binary = digest(program)
	case "bridge":
		if src.Entry != "" || len(program) > 0 {
			return src, nil, stale
		}
	default:
		return src, nil, stale
	}
	src.Hash = digest(data)
	src.Instance = digest(encode([]string{src.ID, src.Account}))
	return src, program, nil
}
func (s *Service) PreviewEventSource(path string) (EventSource, error) {
	src, _, e := readPlugin(path)
	if e != nil {
		return src, e
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if old, e := loadEventSource(s.db, src.Instance); e == nil {
		src.Revision = old.Revision
	}
	return src, nil
}
func loadEventSource(db dbReader, id string) (EventSource, error) {
	var v EventSource
	var raw []byte
	err := db.QueryRow("SELECT manifest FROM event_sources WHERE id=?", id).Scan(&raw)
	if err == nil {
		err = json.Unmarshal(raw, &v)
	}
	return v, err
}
func (s *Service) pluginPath(v EventSource) string {
	return filepath.Join(filepath.Dir(s.directory), "plugins", v.Instance, v.Hash, "producer.exe")
}
func (s *Service) InstallEventSource(path, hash string, revision int) error {
	v, program, e := readPlugin(path)
	if e != nil || hash != v.Hash {
		return stale
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed {
		return unavailable
	}
	old, e := loadEventSource(s.db, v.Instance)
	if e != nil && e != sql.ErrNoRows {
		return e
	}
	if old.Revision != revision || old.Enabled {
		return errors.New("请先停用原版本并重新预览")
	}
	v.Revision = revision + 1
	if len(program) > 0 {
		dir := filepath.Dir(s.pluginPath(v))
		if os.MkdirAll(dir, 0700) != nil {
			return unavailable
		}
		tmp, err := os.CreateTemp(dir, "install-")
		if err != nil {
			return unavailable
		}
		defer os.Remove(tmp.Name())
		_, err = tmp.Write(program)
		if closeErr := tmp.Close(); err != nil || closeErr != nil || os.Rename(tmp.Name(), s.pluginPath(v)) != nil {
			return unavailable
		}
	}
	_, e = s.db.Exec("INSERT INTO event_sources VALUES(?,?,?,0,0) ON CONFLICT(id) DO UPDATE SET revision=excluded.revision,manifest=excluded.manifest,removed=0", v.Instance, v.Revision, string(encode(v)))
	return e
}
func (s *Service) EventSources() ([]EventSource, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed {
		return nil, unavailable
	}
	rows, e := s.db.Query("SELECT manifest FROM event_sources WHERE removed=0 ORDER BY rowid")
	if e != nil {
		return nil, e
	}
	defer rows.Close()
	list := []EventSource{}
	for rows.Next() {
		var v EventSource
		var raw []byte
		if rows.Scan(&raw) != nil || json.Unmarshal(raw, &v) != nil {
			return nil, unavailable
		}
		v.Health = "已停用"
		if v.Enabled {
			v.Health = "未连接 · 请重新启用"
			if p := s.producers[v.Instance]; p != nil {
				v.Health = p.health
			}
		}
		v.Mapping = nil
		list = append(list, v)
	}
	return list, rows.Err()
}
func (s *Service) SetEventSource(id string, revision int, action string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	v, e := loadEventSource(s.db, id)
	if s.closed || e != nil || v.Revision != revision {
		return stale
	}
	switch action {
	case "enable", "disable", "remove":
	default:
		return stale
	}
	if action == "enable" && v.Enabled {
		return stale
	}
	v.Enabled = action == "enable"
	v.Revision++
	r, e := s.db.Exec("UPDATE event_sources SET manifest=?,revision=?,enabled=?,removed=? WHERE id=? AND removed=0 AND revision=?", string(encode(v)), v.Revision, v.Enabled, action == "remove", id, revision)
	if e != nil {
		return e
	}
	if n, _ := r.RowsAffected(); n != 1 {
		return stale
	}
	if p := s.producers[id]; p != nil {
		p.cancel()
		delete(s.producers, id)
	}
	if v.Enabled {
		s.startSource(v)
	}
	if action == "remove" {
		if err := os.RemoveAll(filepath.Dir(filepath.Dir(s.pluginPath(v)))); err != nil {
			return errors.New("已停止接收，插件文件仍在使用，请退出后清理")
		}
	}
	return nil
}

func (s *Service) resumeSources() {
	rows, e := s.db.Query("SELECT manifest FROM event_sources WHERE enabled=1 AND removed=0")
	if e != nil {
		return
	}
	defer rows.Close()
	for rows.Next() {
		var v EventSource
		var data []byte
		if rows.Scan(&data) == nil && json.Unmarshal(data, &v) == nil {
			s.startSource(v)
		}
	}
}
func (s *Service) startSource(v EventSource) {
	if s.producers == nil {
		s.producers = map[string]*sourceProcess{}
	}
	ctx, cancel := context.WithCancel(context.Background())
	p := &sourceProcess{cancel: cancel, health: "正在连接"}
	s.producers[v.Instance] = p
	s.wg.Add(1)
	go func() {
		defer s.wg.Done()
		defer cancel()
		s.runSource(ctx, v, p)
		s.mu.Lock()
		defer s.mu.Unlock()
		if s.producers[v.Instance] == p {
			p.health = "连接中断 · 检查配置后重启"
		}
	}()
}
func (s *Service) runSource(ctx context.Context, v EventSource, p *sourceProcess) {
	if v.Runtime == "mcp" {
		s.pollMCP(ctx, v, p)
		return
	}
	if v.Runtime == "bridge" {
		s.serveBridge(ctx, v, p)
		return
	}
	if v.Runtime != "stdio" {
		return
	}
	path := s.pluginPath(v)
	data, e := os.ReadFile(path)
	if e != nil || digest(data) != v.Binary {
		return
	}
	cmd := exec.CommandContext(ctx, path)
	prepare(cmd)
	cmd.Dir = filepath.Dir(path)
	cmd.Env = []string{"SystemRoot=" + os.Getenv("SystemRoot"), "TEMP=" + os.TempDir(), "TMP=" + os.TempDir()}
	cmd.WaitDelay = 2 * time.Second
	in, e := cmd.StdinPipe()
	if e != nil {
		return
	}
	out, e := cmd.StdoutPipe()
	if e != nil || cmd.Start() != nil {
		return
	}
	defer func() { in.Close(); cmd.Process.Kill(); cmd.Wait() }()
	release, e := supervise(cmd)
	if e != nil {
		return
	}
	defer release()
	s.pluginRPC(ctx, v, p, in, out)
}
