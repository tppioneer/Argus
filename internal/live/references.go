package live

import (
	"bytes"
	"errors"
	"io"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"unicode/utf8"
)

var referenceFile = regexp.MustCompile(`(?i)\.(md|go|tsx?|jsx?|mjs|cjs|py|java|kt|rs|c|h|cpp|hpp|cs|ps1|json|sql|sh|css|html|yaml|yml)$`)
var rawAddress = regexp.MustCompile(`^(?:localhost|[0-9.]+):[0-9]+(?:/.*)?$`)

type Reference struct {
	Path, Text string
	External   bool
	Line       int `json:",omitempty"`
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
	if !found {
		return Reference{}, errors.New("无法在当前会话中核对原始链接，请检查引用来源")
	}
	if e != nil {
		return Reference{}, errors.New("无法读取链接打开设置，请稍后重试")
	}
	return openReference(ref, p, root, valid && err == nil)
}

// The caller has verified the original reference and selected the owning root.
// Never hold the service mutex while reading contents or launching an app.
func openReference(ref string, p AgentPreferences, root string, valid bool) (Reference, error) {
	if rawAddress.MatchString(ref) {
		ref = "http://" + ref
	}
	if u, e := url.Parse(ref); e == nil && u.Hostname() != "" && u.User == nil && (u.Scheme == "http" || u.Scheme == "https") {
		return Reference{External: true}, launchReference(u.String(), p.Web == "chrome", true)
	}
	if !valid {
		return Reference{}, errors.New("会话工作区或分支已变化，请核对原目录后再预览")
	}
	name, line, e := referenceLocation(ref)
	if e != nil {
		return Reference{}, e
	}
	path := filepath.FromSlash(name)
	if filepath.IsAbs(path) {
		path, e = filepath.Rel(root, path)
		if e != nil {
			return Reference{}, outsidePreview
		}
	}
	if !filepath.IsLocal(path) || strings.Contains(path, ":") {
		return Reference{}, outsidePreview
	}
	if !referenceFile.MatchString(path) {
		return Reference{}, errors.New("暂不支持预览该文件类型")
	}
	r, e := os.OpenRoot(root)
	if e != nil {
		return Reference{}, errors.New("无法打开会话工作区，请检查目录及访问权限")
	}
	defer r.Close()
	sub := ""
	for _, part := range strings.Split(filepath.ToSlash(filepath.Clean(path)), "/") {
		if strings.HasPrefix(part, ".") {
			return Reference{}, errors.New("无法预览隐藏文件或隐藏目录中的文件")
		}
		sub = filepath.Join(sub, part)
		st, err := r.Lstat(sub)
		if err != nil {
			return Reference{}, previewReadError(err)
		}
		if st.Mode()&os.ModeSymlink != 0 {
			return Reference{}, errors.New("无法预览符号链接或经符号链接访问的文件")
		}
		if !st.IsDir() && !st.Mode().IsRegular() {
			return Reference{}, previewType
		}
	}
	f, e := r.Open(sub)
	if e != nil {
		return Reference{}, previewReadError(e)
	}
	defer f.Close()
	st, e := f.Stat()
	if e != nil {
		return Reference{}, previewReadError(e)
	}
	if !st.Mode().IsRegular() {
		return Reference{}, previewType
	}
	if strings.EqualFold(filepath.Ext(sub), ".md") {
		return Reference{External: true}, launchReference(filepath.Join(root, sub), p.Markdown == "vscode", false)
	}
	const limit = 512 * 1024
	data, e := io.ReadAll(io.LimitReader(f, limit+1))
	if e != nil {
		return Reference{}, previewReadError(e)
	}
	if len(data) > limit {
		return Reference{}, errors.New("文件超过只读预览上限 512 KiB")
	}
	if !utf8.Valid(data) {
		return Reference{}, errors.New("文件编码不是有效的 UTF-8，无法预览")
	}
	if line > bytes.Count(data, []byte{'\n'})+1 {
		return Reference{}, errors.New("链接行号超出当前文件范围，请核对文件版本")
	}
	return Reference{Path: sub, Text: string(data), Line: line}, nil
}

var (
	outsidePreview = errors.New("只能预览当前会话工作区内的文件，请核对链接路径")
	previewType    = errors.New("预览目标必须是普通文件")
	previewAnchor  = regexp.MustCompile(`(?i)^(?:#L([1-9][0-9]*)(?:-L?[1-9][0-9]*)?|:([1-9][0-9]*)(?::[1-9][0-9]*)?)$`)
)

func referenceLocation(ref string) (string, int, error) {
	// A drive colon is part of the path. Only split a suffix after a file extension.
	base := filepath.Base(ref)
	pos := strings.IndexAny(base, "#:")
	if pos < 0 || !referenceFile.MatchString(base[:pos]) {
		return ref, 0, nil
	}
	suffix := base[pos:]
	if match := previewAnchor.FindStringSubmatch(suffix); match != nil {
		if line, e := strconv.Atoi(match[1] + match[2]); e == nil {
			return strings.TrimSuffix(ref, suffix), line, nil
		}
	}
	return "", 0, errors.New("无法识别代码行号，请使用 #L12 或 :12 格式")
}

func previewReadError(err error) error {
	if errors.Is(err, os.ErrNotExist) {
		return errors.New("未找到引用的文件，请核对路径或确认文件是否已移动")
	}
	return errors.New("无法读取引用的文件，请检查路径和访问权限")
}
