package live

import (
	"errors"
	"io"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"unicode/utf8"
)

var referenceFile = regexp.MustCompile(`(?i)\.(md|go|tsx?|jsx?|mjs|cjs|py|java|kt|rs|c|h|cpp|hpp|cs|ps1|json|sql|sh|css|html|yaml|yml)$`)
var rawAddress = regexp.MustCompile(`^(?:localhost|[0-9.]+):[0-9]+(?:/.*)?$`)

type Reference struct {
	Path, Text string
	External   bool
}

func (s *Service) OpenReference(id, ref string) (Reference, error) {
	s.mu.Lock()
	a := s.sessions[id]
	if a == nil || s.closed || s.broken || ref == "" || len(ref) > 4096 {
		s.mu.Unlock()
		return Reference{}, stale
	}
	p, e := s.preferences()
	found := false
	for _, item := range a.Items {
		if strings.Contains(item.Text, ref) {
			found = true
			break
		}
	}
	for _, x := range a.Changes {
		if x.Path == ref {
			found = true
		}
	}
	root := a.writeDir()
	_, err := s.bind(a.ProjectID, a.Directory)
	valid := a.validTree()
	s.mu.Unlock()
	if !found || e != nil {
		return Reference{}, stale
	}
	if rawAddress.MatchString(ref) {
		ref = "http://" + ref
	}
	if u, e := url.Parse(ref); e == nil && u.Hostname() != "" && u.User == nil && (u.Scheme == "http" || u.Scheme == "https") {
		return Reference{External: true}, launchReference(u.String(), p.Web == "chrome", true)
	}
	if !valid || err != nil {
		return Reference{}, baselineChanged
	}
	path := filepath.FromSlash(ref)
	if filepath.IsAbs(path) {
		var e error
		path, e = filepath.Rel(root, path)
		if e != nil {
			return Reference{}, unsupportedFile
		}
	}
	if !filepath.IsLocal(path) || strings.Contains(path, ":") || !referenceFile.MatchString(path) {
		return Reference{}, unsupportedFile
	}
	r, e := os.OpenRoot(root)
	if e != nil {
		return Reference{}, unsupportedFile
	}
	defer r.Close()
	sub := ""
	for _, part := range strings.Split(filepath.ToSlash(filepath.Clean(path)), "/") {
		if strings.HasPrefix(part, ".") {
			return Reference{}, unsupportedFile
		}
		sub = filepath.Join(sub, part)
		st, err := r.Lstat(sub)
		if err != nil || st.Mode()&os.ModeSymlink != 0 {
			return Reference{}, unsupportedFile
		}
	}
	f, e := r.Open(sub)
	if e != nil {
		return Reference{}, unsupportedFile
	}
	defer f.Close()
	st, e := f.Stat()
	if e != nil || !st.Mode().IsRegular() {
		return Reference{}, unsupportedFile
	}
	if strings.EqualFold(filepath.Ext(sub), ".md") {
		return Reference{External: true}, launchReference(filepath.Join(root, sub), p.Markdown == "vscode", false)
	}
	data, e := io.ReadAll(io.LimitReader(f, 512*1024+1))
	if e != nil || len(data) > 512*1024 || !utf8.Valid(data) {
		return Reference{}, errors.New("预览仅支持 512 KiB 以内的 UTF-8 文件")
	}
	return Reference{Path: sub, Text: string(data)}, nil
}
