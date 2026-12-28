import { useState, useEffect } from 'react'
import { host } from '../client/projectBots.js'
import { SpaceSurface, SpaceEntry, SpaceBanner } from './SpaceSurface.js'
import { Dropdown } from './Dropdown.js'
import { RemoveNotice } from './LiveCatalog.js'
import { names, type SyncActions } from '../client/subscriptions.js'
import type { LiveProject, LiveSession } from '../client/live.js'
import { Dialog } from './Controls.js'
type Row = {
  Index?: boolean
  SourceArchived?: boolean
  LocalReason: string
  ID: string
  Title: string
  Directory: string
  Project: string
  Bytes: number
  Branch: string
  Token: string
  Archived: boolean
  Block: string
  Protect: string
}
const size = (n: number) =>
  n < 1024
    ? n + ' B'
    : n < 1048576
      ? (n / 1024).toFixed(1) + ' KB'
      : (n / 1048576).toFixed(1) + ' MB'
export function ArchiveSpace({
  close,
  sync,
  projects,
  sessions,
  pickSession,
}: {
  close: () => void
  sync: SyncActions
  projects: LiveProject[]
  sessions: LiveSession[]
  pickSession: (pid: string, id: string) => void
}) {
  const [removal, remove] = useState<Row>()
  const [filter, tab] = useState('all'),
    [project, choose] = useState(''),
    [search, find] = useState('')
  const [items, set] = useState<Row[]>([]),
    [selected, pick] = useState<string[]>([]),
    [clean, enable] = useState(false),
    [review, confirm] = useState(false),
    [done, result] = useState<string[]>([]),
    [error, tell] = useState(''),
    [busy, lock] = useState(true)
  useEffect(() => {
    host<Row[]>('ArchivePreview')
      .then((rows) => {
        set(rows)
        pick([])
      })
      .catch((e) => tell(String(e)))
      .finally(() => lock(false))
  }, [])
  const scope = items.filter((r) => selected.includes(r.ID))
  const local = scope.filter((r) => !r.Archived && r.LocalReason).length
  const syncing = scope.filter((r) => !r.Archived && !r.LocalReason).length
  const removable = scope.filter((r) => !r.Protect && !r.Block)
  const removing = clean && removable.length > 0
  async function submit() {
    if (!review) {
      confirm(true)
      return
    }
    lock(true)
    try {
      result(
        await host<string[]>(
          'Archive',
          scope.map((r) => ({
            ID: r.ID,
            Token: r.Token,
            LocalOnly: !!r.LocalReason,
            Clean: removing && !r.Protect,
          })),
        ),
      )
      const latest = await host<Row[]>('ArchivePreview')
      set(latest)
      pick(latest.filter((r) => selected.includes(r.ID) && !r.Archived).map((r) => r.ID))
      enable(false)
      confirm(false)
    } catch (e) {
      tell(String(e))
    } finally {
      lock(false)
    }
  }

  const indexed: Row[] = sync.past.map((r) => ({
    ID: r.ID,
    Title: r.Title,
    Index: true,
    SourceArchived: r.SourceArchived,
    Archived: true,
    Project: projects.find((p) => p.ID === r.Project)?.Directory || r.Project,
    Bytes: 0,
    Directory: '',
    Token: '',
    Block: '',
    Protect: '仅索引',
    Branch: names[r.Agent] || r.Agent,
    LocalReason: r.SourceArchived ? '原端已归档' : '仅在 Argus 归档',
  }))
  const listed = [...items, ...indexed]
  async function manage(row: Row, action: string) {
    lock(true)
    tell('')
    try {
      await sync.organize(row.ID, action, '', !!row.Index)
      set((current) => current.filter((x) => x.ID !== row.ID))
      pick((current) => current.filter((x) => x !== row.ID))
      remove(undefined)
    } catch (e) {
      tell(String(e))
    } finally {
      lock(false)
    }
  }
  const filtered = listed.filter(
    (r) =>
      (!project || project === r.Project) &&
      (r.Title + ' ' + r.Project + ' ' + r.Branch).toLowerCase().includes(search.toLowerCase()),
  )
  const available = (r: Row) => !r.Block && (!r.Archived || (clean && !r.Protect))
  const filters = [
    { id: 'all', text: '全部', match: (_: Row) => true },
    { id: 'safe', text: '可回收', match: (x: Row) => !x.Block && !x.Protect },
    { id: 'protect', text: '已保护', match: (x: Row) => !!x.Block || !!x.Protect },
    { id: 'past', text: '已归档', match: (x: Row) => x.Archived },
  ]
  const visible = filtered.filter(filters.find((x) => x.id === filter)!.match)
  const eligible = visible.filter(available)
  const sum = (rows: Row[]) => rows.reduce((a, r) => a + r.Bytes, 0)
  const total = sum(filtered)
  const archived = filter === 'past'
  function reset() {
    pick([])
    enable(false)
    confirm(false)
    tell('')
  }
  async function restore(id: string) {
    lock(true)
    try {
      await host('RestoreArchive', id)
      close()
    } catch (e) {
      tell(String(e))
    } finally {
      lock(false)
    }
  }
  return (
    <SpaceSurface title={archived ? '已归档会话' : '回收空间'} close={close} busy={busy}>
      <div className="space-tools">
        <Dropdown
          label="回收项目"
          heading="按项目核对"
          busy={busy}
          value={project}
          options={[
            { value: '', label: '全部项目' },
            ...Array.from(new Set(listed.map((r) => r.Project))).map((value) => ({
              value,
              label: value.split(/[\\/]/).pop() || value,
              description: value,
            })),
          ]}
          select={(v) => {
            reset()
            choose(v)
          }}
        />
        <input
          type="search"
          aria-label="搜索会话或分支"
          placeholder="搜索会话或分支"
          value={search}
          onChange={(e) => {
            reset()
            find(e.target.value)
          }}
        />
      </div>
      {error && !review && <p role="alert">{error}</p>}
      {done.length ? (
        <>
          <SpaceBanner title="处理结果" detail="分支和会话记录保留">
            {scope.length > 0 && (
              <button
                className="guide"
                onClick={() => {
                  result([])
                  tell('')
                }}
              >
                重试未完成项（{scope.length}）
              </button>
            )}
            <button className="primary" onClick={close}>
              完成
            </button>
          </SpaceBanner>
          {done.map((v, i) => (
            <p key={i}>{v}</p>
          ))}
        </>
      ) : (
        <>
          <SpaceBanner
            title={<>将归档 {scope.filter((x) => !x.Archived).length} 个会话</>}
            detail={
              removing
                ? '将移除 ' +
                  removable.length +
                  ' 个独立工作树，预计释放 ' +
                  size(sum(removable)) +
                  '，保留分支'
                : '保留工作区和本地文件，不释放磁盘空间。'
            }
          >
            <label>
              <input
                type="checkbox"
                checked={clean}
                onChange={(e) => {
                  enable(e.target.checked)
                  if (!e.target.checked) pick(scope.filter((x) => !x.Archived).map((x) => x.ID))
                }}
              />
              同时清理工作区
            </label>
            <button className="primary" disabled={busy || !scope.length} onClick={submit}>
              {removing ? '核对清理范围' : '仅归档'}
            </button>
          </SpaceBanner>
          <div className="storage-filters">
            <b>工作区</b>
            {filters.map((f) => (
              <button
                key={f.id}
                aria-pressed={filter === f.id}
                onClick={() => {
                  reset()
                  tab(f.id)
                }}
              >
                {f.text} {filtered.filter(f.match).length}
              </button>
            ))}
            <span>总占用 {size(total)}</span>
          </div>
          <div className="space-list archive-project">
            <div className="storage-head">
              <label>
                <input
                  type="checkbox"
                  disabled={busy || !eligible.length}
                  checked={!!eligible.length && eligible.every((x) => selected.includes(x.ID))}
                  onChange={(e) => pick(e.target.checked ? eligible.map((x) => x.ID) : [])}
                />
                全选可用会话
              </label>
              <span>项目与分支</span>
              <span>占用空间</span>
              <span>状态</span>
            </div>
            {!visible.length && <p>{busy ? '正在核对…' : '暂无匹配记录'}</p>}
            {visible.map((r) => {
              const session = sessions.find((s) => s.ID === r.ID)
              return (
                <section key={r.ID}>
                  <SpaceEntry
                    title={r.Title}
                    branch={
                      (r.Project.split(/[\\/]/).pop() || r.Project) +
                      ' · ' +
                      (r.Branch || '项目目录')
                    }
                    reason={
                      session?.SourceArchived
                        ? '原端已归档'
                        : r.Block ||
                          r.LocalReason ||
                          r.Protect ||
                          (r.Archived ? '已归档' : '可回收')
                    }
                    amount={
                      <small>
                        <progress max={Math.max(1, total)} value={r.Bytes} />
                        {size(r.Bytes)}
                      </small>
                    }
                  >
                    <input
                      type="checkbox"
                      checked={selected.includes(r.ID)}
                      disabled={busy || !available(r)}
                      onChange={(e) =>
                        pick(
                          e.target.checked
                            ? [...selected, r.ID]
                            : selected.filter((x) => x !== r.ID),
                        )
                      }
                    />
                  </SpaceEntry>
                  <details open={archived || undefined}>
                    <summary>{r.Directory || r.Project}</summary>
                    <div className="archive-detail">
                      {session?.SourceArchived || r.SourceArchived ? (
                        <small>请在原客户端取消归档并同步</small>
                      ) : r.Index ? (
                        <small>仅恢复 Argus 列表中的索引</small>
                      ) : r.Archived && session && !session.Cleaned ? (
                        <small>
                          {r.LocalReason
                            ? r.LocalReason + '，仅恢复 Argus 副本'
                            : '同时恢复 Argus 和 Codex'}
                        </small>
                      ) : (
                        !r.Archived && <small>{r.Block || r.Protect || '可安全归档'}</small>
                      )}
                      <div className="archive-actions">
                        {session && (
                          <button
                            className="guide"
                            onClick={() => pickSession(session.ProjectID, r.ID)}
                          >
                            查看会话
                          </button>
                        )}
                        {r.Index && !r.SourceArchived && (
                          <button
                            disabled={busy}
                            className="guide"
                            onClick={() => void manage(r, 'restore')}
                          >
                            恢复此会话
                          </button>
                        )}
                        {r.Archived && (session?.Imported || r.Index) && (
                          <button
                            disabled={busy}
                            className="guide"
                            onClick={() => {
                              tell('')
                              remove(r)
                            }}
                          >
                            从 Argus 移除
                          </button>
                        )}
                        {r.Archived && session && !session.SourceArchived && !session.Cleaned && (
                          <button disabled={busy} className="guide" onClick={() => restore(r.ID)}>
                            恢复此会话
                          </button>
                        )}
                      </div>
                    </div>
                  </details>
                </section>
              )
            })}
          </div>
        </>
      )}
      {removal && (
        <Dialog title="从 Argus 移除" busy={busy} close={() => remove(undefined)}>
          <RemoveNotice title={removal.Title} />
          {error && <p role="alert">{error}</p>}
          <footer>
            <button data-initial-focus disabled={busy} onClick={() => remove(undefined)}>
              取消
            </button>
            <button
              className="primary"
              disabled={busy}
              onClick={() => void manage(removal, 'remove')}
            >
              确认移除
            </button>
          </footer>
        </Dialog>
      )}
      {review && (
        <Dialog
          title={removing ? '核对清理范围' : '归档会话'}
          busy={busy}
          close={() => confirm(false)}
        >
          {syncing > 0 && <p>将在 Argus 和 Codex 中同时归档 {syncing} 个会话。</p>}
          {local > 0 && <p>{local} 个会话无法同步，仅整理 Argus 本地副本。</p>}
          <p>
            {removing
              ? '仅移除下列标明清理的工作树，保留分支和会话记录。'
              : '保留全部工作区、分支和会话历史。'}
          </p>
          {scope.map((r) => (
            <p key={r.ID}>
              {r.Title} · {r.ID.slice(0, 8)} ·{' '}
              {r.Archived ? '已归档' : r.LocalReason || 'Argus 和 Codex'} ·{' '}
              {!removing || r.Protect ? '保留文件' : '清理 ' + size(r.Bytes)}
              <br />
              {r.Directory || r.Project}
            </p>
          ))}
          {error && <p role="alert">{error}</p>}
          <footer>
            <button data-initial-focus disabled={busy} onClick={() => confirm(false)}>
              返回
            </button>
            <button disabled={busy} className="primary" onClick={submit}>
              {busy
                ? '正在处理…'
                : removing
                  ? '确认归档并清理'
                  : local && !syncing
                    ? '仅归档本地副本'
                    : '确认归档'}
            </button>
          </footer>
        </Dialog>
      )}
    </SpaceSurface>
  )
}
