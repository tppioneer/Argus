package live

import (
	"context"
	"errors"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"syscall"
	"time"
)

// Only fixed labels, numeric system codes and curated notices can reach logs
// or Wails. Never retain a driver error, process id or command line here.
type zCheckFailure struct {
	step, kind, source string
	code               int
	notice             zNotice
}

func (e *zCheckFailure) Error() string { return e.notice.Error() }
func (e *zCheckFailure) Unwrap() error { return e.notice }

func zDBFailure(ctx context.Context, step string, cause error) error {
	f := &zCheckFailure{step: step, kind: "read", source: "sqlite", notice: "无法读取 ZCode 占用记录，请检查桌面版会话库的版本及读取权限"}
	var driver interface{ Code() int }
	if errors.As(cause, &driver) {
		f.code = driver.Code()
	}
	switch {
	case errors.Is(ctx.Err(), context.DeadlineExceeded) || errors.Is(cause, context.DeadlineExceeded):
		f.kind, f.notice = "timeout", "读取 ZCode 会话库超时，请稍后重试"
	case errors.Is(ctx.Err(), context.Canceled) || errors.Is(cause, context.Canceled):
		f.kind, f.notice = "canceled", "ZCode 会话核验已取消"
	case f.code&255 == 5 || f.code&255 == 6:
		f.kind, f.notice = "locked", "ZCode 会话库正忙，请等待原端保存完成后重试"
	case step == "presence.pid" && f.code == 0:
		f.kind, f.notice = "format", "ZCode 占用记录中的进程编号无效，请核对桌面版版本并刷新会话"
	case step == "input.query":
		f.notice = "无法读取 ZCode 待处理输入，请在桌面版核对消息队列后重试"
	case step == "database.open" || step == "session.lookup" || step == "history.read":
		f.notice = errZRecord
	}
	return f
}

func zSystemCode(cause error) int {
	var number syscall.Errno
	if errors.As(cause, &number) {
		return int(number)
	}
	return 0
}

func zProcessFailure(step string, cause error) error {
	f := &zCheckFailure{step: step, kind: "process", source: "os", notice: "无法查询 ZCode 进程信息，请稍后重试或核对进程访问权限"}
	f.code = zSystemCode(cause)
	if errors.Is(cause, os.ErrPermission) {
		f.kind, f.notice = "denied", "查询 ZCode 进程信息被拒绝，请确认两个客户端以同一 Windows 用户和权限级别运行"
	}
	return f
}

// All owner checks precede session/send. They must not claim a submitted turn
// failed after the transport has accepted it.
func (s *Service) checkZ(ctx context.Context, profile zDesktop, phase, thread, dir string, own int, prior []Item) error {
	start := time.Now()
	err := profile.checkSession(ctx, thread, dir, own, prior)
	if err == nil {
		return nil
	}
	failure := &zCheckFailure{step: "session.verify", kind: "validation", source: "native", notice: errZRecord}
	switch {
	case errors.As(err, &failure):
	case errors.Is(err, errZBusy):
		failure.step, failure.kind, failure.notice = "process.image", "occupied", errZBusy
	case errors.Is(err, errZPending):
		failure.step, failure.kind, failure.notice = "input.query", "pending", errZPending
	default:
		var notice zNotice
		if errors.As(err, &notice) {
			failure.notice = notice
		}
	}
	elapsed := time.Since(start).Milliseconds()
	folder := filepath.Join(filepath.Dir(s.directory), "log")
	if os.MkdirAll(folder, 0700) == nil {
		if f, e := os.OpenFile(filepath.Join(folder, "argus.log"), os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0600); e == nil {
			log.New(f, "", log.LstdFlags|log.LUTC).Printf("zcode.check phase=%s step=%s kind=%s source=%s code=%d elapsed_ms=%d submitted=false", phase, failure.step, failure.kind, failure.source, failure.code, elapsed)
			f.Close()
		}
	}
	suffix := ""
	if failure.code != 0 {
		suffix = fmt.Sprintf("（%s %d）", failure.source, failure.code)
	}
	return zNotice(phase + " · " + failure.notice.Error() + suffix)
}
