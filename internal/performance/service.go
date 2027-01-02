package performance

import (
	"errors"
	"os"
	"path/filepath"
	"sync"
	"time"
)

type Status struct {
	Enabled     bool
	DetailUntil int64
	Warning     string
}

type response struct {
	status Status
	err    error
}
type request struct {
	prediction   *Prediction
	feedback     *predictionFeedback
	at           time.Time
	action, path string
	reply        chan response
}

// Service exposes only fixed operations. The webview cannot name an input file,
// a process to inspect or an export target.
type Service struct {
	page       pageProbe
	system     func() *SystemMemory
	graphics   func([]process) *GraphicsMemory
	requests   chan request
	stop, done chan struct{}
	stopOnce   sync.Once
	choose     func() (string, error)
	reveal     func(string) error
	load       func() *Activity
	read       func(map[identity]process) []process
	window     func() string
	sampler    *sampler
	dir        logs
	status     Status
	until      time.Time
}

func New(load func() *Activity, choose func() (string, error)) *Service {
	return &Service{requests: make(chan request, 8), stop: make(chan struct{}), done: make(chan struct{}), load: load, choose: choose}
}

func (s *Service) send(action, path string) (Status, error) {
	r := request{action: action, path: path, reply: make(chan response, 1)}
	unavailable := errors.New("性能诊断暂不可用，请稍后重试")
	select {
	case s.requests <- r:
	default:
		return Status{}, unavailable
	}
	select {
	case v := <-r.reply:
		return v.status, v.err
	case <-s.done:
		return Status{}, unavailable
	}
}

func (s *Service) Control(action string) (Status, error) {
	if action == "export" {
		path, err := s.choose()
		if err != nil {
			return Status{}, errors.New("无法选择保存位置")
		}
		if path == "" {
			return s.send("status", "")
		}
		return s.send(action, path)
	}
	return s.send(action, "")
}

func Stop(s *Service) {
	s.stopOnce.Do(func() {
		close(s.stop)
		select {
		case <-s.done:
		case <-time.After(250 * time.Millisecond):
		}
	})
}

func (s *Service) record(event string) {
	now := time.Now()
	list := s.read(s.sampler.previous)
	row := s.sampler.sample(now, event, s.window(), s.load(), list, !s.until.IsZero())
	if s.system != nil {
		row.System = s.system()
	}
	if event != "exit" && event != "start" {
		detailed := !s.until.IsZero()
		row.Page = s.page.sample(detailed, s.stop)
		if detailed && s.graphics != nil {
			row.WebViewGPU = s.graphics(list)
		}
	}
	s.status.Warning = ""
	if list == nil {
		s.status.Warning = "本次无法读取进程计数器"
	}
	if err := errors.Join(s.dir.append(row), s.dir.prunePredictions(now)); err != nil {
		s.status.Warning = "无法写入诊断日志，请检查本机日志目录"
	}
}

// One background worker serialises samples, disk operations and controls.
// A blocked disk cannot build a backlog of ticks or block the application.
func (s *Service) run(dir logs) {
	defer close(s.done)
	s.dir = dir
	if err := os.MkdirAll(string(dir), 0700); err != nil {
		return
	}
	marker := dir.path("performance.disabled")
	_, err := os.Lstat(marker)
	s.status.Enabled = os.IsNotExist(err)
	timer := time.NewTimer(time.Minute)
	defer timer.Stop()
	schedule := func(event string) {
		timer.Stop()
		if !s.status.Enabled {
			return
		}
		s.record(event)
		interval := time.Minute
		if !s.until.IsZero() {
			interval = min(5*time.Second, time.Until(s.until))
		}
		timer.Reset(interval)
	}
	var predictions predictionWindow
	schedule("start")
	for {
		select {
		case <-s.stop:
			if s.status.Enabled {
				s.record("exit")
			}
			return
		case <-timer.C:
			if !s.until.IsZero() && !time.Now().Before(s.until) {
				s.until = time.Time{}
				s.status.DetailUntil = 0
				schedule("normal")
			} else {
				schedule("tick")
			}
		case r := <-s.requests:
			if r.prediction != nil || r.feedback != nil {
				if s.status.Enabled && predictions.record(dir, r) != nil {
					s.status.Warning = "无法写入输入框预测统计，请检查本机日志目录"
				}
				continue
			}
			var err error
			switch r.action {
			case "status":
			case "enable":
				if !s.status.Enabled {
					if e := os.Remove(marker); e != nil && !os.IsNotExist(e) {
						err = errors.New("无法保存记录设置")
						break
					}
					s.status.Enabled = true
					schedule("enabled")
				}
			case "disable":
				if s.status.Enabled {
					f, e := os.OpenFile(marker, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0600)
					if e != nil {
						err = errors.New("无法保存记录设置")
						break
					}
					f.Close()
					timer.Stop()
					s.sampler.previous = nil
					s.sampler.last = time.Time{}
					s.until = time.Time{}
					predictions = predictionWindow{}
					s.status = Status{}
					if s.page.request != nil {
						s.page.request(0, false)
					}
				}
			case "detail", "normal":
				if !s.status.Enabled {
					err = errors.New("请先开启性能记录")
					break
				}
				s.until = time.Time{}
				s.status.DetailUntil = 0
				if r.action == "detail" {
					s.until = time.Now().Add(30 * time.Minute)
					s.status.DetailUntil = s.until.UnixMilli()
				}
				schedule(r.action)
			case "open":
				if s.reveal(string(dir)) != nil {
					err = errors.New("无法打开日志目录")
				}
			case "export":
				err = dir.export(r.path)
			case "clear":
				predictions = predictionWindow{}
				if errors.Join(dir.clear(), dir.prunePredictions(time.Time{})) != nil {
					err = errors.New("无法清空诊断日志，请检查文件是否被占用")
				}
			default:
				err = errors.New("未支持的诊断操作")
			}
			r.reply <- response{s.status, err}
		}
	}
}

func start(s *Service) {
	home, err := os.UserHomeDir()
	if err != nil {
		close(s.done)
		return
	}
	s.run(logs(filepath.Join(home, ".argus", "log")))
}
