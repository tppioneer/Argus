package live

import (
	"archive/zip"
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"regexp"
	"strings"
)

var repoName = regexp.MustCompile(`^[A-Za-z0-9_-]+/[A-Za-z0-9_-][A-Za-z0-9._-]*$`)
var skillSHA = regexp.MustCompile(`^[a-f0-9]{40}$`)

const skillLimit = 16 << 20

type skillFiles map[string][]byte

func (files skillFiles) stamp() string {
	sums := map[string]string{}
	for k, b := range files {
		sums[k] = digest(b)
	}
	return digest(encode(sums))
}
func readSkill(r ToolRequest) (skillFiles, string, error) {
	var src fs.FS
	folder, summary := ".", r.Source
	switch r.Mode {
	case "folder":
		if !localPath(r.Source) {
			return nil, "", unavailable
		}
		src = os.DirFS(r.Source)
	case "zip", "github":
		var b []byte
		var e error
		if r.Mode == "zip" {
			if !localPath(r.Source) {
				return nil, "", unavailable
			}
			b, e = readNativeFile(r.Source)
		} else {
			repo, sub, _ := strings.Cut(r.Source, "#")
			if !repoName.MatchString(repo) || sub != "" && !fs.ValidPath(sub) {
				return nil, "", unavailable
			}
			meta, err := publicData("https://api.github.com/repos/"+repo+"/commits/HEAD", 2<<20)
			if err != nil {
				return nil, "", err
			}
			var ref struct{ SHA string }
			if json.Unmarshal(meta, &ref) != nil || !skillSHA.MatchString(ref.SHA) {
				return nil, "", unavailable
			}
			summary += " @ " + ref.SHA
			b, e = publicData("https://codeload.github.com/"+repo+"/zip/"+ref.SHA, skillLimit)
			folder = sub
		}
		if e != nil {
			return nil, "", unavailable
		}
		z, err := zip.NewReader(bytes.NewReader(b), int64(len(b)))
		if err != nil || len(z.File) > 10000 {
			return nil, "", unavailable
		}
		for _, f := range z.File {
			if !fs.ValidPath(strings.TrimSuffix(f.Name, "/")) || strings.ContainsAny(f.Name, ":\\") {
				return nil, "", unavailable
			}
		}
		src = z
		roots, err := fs.ReadDir(z, ".")
		if err != nil {
			return nil, "", unavailable
		}
		if len(roots) == 1 && roots[0].IsDir() {
			src, err = fs.Sub(z, roots[0].Name())
			if err != nil {
				return nil, "", err
			}
		}
		if folder == "" {
			folder = "."
		}
		if folder != "." {
			if _, err := fs.Stat(src, folder+"/SKILL.md"); err != nil && !strings.Contains(folder, "/") {
				folder = "skills/" + folder
			}
			src, err = fs.Sub(src, folder)
			if err != nil {
				return nil, "", err
			}
		}
	default:
		return nil, "", unavailable
	}
	out := skillFiles{}
	var total int64
	seen := map[string]bool{}
	e := fs.WalkDir(src, ".", func(path string, d fs.DirEntry, e error) error {
		if e != nil || d.Type()&os.ModeSymlink != 0 || !filepath.IsLocal(path) || strings.ContainsAny(path, ":\\") || d.Name() == ".git" {
			return unavailable
		}
		if d.IsDir() {
			return nil
		}
		lower := strings.ToLower(path)
		if seen[lower] || !d.Type().IsRegular() || len(out) >= 512 {
			return unavailable
		}
		seen[lower] = true
		f, e := src.Open(path)
		if e != nil {
			return unavailable
		}
		defer f.Close()
		data, e := io.ReadAll(io.LimitReader(f, skillLimit-total+1))
		total += int64(len(data))
		if e != nil || total > skillLimit {
			return unavailable
		}
		out[path] = data
		return nil
	})
	if e != nil || r.Kind != "plugin" && len(bytes.TrimSpace(out["SKILL.md"])) == 0 {
		return nil, "", errors.New("请核对技能根目录、SKILL.md 和资源")
	}
	return out, summary, nil
}
func skillPlan(p ToolPlan) (ToolPlan, error) {
	r, t := p.request, p.target
	if !toolName.MatchString(r.Name) || !filepath.IsLocal(r.Name) || strings.HasSuffix(r.Name, ".") {
		return p, unavailable
	}
	dest := filepath.Join(physical(t.Skills), r.Name)
	if _, e := os.Lstat(dest); !os.IsNotExist(e) || !straightRoot(t.Skills) {
		return p, reviewAgain
	}
	files, summary, e := readSkill(r)
	if e != nil {
		return p, e
	}
	p.Summary = fmt.Sprintf("%s · %d 个文件", summary, len(files))
	p.Destination = dest
	p.Route = "完整复制"
	p.Notice = "包含相对资源和可能执行的脚本。请核对来源，复制不运行脚本。"
	if t.Skills == t.Shared {
		p.Notice += "共享目录可能同时被 Codex、ZCode、OpenCode、DSH、Antigravity 及其他客户端读取。"
	}
	p.Revision = digest(encode([]string{t.ID, dest, p.Summary, files.stamp()}))
	return p, nil
}
func installSkill(p ToolPlan) (string, string) {
	files, summary, e := readSkill(p.request)
	if e != nil || p.Revision != digest(encode([]string{p.target.ID, p.Destination, fmt.Sprintf("%s · %d 个文件", summary, len(files)), files.stamp()})) {
		return "来源已变化 · 请重新预览", ""
	}
	return copySkill(p.Destination, files)
}
func copySkill(dest string, files skillFiles) (string, string) {
	root := filepath.Dir(dest)
	fail := "未完成复制 · 请复查"
	if !straightRoot(root) || os.MkdirAll(root, 0700) != nil {
		return fail, ""
	}
	stage, e := os.MkdirTemp(root, ".argus-")
	if e != nil {
		return fail, ""
	}
	defer os.RemoveAll(stage)
	for name, b := range files {
		path := filepath.Join(stage, name)
		if os.MkdirAll(filepath.Dir(path), 0700) != nil || os.WriteFile(path, b, 0600) != nil {
			return fail, ""
		}
	}
	if _, e := os.Lstat(dest); !os.IsNotExist(e) || os.Rename(stage, dest) != nil {
		return fail, ""
	}
	read, _, e := readSkill(ToolRequest{Mode: "folder", Source: dest})
	if e != nil || read.stamp() != files.stamp() {
		return "已复制 · 请核对资源", ""
	}
	return "已逐文件核对 · 原端加载待确认", read.stamp()
}

// Windows may expand the 8.3 form of TEMP. Reject links/junctions on the
// existing prefix, then bind the resolved destination into the preview.
func straightRoot(path string) bool {
	if !localPath(path) {
		return false
	}
	for dir := path; filepath.Dir(dir) != dir; dir = filepath.Dir(dir) {
		f, e := os.Lstat(dir)
		if os.IsNotExist(e) {
			continue
		}
		if e != nil || !f.IsDir() || f.Mode()&os.ModeSymlink != 0 {
			return false
		}
	}
	return true
}
