package performance

import (
	"archive/zip"
	"bufio"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strings"
)

const (
	maxFile  = 5 << 20
	maxTotal = 50 << 20
)

var logName = regexp.MustCompile(`^performance-([0-9]{8})(-[0-9]{4})?\.jsonl$`)
var versionName = regexp.MustCompile(`^[0-9]{1,5}(\.[0-9]{1,5}){3}$`)
var runName = regexp.MustCompile(`^[A-Z2-7]{26}$`)

type logs string

func (dir logs) path(name string) string { return filepath.Join(string(dir), name) }

// ReadDir orders completed segments before the day's active file.
func (dir logs) files() ([]os.FileInfo, error) {
	entries, err := os.ReadDir(string(dir))
	if err != nil {
		return nil, err
	}
	var files []os.FileInfo
	for _, entry := range entries {
		if !logName.MatchString(entry.Name()) || !entry.Type().IsRegular() {
			continue
		}
		info, err := entry.Info()
		if err != nil {
			return nil, err
		}
		files = append(files, info)
	}
	return files, nil
}

func (dir logs) clear() error {
	files, err := dir.files()
	if err != nil {
		return err
	}
	for _, f := range files {
		if err := os.Remove(dir.path(f.Name())); err != nil {
			return err
		}
	}
	return nil
}

func (dir logs) append(row Sample) error {
	b, err := json.Marshal(row)
	if err != nil {
		return err
	}
	b = append(b, '\n')
	if len(b) > maxFile {
		return errors.New("sample too large")
	}
	files, err := dir.files()
	if err != nil {
		return err
	}
	day := row.UTC.Format("20060102")
	first := row.UTC.AddDate(0, 0, -6).Format("20060102")
	base := "performance-" + day
	active := base + ".jsonl"
	total := int64(len(b))
	var size int64
	segment := 0
	for _, f := range files {
		total += f.Size()
		if f.Name() == active {
			size = f.Size()
		} else if strings.HasPrefix(f.Name(), base+"-") {
			fmt.Sscanf(f.Name(), base+"-%04d.jsonl", &segment)
		}
	}
	for _, f := range files {
		date := logName.FindStringSubmatch(f.Name())[1]
		if total <= maxTotal && date >= first && date <= day {
			continue
		}
		if err := os.Remove(dir.path(f.Name())); err != nil {
			return err
		}
		total -= f.Size()
		if f.Name() == active {
			size = 0
		}
	}
	if size+int64(len(b)) > maxFile {
		if err := os.Rename(dir.path(active), dir.path(fmt.Sprintf("%s-%04d.jsonl", base, segment+1))); err != nil {
			return err
		}
	}
	path := dir.path(active)
	if info, e := os.Lstat(path); e == nil && !info.Mode().IsRegular() {
		return errors.New("invalid log")
	}
	f, err := os.OpenFile(path, os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0600)
	if err != nil {
		return err
	}
	_, err = f.Write(b)
	return errors.Join(err, f.Close())
}

// Re-encode typed records and validate every textual field. Never archive raw
// files, arbitrary sibling logs, process identifiers or user supplied strings.
func (row Sample) valid() bool {
	if !versionName.MatchString(row.Version) || !runName.MatchString(row.Run) || row.UTC.IsZero() ||
		!slices.Contains([]string{"start", "tick", "exit", "enabled", "detail", "normal"}, row.Event) ||
		!slices.Contains([]string{"foreground", "background", "minimized", "unknown"}, row.Window) {
		return false
	}
	for _, g := range row.Groups {
		if !slices.Contains(roles, g.Role) {
			return false
		}
	}
	for _, p := range row.Processes {
		if !slices.Contains(roles, p.Role) {
			return false
		}
	}
	return true
}

func readSamples(path string, visit func(Sample) error) error {
	f, err := os.Open(path)
	if err != nil {
		return err
	}
	defer f.Close()
	scan := bufio.NewScanner(f)
	scan.Buffer(make([]byte, 65536), maxFile)
	for scan.Scan() {
		var row Sample
		if json.Unmarshal(scan.Bytes(), &row) != nil || !row.valid() {
			continue
		}
		if err := visit(row); err != nil {
			return err
		}
	}
	return scan.Err()
}

func (dir logs) archive(dst io.Writer) error {
	files, err := dir.files()
	if err != nil {
		return err
	}
	z := zip.NewWriter(dst)
	data, err := z.Create("performance.jsonl")
	if err != nil {
		return err
	}
	enc := json.NewEncoder(data)
	var report trends
	var paths []string
	for _, f := range files {
		path := dir.path(f.Name())
		paths = append(paths, path)
		if err := readSamples(path, func(row Sample) error {
			report.add(row)
			return enc.Encode(row)
		}); err != nil {
			return err
		}
	}
	if report.run == "" {
		return errors.New("暂无有效样本")
	}
	summary, err := z.Create("trends.csv")
	if err != nil {
		return err
	}
	if err := report.write(summary); err != nil {
		return err
	}
	timeline, err := z.Create("webview.csv")
	if err != nil {
		return err
	}
	if err = writeTimeline(timeline, paths); err != nil {
		return err
	}
	if err = dir.exportPredictions(z); err != nil {
		return err
	}
	return z.Close()
}

func (dir logs) export(path string) error {
	if !strings.EqualFold(filepath.Ext(path), ".zip") {
		return errors.New("请选择 ZIP 文件")
	}
	f, err := os.CreateTemp(filepath.Dir(path), ".argus-*.tmp")
	if err != nil {
		return errors.New("无法创建导出文件")
	}
	defer os.Remove(f.Name())
	err = errors.Join(dir.archive(f), f.Close())
	if err != nil || os.Rename(f.Name(), path) != nil {
		return errors.New("无法导出，请确认已有样本且目标目录可写")
	}
	return nil
}
