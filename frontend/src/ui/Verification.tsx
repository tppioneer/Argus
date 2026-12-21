import { useState } from 'react'
import type { ChangeRecord, CheckRun, LiveSession } from '../client/live.js'
import type { Batch } from '../client/projectBots.js'
import { Dialog } from './Controls.js'

function Check({ name, run }: { name: string; run: CheckRun }) {
  return (
    <details className="check-output">
      <summary>
        {name} · 退出码 {run.Exit} ·{' '}
        {run.Complete
          ? '通过 ' + run.Passed + ' · 失败 ' + (run.Failed?.length ?? 0)
          : '记录不完整'}
      </summary>
      <code>{run.Command}</code>
      <pre>{run.Output}</pre>
    </details>
  )
}
export function TestResults({ change }: { change?: ChangeRecord }) {
  const c = change?.Tests
  if (!c) return null
  return (
    <details className="task-checks">
      <summary>
        {c.Note} · {c.Name}
      </summary>
      <p>
        基线 {change?.Commit.slice(0, 10)} · 相关失败{' '}
        {c.Related.Failed?.join('、') || (c.Related.Complete ? '无' : '待核对')}
      </p>
      {c.Full.Complete && c.Baseline.Complete && (
        <p>
          仍有基线失败 {c.Existing?.join('、') || '无'} · 新增失败 {c.Added?.join('、') || '无'}
        </p>
      )}
      <Check name="基线全量" run={c.Baseline} />
      <Check name="本树相关" run={c.Related} />
      <Check name="本树全量" run={c.Full} />
    </details>
  )
}
export function IntegrationPanel({
  b,
  byId,
  control,
  busy,
  root,
}: {
  b: Batch
  byId: Map<string, LiveSession>
  control: (action: string, text: string) => Promise<boolean>
  busy: boolean
  root: string
}) {
  const [selected, set] = useState<string[]>()
  const tasks = (b.Tasks ?? []).filter(
    (t) =>
      ['verified', 'scoped'].includes(t.State) &&
      t.Sources.length === t.ScopeCount &&
      byId.get(t.SessionID)?.Changes?.at(-1)?.Args?.[0] === '--test',
  )
  const sample = byId.get(tasks[0]?.SessionID ?? '')?.Changes?.at(-1)
  if (tasks.length < 2 && !b.Integrations?.length) return null
  return (
    <div className="task-checks">
      {tasks.length >= 2 && (
        <button className="guide" disabled={busy || b.State === 'paused'} onClick={() => set([])}>
          集成验证
        </button>
      )}
      {b.Integrations?.slice()
        .reverse()
        .map((r) => (
          <details key={r.Revision}>
            <summary>
              {r.Note} · 修订 {r.Revision}
            </summary>
            <p>
              {r.Commit.slice(0, 10)} · {r.Titles.join('、')}
            </p>
            {r.Full && <Check name="集成全量" run={r.Full} />}
          </details>
        ))}
      {selected && (
        <Dialog
          title="确认集成验证"
          close={() => {
            if (!busy) set(undefined)
          }}
        >
          <section className="bot-form">
            <p>{root}</p>
            <p>
              仅在临时副本合并所选任务的已核对文件。将运行项目测试，可能启动进程或联网。不会写入原分支或自动交付。
            </p>
            <code>{sample?.Program} --test --test-reporter=tap</code>
            {tasks.map((t) => (
              <label className="integration-row" key={t.ID}>
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={selected.includes(t.ID)}
                  onChange={(e) =>
                    set(
                      e.target.checked ? [...selected, t.ID] : selected.filter((id) => id !== t.ID),
                    )
                  }
                />
                <span>
                  {t.Title} · {t.Branch}
                  <small>
                    {byId.get(t.SessionID)?.Changes?.at(-1)?.Commit.slice(0, 10)} ·{' '}
                    {t.Integrated ? '已集成' : t.State === 'scoped' ? '待集成' : '已验证'}
                  </small>
                </span>
              </label>
            ))}
            <button
              className="primary"
              disabled={busy || selected.length < 2}
              onClick={async () => {
                await control('integrate', JSON.stringify(selected))
                set(undefined)
              }}
            >
              {busy ? '正在验证…' : '确认运行全量 · ' + selected.length + ' 项'}
            </button>
          </section>
        </Dialog>
      )}
    </div>
  )
}
