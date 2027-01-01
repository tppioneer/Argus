package performance

import (
	"encoding/csv"
	"io"
	"strconv"
	"time"
)

// Export in observation order, including busy periods and short runs which
// cannot yet supply an idle baseline. Missing counters stay blank.
func writeTimeline(dst io.Writer, files []string) error {
	if _, err := io.WriteString(dst, "\uFEFF"); err != nil {
		return err
	}
	out := csv.NewWriter(dst)
	if err := out.Write([]string{"UTC", "启动标识", "事件", "窗口", "渲染私有 MiB", "渲染工作集 MiB", "GPU 进程私有 MiB", "专用显存 MiB", "共享显存 MiB", "系统可用 MiB", "系统已提交 MiB", "系统提交上限 MiB", "已加载消息", "已挂载消息", "后台会话", "后台缓存消息", "流式输出", "切换次数", "加载历史次数", "元素", "代码块", "图像", "表格", "图表", "JS 已用 MiB", "JS 堆总量 MiB", "长任务次数", "长任务毫秒"}); err != nil {
		return err
	}
	for _, path := range files {
		if err := readSamples(path, func(s Sample) error { return out.Write(timelineRow(s)) }); err != nil {
			return err
		}
	}
	out.Flush()
	return out.Error()
}

func timelineRow(s Sample) []string {
	row := make([]string, 28)
	row[0], row[1], row[2], row[3] = s.UTC.Format(time.RFC3339Nano), s.Run, s.Event, s.Window
	mib := func(b uint64) string { return number(float64(b) / (1 << 20)) }
	count := func(n uint64) string { return strconv.FormatUint(n, 10) }
	for _, g := range s.Groups {
		switch g.Role {
		case Renderer:
			row[4], row[5] = mib(g.PrivateBytes), mib(g.WorkingSet)
		case GPU:
			row[6] = mib(g.PrivateBytes)
		}
	}
	if v := s.WebViewGPU; v != nil {
		row[7], row[8] = mib(v.DedicatedBytes), mib(v.SharedBytes)
	}
	if v := s.System; v != nil {
		row[9], row[10], row[11] = mib(v.AvailableBytes), mib(v.CommitBytes), mib(v.CommitLimitBytes)
	}
	if p := s.Page; p != nil {
		row[12], row[13] = count(p.LoadedMessages), count(p.MountedMessages)
		row[14], row[15] = count(p.BackgroundSessions), count(p.CachedMessages)
		row[16], row[17], row[18] = strconv.FormatBool(p.Streaming), count(p.Switched), count(p.HistoryLoads)
		if d := p.Detail; d != nil {
			row[19], row[20], row[21] = count(d.Elements), count(d.CodeBlocks), count(d.Images)
			row[22], row[23] = count(d.Tables), count(d.Diagrams)
			if d.HeapUsedBytes != nil {
				row[24] = mib(*d.HeapUsedBytes)
			}
			if d.HeapTotalBytes != nil {
				row[25] = mib(*d.HeapTotalBytes)
			}
			if d.LongTasks != nil {
				row[26] = count(*d.LongTasks)
			}
			if d.LongTaskMS != nil {
				row[27] = count(*d.LongTaskMS)
			}
		}
	}
	return row
}
