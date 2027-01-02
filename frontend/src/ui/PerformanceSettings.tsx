import { useEffect, useState } from 'react'
import { Row } from './SettingsFrame.js'

type Status = { Enabled: boolean; DetailUntil: number; Warning: string }
type Action = 'status' | 'enable' | 'disable' | 'detail' | 'normal' | 'open' | 'export' | 'clear'

export function PerformanceSettings() {
  const [status, update] = useState<Status>()
  const [busy, wait] = useState(false)
  const [confirm, ask] = useState(false)
  const [notice, inform] = useState('')
  const [error, report] = useState('')
  const desktop = !!window.wails?.Call
  async function control(action: Action) {
    wait(true)
    report('')
    inform('')
    ask(false)
    try {
      const next = await window.wails.Call.ByName<Status>(
        'argus.local/desktop/internal/performance.Service.Control',
        action,
      )
      update(next)
      if (action === 'clear') inform('已清空性能日志' + (next.Enabled ? '，后续采样会继续记录。' : '。'))
    } catch (e) {
      report(String(e))
    } finally {
      wait(false)
    }
  }
  useEffect(() => {
    if (desktop) void control('status')
  }, [desktop])
  useEffect(() => {
    if (!status?.DetailUntil || busy || error) return
    const timer = setTimeout(() => void control('status'), Math.max(500, status.DetailUntil - Date.now() + 100))
    return () => clearTimeout(timer)
  }, [status, busy, error])
  if (!desktop) return null
  const until = status?.DetailUntil
  return (
    <>
      <h3>性能诊断</h3>
      <div className="pref-group perf-settings">
        <Row title="记录本机性能" note="每分钟采集 CPU、内存、句柄和任务数，性能样本上限 50 MiB。输入框预测按天汇总，均在本机保留 7 天。">
          <button
            className="pref-switch"
            role="switch"
            aria-label="记录本机性能"
            aria-checked={!!status?.Enabled}
            disabled={busy || !status}
            onClick={() => control(status?.Enabled ? 'disable' : 'enable')}
          >
            <span />
          </button>
        </Row>
        <Row
          title="详细采样"
          note={until
            ? '每 5 秒按进程记录，将于 ' + new Date(until).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}) + ' 恢复每分钟采样。'
            : '每 5 秒记录进程、页面元素、可用的 JS 堆与显存指标，30 分钟后恢复。'}
        >
          <button disabled={busy || !status?.Enabled} onClick={() => control(until ? 'normal' : 'detail')}>
            {until ? '结束详细采样' : '开始详细采样'}
          </button>
        </Row>
        <div className="perf-actions">
          {confirm ? (
            <>
              <span>清空全部本机性能日志？此操作无法撤销。</span>
              <button onClick={() => ask(false)}>取消</button>
              <button className="perf-clear" onClick={() => control('clear')}>确认清空</button>
            </>
          ) : (
            <>
              <button disabled={busy} onClick={() => control('open')}>打开目录</button>
              <button disabled={busy} onClick={() => control('export')}>导出脱敏日志</button>
              <button className="perf-clear" disabled={busy} onClick={() => ask(true)}>清空日志</button>
            </>
          )}
        </div>
      </div>
      <p className="pref-note" role="status">
        {error || status?.Warning || notice || '更改立即生效。导出包含样本、趋势表和预测统计，不含对话、命令行、路径或密钥。'}
      </p>
    </>
  )
}
