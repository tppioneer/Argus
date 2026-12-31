package acpdiag

import (
	"context"
	"errors"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/wailsapp/wails/v3/pkg/application"
	"golang.org/x/sys/windows"
)

// Window retains only the current run and the sanitized export, never the raw transcript.
type Window struct {
	mu     sync.Mutex
	cancel context.CancelFunc
	done   chan struct{}
	stage  string
	report []byte
	local  Local
}
type State struct {
	Busy           bool
	Stage, Preview string
	Local          Local
}

func (w *Window) Browse() (string, error) {
	p, e := application.Get().Dialog.OpenFile().SetTitle("选择可信的本机 Agent").AddFilter("Windows 应用程序", "*.exe").PromptForSingleSelection()
	if e != nil {
		return "", errors.New("未选择程序")
	}
	return p, nil
}
func (w *Window) Begin(path, line string, active bool, target string) error {
	exe := strings.Trim(strings.TrimSpace(path), "\"")
	if !filepath.IsAbs(exe) || strings.HasPrefix(exe, `\\`) || !strings.EqualFold(filepath.Ext(exe), ".exe") {
		return errors.New("请选择本机 EXE 文件")
	}
	args, err := windows.DecomposeCommandLine("program " + line)
	if err != nil || len(args) == 0 {
		return errors.New("请核对启动参数")
	}
	w.mu.Lock()
	defer w.mu.Unlock()
	if w.cancel != nil {
		return errors.New("正在运行")
	}
	ctx, cancel := context.WithCancel(context.Background())
	w.cancel, w.stage, w.report = cancel, "program", nil
	w.local = Local{}
	done := make(chan struct{})
	w.done = done
	go func() {
		defer close(done)
		var local Local
		defer cancel()
		r := Run(ctx, Options{local: &local, Exe: exe, Args: args[1:], Active: active, SwitchTo: strings.TrimSpace(target)}, func(key string) {
			w.mu.Lock()
			w.stage = key
			w.mu.Unlock()
		})
		w.mu.Lock()
		w.local = local
		w.report, w.stage, w.cancel = r.JSON(), "", nil
		w.mu.Unlock()
	}()
	return nil
}
func (w *Window) Status() State {
	w.mu.Lock()
	defer w.mu.Unlock()
	return State{w.cancel != nil, w.stage, string(w.report), w.local}
}
func (w *Window) Stop() {
	w.mu.Lock()
	defer w.mu.Unlock()
	if w.cancel != nil {
		w.cancel()
	}
}
func (w *Window) Export() (bool, error) {
	w.mu.Lock()
	b := w.report
	w.mu.Unlock()
	if len(b) == 0 {
		return false, errors.New("请先完成诊断")
	}
	p, err := application.Get().Dialog.SaveFile().SetFilename("ACP-report-"+time.Now().Format("20060102-150405")+".json").AddFilter("JSON", "*.json").PromptForSingleSelection()
	if err != nil {
		return false, errors.New("无法选择位置")
	}
	if p == "" {
		return false, nil
	}
	if !strings.EqualFold(filepath.Ext(p), ".json") {
		p += ".json"
	}
	return saveReport(p, b)
}

// Shutdown also waits for the child and temporary directory to be released.
func Shutdown(w *Window) {
	w.mu.Lock()
	done := w.done
	if w.cancel != nil {
		w.cancel()
	}
	w.mu.Unlock()
	if done != nil {
		<-done
	}
}
