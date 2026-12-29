package live

import (
	"context"
	"errors"
	"time"
)

const agyIdleLimit = 10 * time.Minute

var errAgyIdle = errors.New("Antigravity 长时间无进展")

// Only ordinary Antigravity conversations may renew their wait. Bot jobs,
// delivery and the other adapters keep their absolute execution deadline.
func (t *promptTrace) turnContext(ordinary bool) (context.Context, context.CancelFunc) {
	t.started = time.Now()
	if !ordinary {
		return context.WithTimeout(context.Background(), 10*time.Minute)
	}
	ctx, cancel := context.WithCancelCause(context.Background())
	timer := time.NewTimer(agyIdleLimit)
	t.idle = timer
	go func() {
		select {
		case <-timer.C:
			cancel(errAgyIdle)
		case <-ctx.Done():
		}
	}()
	return ctx, func() { timer.Stop(); cancel(context.Canceled) }
}

// Called only by the ACP reader. The timer goroutine never reads the receipt.
func (t *promptTrace) progress(kind string) {
	if t.idle != nil {
		t.idle.Reset(agyIdleLimit)
	}
	ms := time.Since(t.started).Milliseconds()
	t.main.LastActivityMs = ms
	switch kind {
	case "agent_message_chunk":
		if t.main.TextChunks == 0 {
			t.main.FirstTextMs = &ms
		}
		t.main.LastTextMs = &ms
		t.main.TextChunks++
	case "tool_call", "tool_call_update":
		t.main.ToolEvents++
	}
}

// A normal close kills the per-turn child. Its exit status says nothing about
// the remote outcome. Only collect an exit code on EOF before a receipt and
// before we intervene, with a bounded wait for a process that just closed stdout.
func (t *promptTrace) closeACP(ctx context.Context, c *acpClient) {
	if t.idle != nil {
		t.idle.Stop()
	}
	t.main.TotalMs = time.Since(t.started).Milliseconds()
	t.main.Process = "cleanup"
	if !c.eof || ctx.Err() != nil {
		c.close()
		return
	}
	t.main.Process = "eof"
	defer c.release()
	c.in.Close()
	reap := time.AfterFunc(500*time.Millisecond, func() { c.proc.Process.Kill() })
	c.proc.Wait()
	if reap.Stop() && ctx.Err() == nil && c.proc.ProcessState != nil && c.proc.ProcessState.Exited() {
		code := c.proc.ProcessState.ExitCode()
		t.exit = &code
	}
}
