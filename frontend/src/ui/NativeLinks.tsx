import { useState } from 'react'
import { host } from '../client/projectBots.js'
import { names } from '../client/subscriptions.js'
import { AgentIcon } from './Agent.js'
import { Dialog } from './Controls.js'

export type NativeLink = { ID: string; Title: string; Project: string; Agent: string }

export function DetachDialog({
  target,
  close,
  detached,
}: {
  target: NativeLink
  close: () => void
  detached: () => void
}) {
  const [busy, lock] = useState(false)
  const [error, report] = useState('')
  async function confirm() {
    lock(true)
    report('')
    try {
      await host('DetachNative', target.ID)
      detached()
    } catch (e) {
      report(String(e))
      lock(false)
    }
  }
  return (
    <Dialog title="解除会话关联？" close={close} busy={busy}>
      <div className="native-link-source">
        <AgentIcon id={target.Agent} size={20} />
        <div>
          <strong>{target.Title}</strong>
          <small>
            {names[target.Agent] || target.Agent} · {target.Project}
          </small>
        </div>
      </div>
      <p>
        该会话将从项目列表中隐藏。原端会话和本地消息都会保留，可在「归档与回收 →
        已解除关联」中恢复。
      </p>
      {error && <p role="alert">{error}</p>}
      <footer>
        <button data-initial-focus disabled={busy} onClick={close}>
          取消
        </button>
        <button className="primary" disabled={busy} onClick={confirm}>
          确认解除关联
        </button>
      </footer>
    </Dialog>
  )
}

export function DetachedList({
  rows,
  busy,
  pending,
  restore,
  empty,
}: {
  rows: NativeLink[]
  busy: boolean
  pending: string
  restore: (row: NativeLink) => void
  empty: boolean
}) {
  return (
    <div className="space-list archive-project">
      {!rows.length && (
        <p className="archive-note">
          {busy ? '正在核对…' : empty ? '暂无已解除关联的会话' : '暂无匹配记录'}
        </p>
      )}
      {rows.map((row) => (
        <section key={row.ID} className="detached-entry">
          <AgentIcon id={row.Agent} size={20} />
          <span>
            <strong title={row.Title}>{row.Title}</strong>
            <small title={row.Project}>
              {names[row.Agent] || row.Agent} · {row.Project} · {row.ID.slice(0, 8)}
            </small>
          </span>
          <button className="guide" disabled={busy} onClick={() => restore(row)}>
            {pending === row.ID ? '正在核对…' : '恢复关联'}
          </button>
        </section>
      ))}
    </div>
  )
}
