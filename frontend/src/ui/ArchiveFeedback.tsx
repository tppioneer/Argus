import { useEffect, useSyncExternalStore } from 'react'
import type { LiveSession } from '../client/live.js'
import { host } from '../client/projectBots.js'

type Progress = {
  id: string
  title: string
  message: string
  error?: boolean
  timings?: Record<string, number>
  committed?: number
}
let entries: Progress[] = []
const listeners = new Set<() => void>()
function subscribe(update: () => void) {
  listeners.add(update)
  return () => {
    listeners.delete(update)
  }
}
function update(id: string, next?: Progress) {
  entries = entries.filter((row) => row.id !== id)
  if (next) entries.push(next)
  listeners.forEach((refresh) => refresh())
}
export function useArchiving(id: string) {
  return useSyncExternalStore(subscribe, () => entries.some((x) => x.id === id && !x.error))
}
export async function archiveOne(s: LiveSession, localOnly = false) {
  const id = s.ID
  if (entries.some((x) => x.id === id && !x.error)) return
  const job = {
    id,
    title: s.Title,
    message:
      localOnly || s.LocalArchiveReason ? '正在保存本地归档…' : '正在核对 Codex 账号与原线程…',
  }
  update(id, job)
  try {
    const timings = await host<Record<string, number>>(
      'ArchiveOne',
      id,
      s.Seq,
      localOnly ? '仅在 Argus 归档' : s.LocalArchiveReason || '',
    )
    update(id, { ...job, message: '正在更新列表…', committed: performance.now(), timings })
  } catch (e) {
    update(id, { ...job, message: String(e), error: true })
  }
}
export function ArchiveFeedback({ sessions }: { sessions: LiveSession[] }) {
  const rows = useSyncExternalStore(subscribe, () => entries)
  useEffect(() => {
    for (const row of rows) {
      if (
        (row.error || row.committed !== undefined) &&
        sessions.some((s) => s.ID === row.id && s.Archived)
      ) {
        if (row.committed !== undefined)
          console.info('ArchiveOne · µs', {
            ...row.timings,
            refresh: Math.round((performance.now() - row.committed) * 1000),
          })
        update(row.id)
      }
    }
  }, [rows, sessions])
  if (!rows.length) return null
  return (
    <div className="archive-progress" role="status">
      {rows.map((row) => {
        const current = sessions.find((s) => s.ID === row.id)
        const retry =
          row.error &&
          current?.ArchiveFailure &&
          !current.ArchiveBlock &&
          current.LocalOption &&
          current
        return (
          <div key={row.id}>
            <b>{row.title}</b>
            {retry ? retry.ArchiveFailure : row.message}
            {retry && (
              <div className="archive-retry">
                <button onClick={() => void archiveOne(retry)}>重试同步</button>
                <button onClick={() => void archiveOne(retry, true)}>仅在 Argus 归档</button>
                <button onClick={() => update(row.id)}>取消</button>
              </div>
            )}
            {row.error && !retry && <button onClick={() => update(row.id)}>关闭</button>}
          </div>
        )
      })}
    </div>
  )
}
