import { useState, useEffect } from 'react'
import { host } from '../client/projectBots.js'
import { SpaceSurface, SpaceEntry, SpaceBanner } from './SpaceSurface.js'
import { Dropdown } from './Dropdown.js'
import { RemoveNotice } from './LiveCatalog.js'
import { names, type SyncActions } from '../client/subscriptions.js'
import type { LiveProject, LiveSession } from '../client/live.js'
import { DetachedList, type NativeLink } from './NativeLinks.js'
import { Dialog } from './Controls.js'
type Outcome = {
  ID: string
  Title: string
  Scope: 'local' | 'synced' | 'failed' | 'existing'
  Message: string
  RetrySeq: number
}
const groups = {
  synced: '已同步归档',
  local: '仅在 Argus 归档',
  failed: '未归档',
  existing: '已归档工作区',
}
type Row = {
  Seq?: number
  LocalOption?: boolean
  ArchiveFailure?: string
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
  const [detached, setDetached] = useState<NativeLink[]>([])
  const [pending, setPending] = useState('')
  const [restored, setRestored] = useState<NativeLink>()
  const restoredSession = restored && sessions.find((s) => s.ID === restored.ID)
  const [removal, remove] = useState<Row>()
  const [filter, tab] = useState('all'),
    [project, choose] = useState(''),
    [search, find] = useState('')
  const [items, set] = useState<Row[]>([]),
    [selected, pick] = useState<string[]>([]),
    [clean, enable] = useState(false),
    [review, confirm] = useState(false),
    [done, result] = useState<Outcome[]>([]),
    [localIDs, setLocal] = useState<string[]>([]),
    [error, tell] = useState(''),
    [busy, lock] = useState(true)
  useEffect(() => {
    Promise.all([
      host<Row[]>('ArchivePreview')
        .then(set)
        .catch((e) => tell(String(e))),
      host<NativeLink[]>('ListDetachedNative')
        .then(setDetached)
        .catch((e) => tell(String(e))),
    ]).finally(() => lock(false))
  }, [])
  const retryable = (r: Row, reports: Outcome[]) =>
    !r.Block &&
    !r.Archived &&
    r.LocalOption &&
    reports.some((x) => x.ID === r.ID && x.Scope === 'failed' && x.RetrySeq === r.Seq)
  const retryRows = items.filter((r) => retryable(r, done))
  const scope = items.filter((r) => selected.includes(r.ID))
  const localOnly = (r: Row) => !!r.LocalReason || (!!r.LocalOption && localIDs.includes(r.ID))
  const local = scope.filter((r) => !r.Archived && localOnly(r)).length
  const syncing = scope.filter((r) => !r.Archived && !localOnly(r)).length
  const removable = scope.filter((r) => !r.Protect && !r.Block && !(r.LocalOption && localOnly(r)))
  const removing = clean && removable.length > 0
  async function submit() {
    if (!review) {
      confirm(true)
      return
    }
    lock(true)
    try {
      tell('')
      const report = await host<Outcome[]>(
        'Archive',
        scope.map((r) => ({
          ID: r.ID,
          Token: r.Token,
          LocalOnly: localOnly(r),
          Clean: removing && removable.includes(r),
        })),
      )
      const submitted = new Set(scope.map((r) => r.ID))
      const all = [...done.filter((r) => !submitted.has(r.ID)), ...report]
      result(all)
      pick([])
      confirm(false)
      setLocal([])
      const latest = await host<Row[]>('ArchivePreview')
      set(latest)
      pick(latest.filter((r) => submitted.has(r.ID) && retryable(r, all)).map((r) => r.ID))
      enable(false)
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
  const unlinked = filter === 'detached'
  const matches = (row: Row | NativeLink) =>
    (!project || project === row.Project) &&
    [
      row.Title,
      row.Project,
      'Agent' in row ? (names[row.Agent] || row.Agent) + ' ' + row.ID : row.Branch,
    ]
      .join(' ')
      .toLowerCase()
      .includes(search.toLowerCase())
  const filtered = listed.filter(matches)
  const links = detached.filter(matches)
  const available = (r: Row) => !r.Block && (!r.Archived || (clean && !r.Protect))
  const filters = [
    { id: 'all', text: '全部', match: (_: Row) => true },
    { id: 'safe', text: '可回收', match: (x: Row) => !x.Block && !x.Protect },
    { id: 'protect', text: '已保护', match: (x: Row) => !!x.Block || !!x.Protect },
    { id: 'past', text: '已归档', match: (x: Row) => x.Archived },
  ]
  const visible = unlinked ? [] : filtered.filter(filters.find((x) => x.id === filter)!.match)
  const eligible = visible.filter(available)
  const sum = (rows: Row[]) => rows.reduce((a, r) => a + r.Bytes, 0)
  const total = sum(filtered)
  const archived = filter === 'past'
  async function restoreLink(row: NativeLink) {
    lock(true)
    setPending(row.ID)
    tell('')
    setRestored(undefined)
    try {
      await host('RestoreNative', row.ID)
      setDetached((current) => current.filter((x) => x.ID !== row.ID))
      setRestored(row)
      try {
        await Promise.all([sync.reload(), host<Row[]>('ArchivePreview').then(set)])
      } catch {
        tell('关联已恢复，请刷新本地列表。')
      }
    } catch (e) {
      tell('「' + row.Title + '」未能恢复关联。' + String(e))
    } finally {
      setPending('')
      lock(false)
    }
  }
  function reset() {
    setRestored(undefined)
    pick([])
    setLocal([])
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
  const categories = (
    <div className="storage-filters">
      <b>工作区</b>
      {filters.map((f) => (
        <button
          key={f.id}
          disabled={busy}
          aria-pressed={filter === f.id}
          onClick={() => {
            reset()
            tab(f.id)
          }}
        >
          {f.text} {filtered.filter(f.match).length}
        </button>
      ))}
      <button
        disabled={busy}
        aria-pressed={unlinked}
        onClick={() => {
          reset()
          tab('detached')
        }}
      >
        已解除关联 {links.length}
      </button>
      {!unlinked && <span>总占用 {size(total)}</span>}
    </div>
  )
  return (
    <SpaceSurface
      title={unlinked ? '已解除关联' : archived ? '已归档会话' : '回收空间'}
      close={close}
      busy={busy}
    >
      <div className="space-tools">
        <Dropdown
          label="回收项目"
          heading="按项目核对"
          busy={busy || done.length > 0}
          value={project}
          options={[
            { value: '', label: '全部项目' },
            ...Array.from(new Set([...listed, ...detached].map((r) => r.Project))).map((value) => ({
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
          aria-label={unlinked ? '搜索会话或 Agent' : '搜索会话或分支'}
          placeholder={unlinked ? '搜索会话或 Agent' : '搜索会话或分支'}
          value={search}
          disabled={busy || done.length > 0}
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
              <>
                <button
                  className="guide"
                  disabled={busy}
                  onClick={() => {
                    setLocal([])
                    confirm(true)
                  }}
                >
                  重试同步（{scope.length}）
                </button>
                <button
                  className="guide"
                  disabled={busy}
                  onClick={() => {
                    setLocal([...selected])
                    confirm(true)
                  }}
                >
                  仅在 Argus 归档（{scope.length}）
                </button>
              </>
            )}
            <button className="primary" disabled={busy} onClick={close}>
              {retryRows.length ? '取消' : '完成'}
            </button>
          </SpaceBanner>
          {(Object.keys(groups) as Outcome['Scope'][]).map((group) => {
            const rows = done.filter((r) => r.Scope === group)
            if (!rows.length) return null
            return (
              <section key={group} className="archive-result-group">
                <h3>
                  {groups[group]} · {rows.length}
                </h3>
                {rows.map((r) => (
                  <p key={r.ID}>
                    {retryRows.some((x) => x.ID === r.ID) && (
                      <input
                        aria-label={'重新处理 · ' + r.Title}
                        type="checkbox"
                        disabled={busy}
                        checked={selected.includes(r.ID)}
                        onChange={(e) =>
                          pick(
                            e.target.checked
                              ? [...selected, r.ID]
                              : selected.filter((id) => id !== r.ID),
                          )
                        }
                      />
                    )}
                    {r.Title} · {r.ID.slice(0, 8)} · {r.Message}
                  </p>
                ))}
              </section>
            )
          })}
        </>
      ) : unlinked ? (
        <>
          <SpaceBanner
            title={restored ? <span role="status">已恢复会话关联</span> : '恢复会话关联'}
            detail={
              restored ? (
                <span className="restored-title">{restored.Title}</span>
              ) : (
                '核对原端历史后，会话将重新显示在项目列表中。本地消息会保留。'
              )
            }
          >
            {restoredSession && (
              <button
                className="primary"
                disabled={busy}
                onClick={() => pickSession(restoredSession.ProjectID, restoredSession.ID)}
              >
                查看会话
              </button>
            )}
          </SpaceBanner>
          {categories}
          <DetachedList
            rows={links}
            busy={busy}
            pending={pending}
            empty={!detached.length}
            restore={restoreLink}
          />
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
          {categories}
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
          {local > 0 && <p>{local} 个会话仅在 Argus 归档，不向原端写入。</p>}
          <p>
            {removing
              ? '仅移除下列标明清理的工作树，保留分支和会话记录。'
              : '保留全部工作区、分支和会话历史。'}
          </p>
          {scope.map((r) => (
            <p key={r.ID}>
              {r.Title} · {r.ID.slice(0, 8)} ·{' '}
              {r.Archived
                ? '已归档'
                : r.LocalReason || (localOnly(r) ? '仅在 Argus 归档' : 'Argus 和 Codex')}{' '}
              · {!removing || !removable.includes(r) ? '保留文件' : '清理 ' + size(r.Bytes)}
              {r.LocalOption && !done.length && (
                <>
                  <br />
                  <label>
                    <input
                      type="checkbox"
                      disabled={busy}
                      checked={localOnly(r)}
                      onChange={(e) =>
                        setLocal(
                          e.target.checked
                            ? [...localIDs, r.ID]
                            : localIDs.filter((id) => id !== r.ID),
                        )
                      }
                    />{' '}
                    仅在 Argus 归档，保留工作树
                  </label>
                  <br />
                  {r.ArchiveFailure || '原会话暂不可用。'}
                </>
              )}
              <br />
              {r.Directory || r.Project}
              {!!done.length && r.ArchiveFailure && (
                <>
                  <br />
                  {r.ArchiveFailure}
                </>
              )}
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
                    ? '确认仅在 Argus 归档'
                    : '确认归档'}
            </button>
          </footer>
        </Dialog>
      )}
    </SpaceSurface>
  )
}
