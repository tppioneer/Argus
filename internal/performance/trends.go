package performance

import (
	"encoding/csv"
	"io"
	"slices"
	"strconv"
	"time"
)

type metric struct {
	role Role
	name string
}
type idleKey struct {
	run, window string
	active      int
	mounted     uint64
}
type point struct {
	at    time.Time
	value float64
}
type baseline struct {
	first, previous point
	rises           int
}
type trendKey struct {
	idleKey
	metric
}
type trends struct {
	run         string
	peak        map[metric]float64
	key         idleKey
	since, last time.Time
	series      map[metric][]float64
	history     map[trendKey]baseline
	rows        [][]string
}

func (t *trends) add(s Sample) {
	if s.Run != t.run {
		t.finish()
		t.run = s.Run
		t.peak = map[metric]float64{}
		t.history = map[trendKey]baseline{}
	}
	load := s.Activity
	idle := load != nil && load.Running == 0 && load.Queued == 0 && load.Bots == 0 && load.Assistants == 0 && len(s.Groups) > 0
	var key idleKey
	if idle {
		key = idleKey{run: s.Run, window: s.Window, active: load.ActiveSessions}
		if s.Page != nil {
			key.mounted = s.Page.MountedMessages
			idle = !s.Page.Streaming
		}
	}
	if !idle || t.key != key || s.UTC.Sub(t.last) > 90*time.Second || !s.UTC.After(t.last) {
		t.finish()
	}
	if idle && t.series == nil {
		t.key = key
		t.since = s.UTC
		t.series = map[metric][]float64{}
	}
	t.last = s.UTC
	add := func(role Role, name string, value float64) {
		m := metric{role, name}
		t.peak[m] = max(t.peak[m], value)
		if idle {
			t.series[m] = append(t.series[m], value)
		}
	}
	for _, g := range s.Groups {
		add(g.Role, "PrivateBytes", float64(g.PrivateBytes))
		add(g.Role, "WorkingSet", float64(g.WorkingSet))
		add(g.Role, "Count", float64(g.Count))
		add(g.Role, "Handles", float64(g.Handles))
		add(g.Role, "Threads", float64(g.Threads))
		if g.CPUPercent != nil {
			add(g.Role, "CPUPercent", *g.CPUPercent)
		}
	}
	if gpu := s.WebViewGPU; gpu != nil {
		add(GPU, "DedicatedBytes", float64(gpu.DedicatedBytes))
		add(GPU, "SharedBytes", float64(gpu.SharedBytes))
	}
	if page := s.Page; page != nil {
		add(Renderer, "MountedMessages", float64(page.MountedMessages))
		add(Renderer, "LoadedMessages", float64(page.LoadedMessages))
		if d := page.Detail; d != nil {
			add(Renderer, "Elements", float64(d.Elements))
			if d.HeapUsedBytes != nil {
				add(Renderer, "JSHeapUsedBytes", float64(*d.HeapUsedBytes))
			}
		}
	}
	add(Host, "LiveAfterGCBytes", float64(s.Go.LiveAfterGCBytes))
	add(Host, "AllocatedBytes", float64(s.Go.AllocatedBytes))
	add(Host, "Goroutines", float64(s.Go.Goroutines))
	if idle && t.last.Sub(t.since) >= 5*time.Minute {
		t.finish()
	}
}

func number(v float64) string { return strconv.FormatFloat(v, 'f', 3, 64) }

func (t *trends) finish() {
	series := t.series
	t.series = nil
	// Five normal samples cover a five-minute idle round, allowing for the
	// minute between the last action and the first idle observation.
	if series == nil || t.last.Sub(t.since) < 4*time.Minute {
		return
	}
	for m, values := range series {
		if len(values) < 4 {
			continue
		}
		slices.Sort(values)
		median := (values[(len(values)-1)/2] + values[len(values)/2]) / 2
		key := trendKey{t.key, m}
		b, ok := t.history[key]
		current := point{t.last, median}
		rate, flag := "", ""
		if !ok {
			b.first = current
		} else if hours := t.last.Sub(b.first.at).Hours(); hours > 0 {
			rate = number((median - b.first.value) / hours)
			if median > b.previous.value {
				b.rises++
			} else {
				b.rises = 0
			}
			if b.rises >= 2 {
				switch m.name {
				case "PrivateBytes", "LiveAfterGCBytes", "Handles", "Threads", "DedicatedBytes", "SharedBytes", "JSHeapUsedBytes":
					flag = "建议排查"
				}
			}
		}
		b.previous = current
		t.history[key] = b
		t.rows = append(t.rows, []string{t.key.run, t.key.window, strconv.Itoa(t.key.active), strconv.FormatUint(t.key.mounted, 10), string(m.role), m.name,
			b.first.at.Format(time.RFC3339), number(b.first.value), number(t.peak[m]), t.since.Format(time.RFC3339), t.last.Format(time.RFC3339), number(median), rate, flag})
	}
}

func (t *trends) write(w io.Writer) error {
	t.finish()
	if _, err := io.WriteString(w, "\uFEFF"); err != nil {
		return err
	}
	out := csv.NewWriter(w)
	if err := out.Write([]string{"启动标识", "窗口", "活跃会话", "已挂载消息", "进程组", "指标", "基线结束 UTC", "基线中位数", "本次启动截至当轮峰值", "空闲开始 UTC", "空闲结束 UTC", "本轮中位数", "相对基线每小时变化", "提示"}); err != nil {
		return err
	}
	if len(t.rows) == 0 {
		return out.WriteAll([][]string{{"尚无足够的连续空闲样本，请保持相同窗口状态空闲至少 5 分钟"}})
	}
	slices.SortFunc(t.rows, func(a, b []string) int { return slices.Compare(a, b) })
	return out.WriteAll(t.rows)
}
