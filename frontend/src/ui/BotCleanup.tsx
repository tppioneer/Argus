import { useState, useEffect } from 'react'
import { useBotPort } from './BotPort.js'
import type { ProjectBot } from '../client/projectBots.js'
import { Dialog } from './Controls.js'

type Preview = { Token: string; Block: string; Count: number; Skipped: number }
type Job = {
  ID: string
  Name: string
  Total: number
  Archived: number
  Skipped: number
  Pending: number
  Failed: number
  Reasons?: string[]
}

export function RemoveBotDialog({
  bot,
  project,
  busy,
  error,
  close,
  confirm,
  visit,
}: {
  bot: ProjectBot
  project: string
  busy: boolean
  error: string
  close: () => void
  confirm: (token?: string) => void
  visit: () => void
}) {
  const host = useBotPort()
  const [scope, setScope] = useState<Preview>()
  const [archive, check] = useState(false)
  useEffect(() => {
    let disposed = false
    host<Preview>('PreviewBotCleanup', bot.ProjectID, bot.ID, bot.Revision)
      .then((plan) => {
        if (!disposed) setScope(plan)
      })
      .catch(() => {
        if (!disposed)
          setScope({ Count: 0, Skipped: 0, Token: '', Block: '无法核对会话，请刷新后重试' })
      })
    return () => {
      disposed = true
    }
  }, [host, bot])
  return (
    <Dialog title="删除 Bot" close={close} busy={busy}>
      <section className="topic-confirm">
        <strong>
          {bot.Name} · {project}
        </strong>
        <p>
          将删除 Bot 和全部主对话，清空草稿，无法恢复。保留项目任务、执行回执和项目文件。
          {bot.BoardID && '关联台面将保留为普通台面。'}
        </p>
        {!scope ? (
          <p role="status">正在核对历史子会话…</p>
        ) : scope.Block ? (
          <p role="alert">{scope.Block}</p>
        ) : (
          <>
            <label className="cleanup-choice">
              <input
                type="checkbox"
                checked={archive}
                disabled={busy || !scope.Count}
                onChange={(e) => check(e.target.checked)}
              />
              同时在 Argus 归档 {scope.Count} 个历史子会话
            </label>
            <small>
              {archive
                ? '永久删除子会话 0 个，后台归档 ' +
                  scope.Count +
                  ' 个，跳过 ' +
                  scope.Skipped +
                  ' 个。可从「归档与回收」恢复，不清理工作树。'
                : '保留全部历史子会话。'}
              原 Agent 的历史记录不受影响。
            </small>
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <footer>
          <button disabled={busy} onClick={close}>
            取消
          </button>
          {scope?.Block ? (
            <button className="primary" onClick={visit}>
              进入 Bot 处理
            </button>
          ) : (
            <button
              disabled={busy || !scope}
              className="primary"
              onClick={() => confirm(archive ? scope?.Token : undefined)}
            >
              {archive ? '删除并归档' : '确认删除'}
            </button>
          )}
        </footer>
      </section>
    </Dialog>
  )
}

export function CleanupProgress({ generation }: { generation: number }) {
  const host = useBotPort()
  const [jobs, update] = useState<Job[]>([])
  const [error, warn] = useState('')
  const [retrying, retry] = useState('')
  const [refresh, bump] = useState(0)
  useEffect(() => {
    let disposed = false,
      timer = 0
    async function poll() {
      try {
        const next = await host<Job[]>('BotCleanups')
        if (disposed) return
        update(next)
        if (next.some((j) => j.Pending)) timer = window.setTimeout(poll, 350)
      } catch {
        if (!disposed) warn('无法获取后台归档进度')
      }
    }
    void poll()
    return () => {
      disposed = true
      clearTimeout(timer)
    }
  }, [host, generation, refresh])
  async function again(id: string) {
    retry(id)
    warn('')
    try {
      await host('RetryBotCleanup', id)
      bump((n) => n + 1)
    } catch (e) {
      warn(String(e))
    } finally {
      retry('')
    }
  }
  if (!jobs.length && !error) return null
  const pending = jobs.reduce((n, j) => n + j.Pending, 0)
  const failed = jobs.reduce((n, j) => n + j.Failed, 0)
  const recent = jobs[0]
  return (
    <section className="cleanup-progress">
      <details>
        <summary aria-live="polite">
          {pending
            ? '正在归档 · 剩余 ' + pending + ' 个子会话'
            : failed
              ? '后台归档 · ' + failed + ' 个失败，可重试'
              : recent
                ? '后台归档 · ' +
                  recent.Name +
                  ' · 成功 ' +
                  recent.Archived +
                  ' · 跳过 ' +
                  recent.Skipped
                : '后台归档记录'}
        </summary>
        {jobs.map((job) => (
          <div key={job.ID}>
            <b>{job.Name}</b>
            <span>
              {job.Pending
                ? '正在归档 ' + (job.Total - job.Pending) + ' / ' + job.Total + ' · '
                : ''}
              成功 {job.Archived} · 跳过 {job.Skipped} · 失败 {job.Failed}
            </span>
            {job.Failed > 0 && (
              <>
                <small>{job.Reasons?.join('、')}</small>
                <button disabled={!!retrying || !!job.Pending} onClick={() => void again(job.ID)}>
                  仅重试失败项
                </button>
              </>
            )}
          </div>
        ))}
      </details>
      {error && (
        <p role="alert">
          {error}{' '}
          <button
            onClick={() => {
              warn('')
              bump((n) => n + 1)
            }}
          >
            刷新
          </button>
        </p>
      )}
    </section>
  )
}
