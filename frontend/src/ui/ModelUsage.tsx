import { useEffect, useState } from 'react'
import { host } from '../client/projectBots.js'
import type { LiveSession } from '../client/live.js'
import { Dialog } from './Controls.js'
import { AllocationSummary } from './Allocation.js'

type Row = { ID: string; Title: string; Project: string; Running: boolean }
export function ModelUsage({
  session: s,
  project,
  branch,
  agent,
  name,
  task,
  close,
}: {
  session: LiveSession
  project: string
  branch?: string
  agent: string
  name: string
  task: string
  close: () => void
}) {
  const [rows, set] = useState<Row[]>()
  const [error, fail] = useState(false)
  const model = s.State === 'waiting_model' ? '' : s.Model
  useEffect(() => {
    if (!model) return
    let closed = false
    let timer: number
    async function read() {
      try {
        const data = await host<Row[]>('ModelUsage', s.ID)
        if (!closed) {
          set(data)
          fail(false)
        }
      } catch {
        if (!closed) fail(true)
      }
      if (!closed) timer = window.setTimeout(read, 800)
    }
    void read()
    return () => {
      closed = true
      window.clearTimeout(timer)
    }
  }, [s.ID, model])
  const active = rows?.filter((r) => r.Running).length
  return (
    <Dialog title="模型占用" close={close}>
      <section className="allocation model-usage">
        <strong>
          {name} · {model || '等待空闲模型'}
        </strong>
        {model &&
          (error ? (
            <p role="alert">暂时无法读取占用，正在重试…</p>
          ) : !rows ? (
            <p>正在核对会话…</p>
          ) : (
            <>
              <div role="status">
                <b>{rows.length} 个会话</b>使用过该模型，其中 <b>{active} 个会话</b>正在执行。
              </div>
              <div className="usage-list">
                <table>
                  <thead>
                    <tr>
                      <th>会话</th>
                      <th>项目</th>
                      <th>状态</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.ID}>
                        <td title={r.Title}>
                          <span>{r.Title || '未命名会话'}</span>
                          {s.ID === r.ID && <small>当前会话</small>}
                        </td>
                        <td title={r.Project}>{r.Project}</td>
                        <td data-running={r.Running}>{r.Running ? '正在执行' : '已释放'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ))}
        <details>
          <summary>当前会话明细</summary>
          <AllocationSummary
            project={project}
            branch={branch}
            task={task}
            agent={agent}
            name={name}
            model={model || '等待空闲模型'}
            mode={s.Automatic ? '自动轮询' : '固定模型'}
            load={
              model
                ? rows?.some((r) => r.ID === s.ID && r.Running)
                  ? '正在执行'
                  : '未占用'
                : '排队中'
            }
          />
          {s.Workspace && (
            <div className="allocation-path">
              独立工作区 <code>{s.Workspace}</code>
            </div>
          )}
        </details>
      </section>
    </Dialog>
  )
}
