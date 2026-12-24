import { CodexSources, sourceName, type Origin } from './CodexSources.js'
import { createPortal } from 'react-dom'
import { useEffect, useRef, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { host } from '../client/projectBots.js'
import { Dialog } from './Controls.js'

type Row = {
  Origin?: Origin
  Token: string
  Title: string
  State: 'new' | 'update' | 'same' | 'skip'
  Reason: string
}
type Report = { Origins?: Origin[]; Scope: string; Rows: Row[]; Warning: string }
const eligible = (r: Row) => r.State === 'new' || r.State === 'update'
export function ProjectSync({
  project,
  path,
  program,
}: {
  project: string
  path: string
  program: string
}) {
  const [open, show] = useState(false)
  const [busy, lock] = useState(false)
  const [autoKey, enable] = useState<string>()
  const auto = autoKey !== undefined
  const [result, set] = useState<Report>()
  const [source, selectSource] = useState('')
  const [picked, pick] = useState<string[]>([])
  const [error, report] = useState('')
  const [done, finish] = useState(false)
  const started = useRef(false)
  async function run(mode: 'preview' | 'apply' | 'auto', tokens: string[] = []) {
    lock(true)
    report('')
    try {
      const data = await host<Report>('SyncCodex', {
        Project: project,
        Program: program,
        Mode: mode,
        Tokens: tokens,
        Scope: result?.Scope || '',
      })
      selectSource('')
      set(data)
      finish(mode !== 'preview')
      pick(data.Rows.filter(eligible).map((r) => r.Token))
    } catch (e) {
      report(String(e))
    } finally {
      lock(false)
    }
  }
  useEffect(() => {
    let live = true
    void host<{ CodexSync?: Record<string, { Source: string }> }>('Preferences')
      .then((p) => {
        if (!live) return
        const active = p.CodexSync?.[project]
        enable(active?.Source)
        if (active && program && !started.current) {
          started.current = true
          void run('auto')
        }
      })
      .catch((e) => report(String(e)))
    return () => {
      live = false
    }
  }, [project, program])
  async function change(value: boolean) {
    lock(true)
    try {
      await host('SetCodexSync', project, value ? result!.Scope : '', source)
      enable(value ? source : undefined)
      started.current = true
    } catch (e) {
      report(String(e))
    } finally {
      lock(false)
    }
  }
  const data = result?.Rows || []
  const origins = [...(result?.Origins || []), ...data.map((r) => r.Origin)]
  const rows = data.filter((r) => !source || r.Origin?.Key === source)
  const caption = (key: string) =>
    key
      ? sourceName(origins.find((o) => o?.Key === key)) ||
        (key === 'unassigned' ? '未分配项目' : key.slice(8, 16))
      : '按目录 · 全部来源'
  const all = rows.filter(eligible).map((r) => r.Token)
  const chosen = new Set(picked)
  const failed = rows.filter((r) => r.State === 'skip').map((r) => r.Token)
  const labels = {
    new: done ? '已新增' : '可新增',
    update: done ? '已更新' : '可更新',
    same: '已同步',
    skip: '暂不可用',
  }
  const summary = (Object.keys(labels) as Row['State'][])
    .map((k) => labels[k] + ' ' + rows.filter((r) => r.State === k).length)
    .join(' · ')
  return (
    <>
      <button
        className="guide sync-project"
        title={error || result?.Warning || (result ? summary : '同步 Codex 会话')}
        onClick={() => {
          show(true)
          if (!busy && !result && program) void run('preview')
        }}
      >
        <RefreshCw size={14} />
        {busy
          ? '同步中…'
          : error || result?.Warning
            ? '同步待核对'
            : done
              ? failed.length
                ? '同步结果 · ' + failed.length + ' 项待核对'
                : '同步完成'
              : '同步 Codex 会话'}
      </button>
      {open &&
        createPortal(
          <Dialog title="同步 Codex 会话" close={() => show(false)}>
            <section className="sync-details">
              <b>{path}</b>
              <p>
                仅当前账号、工作目录完全匹配的根会话。不含子目录、其他工作树或归档记录。只读核对，不发送消息。已关联会话可在历史中续聊。
              </p>
              {result && !done && (
                <CodexSources
                  origins={origins}
                  value={source}
                  busy={busy}
                  select={(key) => {
                    selectSource(key)
                    pick(
                      data
                        .filter((r) => eligible(r) && (!key || r.Origin?.Key === key))
                        .map((r) => r.Token),
                    )
                  }}
                />
              )}
              <label>
                <input
                  type="checkbox"
                  disabled={busy || (!auto && (done || !result || !!result.Warning))}
                  checked={auto}
                  onChange={(e) => void change(e.target.checked)}
                />{' '}
                打开项目时自动同步（{caption(autoKey ?? source)}）
                {auto && !done && autoKey !== source && (
                  <small>本次筛选不改变自动范围。切换范围请关闭后重新开启。</small>
                )}
              </label>
              <p role="status">
                {busy
                  ? '正在逐页核对原线程…'
                  : result
                    ? summary
                    : program
                      ? '可预览全部分页结果'
                      : '请先接入可用的 Codex CLI'}
              </p>
              {(error || result?.Warning) && <p role="alert">{error || result?.Warning}</p>}
              {!done && !!all.length && (
                <label>
                  <input
                    type="checkbox"
                    disabled={busy}
                    checked={picked.length === all.length}
                    onChange={(e) => pick(e.target.checked ? all : [])}
                  />{' '}
                  全选所有分页结果（{all.length}）
                </label>
              )}
              <div className="sync-rows">
                {rows.map((r) => (
                  <label key={r.Token}>
                    {!done && eligible(r) && (
                      <input
                        type="checkbox"
                        disabled={busy}
                        checked={chosen.has(r.Token)}
                        onChange={(e) =>
                          pick(
                            e.target.checked
                              ? [...picked, r.Token]
                              : picked.filter((t) => t !== r.Token),
                          )
                        }
                      />
                    )}
                    <span>
                      {r.Title}
                      {r.Origin?.Key && <small> · {sourceName(r.Origin)}</small>}
                    </span>
                    <small>{r.Reason || labels[r.State]}</small>
                  </label>
                ))}
              </div>
              <div className="sync-actions">
                <button
                  className="guide"
                  disabled={busy || !program}
                  onClick={() => void run('preview')}
                >
                  重新预览
                </button>
                {done && !!failed.length && (
                  <button
                    className="guide"
                    disabled={busy}
                    onClick={() => void run('apply', failed)}
                  >
                    重试未完成项
                  </button>
                )}
                {!done && (
                  <button
                    className="primary"
                    disabled={busy || !picked.length || !!result?.Warning}
                    onClick={() => void run('apply', picked)}
                  >
                    立即同步（{picked.length}）
                  </button>
                )}
              </div>
            </section>
          </Dialog>,
          document.body,
        )}
    </>
  )
}
