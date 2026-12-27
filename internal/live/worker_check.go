package live

import (
	"archive/tar"
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"os"
	"os/exec"
	"runtime"
	"strings"
	"time"
)

// Only the task's project snapshot is streamed to an offline container.
// No Docker socket, host mount, login or host script is passed through.
var checkProfiles = map[string][2]string{
	"go":      {"golang:1.26-alpine", "go test ./..."},
	"node":    {"node:22-alpine", "node --test"},
	"python":  {"python:3-alpine", "python -m unittest discover"},
	"project": {"argus-check:local", "/usr/local/bin/argus-check"},
}

func projectTar(dir string, w io.Writer) (string, error) {
	root, err := os.OpenRoot(dir)
	if err != nil {
		return "", err
	}
	defer root.Close()
	hash := sha256.New()
	tw := tar.NewWriter(io.MultiWriter(w, hash))
	remaining := int64(96 << 20)
	count := 0
	err = fs.WalkDir(root.FS(), ".", func(path string, d fs.DirEntry, e error) error {
		if e != nil {
			return e
		}
		if path == "." {
			return nil
		}
		if !projectSource(path) {
			if d.IsDir() {
				return fs.SkipDir
			}
			return nil
		}
		if d.IsDir() {
			return nil
		}
		if !d.Type().IsRegular() {
			return nil
		}
		st, e := d.Info()
		if e != nil {
			return e
		}
		remaining -= st.Size()
		count++
		if remaining < 0 || count > 20000 {
			return errors.New("项目快照过大，未执行测试")
		}
		f, e := root.Open(path)
		if e != nil {
			return e
		}
		defer f.Close()
		if e = tw.WriteHeader(&tar.Header{Name: path, Size: st.Size(), Mode: int64(0644 | (st.Mode().Perm() & 0111)), Typeflag: tar.TypeReg}); e != nil {
			return e
		}
		_, e = io.CopyN(tw, f, st.Size())
		return e
	})
	if err != nil {
		return "", err
	}
	if err = tw.Close(); err != nil {
		return "", err
	}
	return hex.EncodeToString(hash.Sum(nil)), nil
}

type containerLog struct{ bytes.Buffer }

func (l *containerLog) Write(p []byte) (int, error) {
	n := len(p)
	if l.Len() < 8000 {
		l.Buffer.Write(p[:min(n, 8000-l.Len())])
	}
	return n, nil
}

func isolatedTest(parent context.Context, dir, profile string, fact *WorkerFact) (object, error) {
	spec, ok := checkProfiles[profile]
	if !ok {
		return nil, stale
	}
	fact.Check = profile
	fact.Exit = -1
	docker, err := exec.LookPath("docker")
	if err != nil {
		return object{"status": "unavailable", "reason": "未发现本地 Docker，未执行测试"}, nil
	}
	host := "unix:///var/run/docker.sock"
	if runtime.GOOS == "windows" {
		host = "npipe:////./pipe/docker_engine"
	}
	command := func(ctx context.Context, args ...string) *exec.Cmd {
		c := exec.CommandContext(ctx, docker, append([]string{"--host", host}, args...)...)
		c.Env = isolatedEnv("DOCKER_HOST=", "DOCKER_CONTEXT=", "DOCKER_TLS_VERIFY=", "DOCKER_CERT_PATH=")
		c.WaitDelay = 2 * time.Second
		prepare(c)
		return c
	}
	ctx, cancel := context.WithTimeout(parent, 90*time.Second)
	defer cancel()
	ref, err := command(ctx, "image", "inspect", "--format", "{{.Os}} {{.Id}}", spec[0]).Output()
	if err != nil || !strings.HasPrefix(string(ref), "linux sha256:") {
		return object{"status": "unavailable", "reason": "未找到本机 Linux 镜像 " + spec[0] + "，未执行测试"}, nil
	}
	id := strings.TrimSpace(strings.TrimPrefix(string(ref), "linux "))
	var snapshot bytes.Buffer
	fingerprint, err := projectTar(dir, &snapshot)
	if err != nil {
		return nil, err
	}
	fact.Snapshot = fingerprint
	fact.Image = id
	name := "argus-" + strings.ToLower(uid())
	cmd := command(ctx, "run", "--name", name, "--rm", "--pull=never", "--network=none", "--read-only", "--user=65534:65534", "--cap-drop=ALL", "--security-opt=no-new-privileges", "--pids-limit=128", "--memory=768m", "--cpus=2", "--tmpfs=/tmp:rw,exec,size=512m", "--env=HOME=/tmp", "--env=GOPROXY=off", "--entrypoint=/bin/sh", "-i", id, "-c", "cd /tmp && tar xf - && exec "+spec[1])
	var log containerLog
	cmd.Stdin = &snapshot
	cmd.Stdout = &log
	cmd.Stderr = &log
	err = cmd.Run()
	if ctx.Err() != nil {
		clean, stop := context.WithTimeout(context.Background(), 5*time.Second)
		defer stop()
		_ = command(clean, "rm", "-f", name).Run()
		return object{"status": "interrupted"}, nil
	}
	if cmd.ProcessState == nil {
		return nil, err
	}
	fact.Exit = cmd.ProcessState.ExitCode()
	state := "failed"
	if err == nil {
		state = "passed"
	}
	if fact.Exit >= 125 && fact.Exit <= 127 {
		state = "unavailable"
	}
	return object{"profile": profile, "status": state, "exit": fact.Exit, "output": log.String()}, nil
}

func (a *session) assessWorker(t *Task, body string) (string, string) {
	if a.WorkerAccess == "" {
		return assessAnalysis(body)
	}
	summary := []rune(body)
	text := string(summary[:min(4000, len(summary))])
	var changed bool
	var test *WorkerFact
	count := 0
	for _, f := range a.WorkerFacts {
		if f.ExecutionID != t.ExecutionID {
			continue
		}
		count++
		t.Evidence = append(t.Evidence, f)
		if f.Tool == "repo_edit" || f.Tool == "repo_move" || f.Tool == "repo_remove" {
			changed = true
			test = nil
		}
		if f.Tool == "repo_test" {
			test = &f
		}
	}
	if count == 0 && planningReply.MatchString(body) {
		return reviewState, "分析待核对 · 未取得工程证据，请查看子会话原文。"
	}
	if strings.TrimSpace(text) == "" {
		return reviewState, "分析待核对 · 未取得有效的执行说明"
	}
	if changed {
		if test != nil && test.Exit == 0 && test.Snapshot != "" {
			t.ScopeCount = len(t.Sources)
			return "verified", fmt.Sprintf("隔离验证通过 · %s · 退出码 0\n%s", test.Check, text)
		}
		return reviewState, "已修改 · 尚无最终内容的测试通过记录\n" + text
	}
	if count == 0 {
		return "analyzed", "材料分析 · 本轮无读仓证据\n" + text
	}
	return "analyzed", text
}
