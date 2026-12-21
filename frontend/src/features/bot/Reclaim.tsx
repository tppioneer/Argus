import { useState, useRef, useEffect, type ReactNode } from 'react'
import {
  PlayCircle,
  Archive,
  ArrowLeft,
  ArrowRight,
  ArchiveRestore,
  Check,
  ChevronRight,
  GitBranch,
  GitMerge,
  GitCommitHorizontal,
  GitPullRequest,
  ShieldCheck,
  LockKeyhole,
  HardDrive,
  FolderGit2,
  FileCode2,
  ListChecks,
  Search,
  CircleCheck,
  FilePenLine,
  X,
} from 'lucide-react'
import {
  keepReason,
  applyCleanup,
  type WorktreeSnapshot,
  type CleanupResult,
  type KeepReason,
} from './reclaimRules'

import { ProjectIcon } from '../../components/shell/kit'

export interface RecoveryRow extends WorktreeSnapshot {
  title: string
  project: string
  projectDir: string
  model: { name: string; icon: string }
  childAgent: { name: string }
  info: {
    prompt: string
    answer?: string
    hash?: string
    source?: string
    test?: string
    n?: number
    add: number
    del: number
    more: number
  }
}
export interface RecoveryState<T extends RecoveryRow = RecoveryRow> {
  rows: T[]
  report: (CleanupResult<T> & { count: number; only?: boolean }) | null
  restored: string | null
}
export type RecoveryPage = 'batch' | 'batch-space' | 'batch-archive' | 'batch-reclaimed'
type Navigate = (page: RecoveryPage) => void
type Execute = (ids: string[], only: boolean) => void
interface RecoveryProps<T extends RecoveryRow> {
  state: RecoveryState<T>
  update: (state: RecoveryState<T>) => void
  go: Navigate
  page: string
  title?: string
  preference?: ReactNode
  resume?: ((row: T) => void) | null
}
const size = (mb: number) => (mb / 1000).toFixed(1) + ' GB'
const sum = (rows: RecoveryRow[]) => rows.reduce((n, r) => n + r.sizeMB, 0)
const img = (row: RecoveryRow, n = 18) => (
  <img width={n} height={n} src={row.model.icon} alt={row.model.name} />
)
const ready = <T extends RecoveryRow>(rows: T[]) => rows.filter((r) => !keepReason(r, rows))
// An inactive session can be hidden while its protected worktree stays intact.
function archiveOnlyAllowed(row: RecoveryRow, rows: RecoveryRow[]) {
  const reason = keepReason(row, rows)
  return (
    row.status === 'done' &&
    !row.archived &&
    (!reason || ['changes', 'unmerged', 'shared', 'primary'].includes(reason))
  )
}
const results = ['batch-reclaimed', 'batch-archive']
export const recoveryPages = ['batch-space', ...results]

function FolderArt({ success = false }) {
  const id = success ? 'complete' : 'storage'
  const fill = (name: string) => 'url(#' + id + name + ')'
  return (
    <svg className="rc-folder" viewBox="0 0 180 148" aria-hidden="true">
      <defs>
        <linearGradient id={id + 'back'} x1="0" x2="0.46" y1="0" y2="1">
          <stop stopColor="#63bcff" />
          <stop offset=".6" stopColor="#207ff2" />
          <stop offset="1" stopColor="#2f67e9" />
        </linearGradient>
        <linearGradient id={id + 'paper'} x1="0" y1="0" x2="0.45" y2="1">
          <stop stopColor="white" />
          <stop stopColor="#d7ecff" offset=".8" />
        </linearGradient>
        <linearGradient id={id + 'front'} x1=".15" y1="0" x2=".45" y2="1">
          <stop stopColor="#90d7ff" />
          <stop offset=".46" stopColor="#44aaff" />
          <stop offset="1" stopColor="#1e81ff" />
        </linearGradient>
        <linearGradient id={id + 'green'} x1=".12" x2=".65" y1="0" y2="1">
          <stop stopColor="#63edad" />
          <stop offset="1" stopColor="#0ab477" />
        </linearGradient>
        <filter id={id + 'blur'} x="-60%" y="-120%" width="220%" height="340%">
          <feGaussianBlur stdDeviation="6" />
        </filter>
      </defs>
      <ellipse cx="89" cy="120" rx="60" ry="8" fill="#256ae5" opacity=".21" filter={fill('blur')} />
      <g transform="rotate(-7 86 80)">
        <path
          d="M23 43Q23 32 35 32H66Q73 32 78 39L83 44H135Q146 44 146 55V108Q146 120 133 120H37Q23 120 23 107Z"
          fill={fill('back')}
        />
        <rect
          x="39"
          y="39"
          rx="8"
          width="92"
          height="64"
          transform="rotate(13 90 57)"
          fill="#c3dcff"
        />
        <rect
          x="35"
          y="41"
          rx="7"
          width="100"
          height="59"
          transform="rotate(5 90 57)"
          fill={fill('paper')}
        />
        <path
          d="M18 63Q17 53 29 53H141Q154 53 152 65L146 110Q145 122 133 122H38Q26 122 25 110Z"
          fill={fill('front')}
          stroke="#effaff"
          strokeWidth=".9"
        />
        <path
          d="M20 66Q19 55 30 55H140Q152 55 150 65"
          fill="none"
          stroke="white"
          strokeOpacity=".46"
          strokeWidth="1.5"
        />
        <g fill="none" stroke="white" strokeOpacity=".94" strokeWidth="4" strokeLinecap="round">
          <path d="M75 74V98M76 92C85 86 96 91 96 80" />
          <circle cx="96" cy="74" r="5" />
          <circle cx="75" cy="102" r="5" />
        </g>
      </g>
      {[
        [29, 22, 9],
        [9, 79, 5],
        [149, 20, 11],
        [167, 38, 5],
      ].map(([x, y, d], i) => (
        <path
          key={i}
          transform={'translate(' + x + ' ' + y + ') scale(' + d / 10 + ')'}
          d="M0 -11Q1 -1 10 0Q1 1 0 11Q-1 1 -10 0Q-1 -1 0 -11"
          fill={i % 2 ? '#94caff' : '#509aff'}
        />
      ))}
      {success && (
        <g>
          <circle cx="139" cy="108" r="24" fill="#00966f" opacity=".23" filter={fill('blur')} />
          <circle cx="139" cy="105" r="23" stroke="white" strokeWidth="3.5" fill={fill('green')} />
          <path
            d="M128 105L136 113L150 97"
            stroke="white"
            strokeWidth="5"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      )}
    </svg>
  )
}
const reasons = {
  cleaned: '已清理',
  changes: '有未提交改动',
  unmerged: '分支未合并',
  running: 'Agent 运行中',
  pending: '等待执行',
  untracked: '有未跟踪文件',
  ignored: '有本地文件',
  unknown: '状态待核实',
  primary: '主工作区',
  shared: '多个会话共用',
  external: '外部工作区',
  locked: '已锁定',
}
function Condition({ reason }: { reason: KeepReason }) {
  if (reason === 'running')
    return (
      <span className="rc-condition moving">
        <PlayCircle size={15} />
        {reasons[reason]}
      </span>
    )
  const Icon =
    reason === 'changes'
      ? FilePenLine
      : reason === 'unmerged'
        ? GitPullRequest
        : reason
          ? LockKeyhole
          : GitMerge
  return (
    <span className={'rc-condition ' + (reason ? 'pending' : 'ok')}>
      <Icon size={15} />
      {reason ? reasons[reason] : '已合并'}
    </span>
  )
}
function Heading({
  go,
  page,
  archived,
  title,
  rows,
  preference,
}: {
  go: Navigate
  page: string
  archived: number
  title: string
  rows: RecoveryRow[]
  preference: ReactNode
}) {
  const projects = [...new Set(rows.map((r) => r.project).filter(Boolean))]
  const archive = page === 'batch-archive'
  return (
    <div className="topbar b-top rc-top">
      <button onClick={() => go('batch')}>我的 Bot</button>
      <ChevronRight size={14} />
      <button onClick={() => go('batch')}>{title}</button>
      <ChevronRight size={14} />
      <strong>{archive ? '已归档会话' : '回收空间'}</strong>
      <i />
      <label>
        {projects.length ? (
          <>
            <FolderGit2 size={15} />
            {projects.join(' · ')}
          </>
        ) : (
          <>
            <ProjectIcon icon={0} />
            Orbit Web
          </>
        )}
      </label>
      <div className="push" />
      {preference}
      <i />
      {archive ? (
        <button className="b-sub" onClick={() => go('batch-space')}>
          <ArrowLeft size={15} />
          回收空间
        </button>
      ) : (
        <button className="b-sub" onClick={() => go('batch-archive')}>
          <Archive size={15} />
          已归档会话{archived > 0 ? ' · ' + archived : ''}
        </button>
      )}
    </div>
  )
}
function CheckBox({
  on,
  disabled = false,
  partial = false,
}: {
  on: boolean
  disabled?: boolean
  partial?: boolean
}) {
  const Mark = partial
    ? ({ size }: { size: number }) => (
        <span style={{ width: size - 4, height: 2, borderRadius: 1, background: 'white' }} />
      )
    : Check
  return (
    <span className={'rc-check' + (on ? ' checked' : '') + (disabled ? ' keep' : '')}>
      {on ? <Mark size={12} /> : disabled ? <LockKeyhole size={14} /> : null}
    </span>
  )
}
function selectionKey(rows: RecoveryRow[]) {
  return JSON.stringify(
    rows.map((r) => [
      r.id,
      r.path,
      r.branch,
      r.project,
      r.title,
      r.sizeMB,
      r.archived,
      r.info?.hash,
    ]),
  )
}
function ConfirmSpace({
  rows,
  targets,
  close,
  execute,
}: {
  rows: RecoveryRow[]
  targets: RecoveryRow[]
  close: () => void
  execute: Execute
}) {
  const box = useRef<HTMLDialogElement>(null)
  const latest = ready(rows).filter((r) => targets.some((t) => t.id === r.id))
  const held = rows.filter((r) => !r.cleaned && keepReason(r, rows))
  const archived = targets.filter((row) => !row.archived).length
  const changed = selectionKey(latest) !== selectionKey(targets)
  useEffect(() => {
    const el = box.current
    if (!el) return
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={box}
      className="rc-popup rc-confirm"
      aria-labelledby="rc-heading"
      onCancel={close}
      onClick={(e) => {
        if (e.target === box.current) close()
      }}
    >
      <div className="rc-confirm-inner">
        <div className="rc-subtitle">
          <HardDrive size={16} />
          核对清理范围
          <div className="push" />
          <button onClick={close} aria-label="关闭回收确认">
            <X size={16} />
          </button>
        </div>
        <h2 id="rc-heading">清理这 {targets.length} 个工作区？</h2>
        <p>
          {archived ? '将归档 ' + archived + ' 个会话，' : ''}预计释放 <b>{size(sum(targets))}</b>
          。对话记录、Git 分支和提交都会保留。
        </p>
        <div className="rc-targets">
          {[...new Set(targets.map((r) => r.project))].map((project, i) => {
            const subset = targets.filter((r) => r.project === project)
            return (
              <div className="rc-project" key={project || i}>
                <div className="rc-project-heading">
                  <ProjectIcon
                    icon={project === 'Nova API' ? 1 : project === 'Atlas Docs' ? 2 : 0}
                  />
                  <strong>{project || '本地项目'}</strong>
                  <div className="push" />
                  {size(sum(subset))}
                </div>
                {subset.map((r) => (
                  <div key={r.id} className="rc-scope-row" title={r.path}>
                    <span>{r.id}</span>
                    <b>{r.title}</b>
                    <div className="push" />
                    <GitBranch size={14} />
                    {r.branch}
                  </div>
                ))}
              </div>
            )
          })}
        </div>
        <div className={'rc-safe' + (changed ? ' rc-stale' : '')}>
          <ShieldCheck size={18} />
          <span>
            {changed
              ? '工作区状态已变化，请返回清单重新选择。'
              : held.length
                ? '已排除 ' + held.length + ' 个受保护的工作区。回收前将再次核对状态。'
                : '回收前将再次核对工作区状态。'}
          </span>
        </div>
        <div className="rc-popbuttons">
          <button className="b-sub" onClick={close}>
            返回清单
          </button>
          <button
            className="primary"
            disabled={changed}
            onClick={() => {
              if (!changed)
                execute(
                  latest.map((r) => r.id),
                  false,
                )
            }}
          >
            {archived ? '确认归档并清理' : '确认清理'}
          </button>
        </div>
      </div>
    </dialog>
  )
}
function Scan({ rows, execute }: { rows: RecoveryRow[]; execute: Execute }) {
  const eligible = ready(rows)
  const [ids, select] = useState(() => eligible.map((r) => r.id))
  const [filter, setFilter] = useState('all')
  const [clean, setClean] = useState(false)
  const [inspect, view] = useState<RecoveryRow | null>(null)
  const [review, check] = useState<RecoveryRow[] | null>(null)
  useEffect(() => {
    function esc(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        view(null)
      }
    }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [])
  const current = rows.filter((r) => !r.cleaned)
  const chosen = filter === 'guard' ? [] : eligible.filter((r) => ids.includes(r.id))
  useEffect(() => {
    if (!chosen.length) setClean(false)
  }, [chosen.length])
  const only = !clean || !chosen.length
  const protectedRows = current.filter((r) => keepReason(r, rows))
  const visible = filter === 'all' ? current : filter === 'safe' ? eligible : protectedRows
  const locked = inspect && keepReason(inspect, rows)
  const details: Partial<Record<NonNullable<KeepReason>, string>> = {
    changes: '以下 ' + inspect?.changes + ' 个文件尚未提交。回收时会自动跳过整个工作区。',
    running: 'Agent 仍在使用这个工作区。任务结束后可以重新检查。',
    unmerged: '此分支尚未合并到 main。合并完成后可以重新检查。',
  }
  const max = Math.max(...current.map((r) => r.sizeMB), 1)
  const unarchived = chosen.filter((r) => !r.archived).length
  const toggle = (id: string) =>
    select(ids.includes(id) ? ids.filter((v) => v !== id) : [...ids, id])
  return (
    <main className="rc-page">
      <section className="rc-hero">
        <FolderArt />
        <div className="rc-summary">
          <div>
            {only ? '待归档' : '预计释放'}{' '}
            <strong>{only ? unarchived : (sum(chosen) / 1000).toFixed(1)}</strong>
            <b>{only ? '个会话' : 'GB'}</b>
          </div>
          <p>
            {only
              ? filter === 'guard'
                ? '工作区受保护，不能清理。可在详情中归档已结束的会话。'
                : !chosen.length
                  ? '请先选择会话。未选中的工作区不会清理。'
                  : unarchived
                    ? '保留工作区和本地文件，不释放磁盘空间。'
                    : '所选会话已归档，可勾选清理工作区。'
              : chosen.length
                ? (unarchived ? '归档 ' + unarchived + ' 个会话，' : '') +
                  '清理 ' +
                  chosen.length +
                  ' 个工作区。' +
                  (protectedRows.length
                    ? '已排除 ' + protectedRows.length + ' 个受保护的工作区。'
                    : '')
                : filter === 'guard'
                  ? '这些工作区不会被归档或清理。'
                  : '当前没有选中可清理的工作区。'}
          </p>
        </div>
        <div className="push" />
        <div className="rc-actions">
          <label className="rc-clean-option">
            <input
              type="checkbox"
              checked={!only}
              disabled={!chosen.length}
              onChange={(e) => setClean(e.target.checked)}
            />
            同时清理工作区
          </label>
          <div className="rc-action">
            <button
              disabled={only ? !unarchived : !chosen.length}
              onClick={() =>
                only
                  ? execute(
                      chosen.map((r) => r.id),
                      true,
                    )
                  : check(chosen)
              }
            >
              {only ? <Archive size={17} /> : <ListChecks size={17} />}
              {only ? '仅归档' : '核对清理范围'}
            </button>
          </div>
        </div>
      </section>
      <div className="rc-toolbar">
        <h2>工作区</h2>
        <div className="b-filter">
          {(
            [
              ['all', '全部', current],
              ['safe', '可回收', eligible],
              ['guard', '已保护', protectedRows],
            ] as const
          ).map(([id, title, list]) => (
            <button
              key={id}
              className={filter === id ? 'is-active' : ''}
              onClick={() => setFilter(id)}
            >
              {title}
              <span>{list.length}</span>
            </button>
          ))}
        </div>
        <div className="push" />
        <HardDrive size={16} />
        共占用 {size(sum(current))}
      </div>
      <section className="rc-table">
        <div className="rc-line rc-column">
          <button
            disabled={filter === 'guard' || !eligible.length}
            aria-label="全选可回收工作区"
            onClick={() =>
              select(chosen.length === eligible.length ? [] : eligible.map((r) => r.id))
            }
          >
            <CheckBox
              on={filter !== 'guard' && chosen.length > 0}
              partial={chosen.length !== eligible.length}
            />
          </button>
          <span>会话</span>
          <span>项目与分支</span>
          <span>占用空间</span>
          <span>状态</span>
          <span />
        </div>
        {visible.map((row) => {
          const reason = keepReason(row, rows),
            selected = ids.includes(row.id) && !reason
          return (
            <div className={'rc-line rc-datarow' + (reason ? ' protected' : '')} key={row.id}>
              <button
                role="checkbox"
                aria-checked={selected}
                disabled={!!reason}
                aria-label={row.id}
                onClick={() => toggle(row.id)}
              >
                <CheckBox on={selected} disabled={!!reason} />
              </button>
              <button className="rc-topic" onClick={() => (reason ? view(row) : toggle(row.id))}>
                {img(row)}
                <span>{row.id}</span>
                <strong>{row.title}</strong>
              </button>
              <div title={row.path}>
                {row.project && <small className="tour-project">{row.project}</small>}
                <span className="rc-ref">
                  <GitBranch size={15} />
                  {row.branch}
                </span>
              </div>
              <div className="rc-size">
                <span>
                  <i style={{ width: (row.sizeMB / max) * 100 + '%' }} />
                </span>
                {size(row.sizeMB)}
              </div>
              <Condition reason={reason} />
              <button className="rc-show" aria-label={'查看 ' + row.id} onClick={() => view(row)}>
                <ChevronRight size={15} />
              </button>
            </div>
          )
        })}
        {!visible.length && <div className="rc-empty">没有符合条件的工作区</div>}
      </section>
      <div className="rc-note">
        <ShieldCheck size={16} />
        {only
          ? '归档后可以从「已归档会话」恢复。'
          : '仅清理已合并且没有本地改动的空闲工作区。对话记录、Git 分支和提交都会保留。'}
      </div>
      {review && (
        <ConfirmSpace rows={rows} targets={review} close={() => check(null)} execute={execute} />
      )}
      {inspect && (
        <div className="rc-overlay" onClick={() => view(null)}>
          <div
            className="rc-popup"
            role="dialog"
            aria-label="工作区详情"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="rc-subtitle">
              <span>{inspect.id}</span>
              <div className="push" />
              <button aria-label="关闭详情" onClick={() => view(null)}>
                <X size={16} />
              </button>
            </div>
            <h2>{inspect.title}</h2>
            <div className="rc-location">
              <FolderGit2 size={17} />
              {inspect.path}
            </div>
            <div className="rc-reason">
              <Condition reason={locked} />
              <p>
                {locked
                  ? (details[locked] ?? '这个工作区已受保护，将跳过清理。')
                  : '已合并到 main，没有待提交的改动。移除工作区后会保留分支和提交。'}
              </p>
            </div>
            {locked === 'changes' && (
              <div className="rc-pfiles">
                {['src/export/csv.ts', 'tests/export/csv.test.ts'].map((f) => (
                  <div key={f}>
                    <FileCode2 size={16} />
                    {f}
                    <span>已修改</span>
                  </div>
                ))}
              </div>
            )}
            {locked && archiveOnlyAllowed(inspect, rows) && (
              <div className="rc-popbuttons">
                <label className="rc-clean-option">
                  <input type="checkbox" disabled />
                  不能清理，保留文件
                </label>
                <button className="primary" onClick={() => execute([inspect.id], true)}>
                  仅归档此会话
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  )
}

function Receipt({
  report,
  rows,
  go,
}: {
  report: NonNullable<RecoveryState['report']>
  rows: RecoveryRow[]
  go: Navigate
}) {
  const preserved = rows.filter((r) => !r.cleaned && !!keepReason(r, rows))
  const count = report.cleanedIds.length
  return (
    <main className="rc-receipt">
      <div className="rc-cheer">
        <FolderArt success />
        <h1>
          {report.only ? '已归档 ' + report.count + ' 个会话' : '已释放 ' + size(report.freedMB)}
        </h1>
        <p>
          {report.only
            ? '所有工作区和本地文件均已保留。'
            : (report.count ? '已归档 ' + report.count + ' 个会话，' : '') +
              '清理了 ' +
              count +
              ' 个工作区。分支和提交均已保留。'}
        </p>
        <div>
          <button className="primary" onClick={() => go('batch-archive')}>
            <Archive size={16} />
            查看已归档会话
          </button>
          <button className="b-sub" onClick={() => go('batch')}>
            返回 Bot
          </button>
        </div>
      </div>
      {!report.only && preserved.length > 0 && (
        <div className="rc-kept">
          <div className="rc-heading">
            <ShieldCheck size={18} />
            <h2>已保护的工作区</h2>
            <em>{preserved.length}</em>
            <div className="push" />
            <small>保留 {size(sum(preserved))}</small>
          </div>
          <div className="rc-keepbox">
            {preserved.map((r) => (
              <div key={r.id}>
                <div className="rc-topic">
                  {img(r)}
                  {r.project && <small>{r.project}</small>}
                  <span>{r.id}</span>
                  <strong>{r.title}</strong>
                </div>
                <Condition reason={keepReason(r, rows)} />
                <span>{size(r.sizeMB)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </main>
  )
}
function ArchivePane<T extends RecoveryRow>({
  rows,
  restore,
  restored,
  go,
  resume,
}: {
  rows: T[]
  restore: (id: string) => void
  restored: string | null
  go: Navigate
  resume: RecoveryProps<T>['resume']
}) {
  const archive = rows.filter((r) => r.archived)
  const [selected, choose] = useState<string | null>(null)
  const [q, search] = useState('')
  const filtered = archive.filter((r) =>
    [r.id, r.title, r.branch, r.project, r.projectDir]
      .join(' ')
      .toLowerCase()
      .includes(q.trim().toLowerCase()),
  )
  const focus = selected || restored
  const r =
    filtered.find((row) => row.id === focus) ||
    (!q && restored && focus === restored && rows.find((r) => r.id === restored)) ||
    filtered[0]
  const info = r && r.info,
    revived = r && !r.archived
  return (
    <div className="rc-history">
      <section className="rc-sessions">
        <div className="rc-heading">
          <h2>已归档</h2>
          <em>{archive.length}</em>
        </div>
        <label>
          <Search size={16} />
          <input
            type="search"
            value={q}
            onChange={(e) => search(e.target.value)}
            placeholder="搜索会话或分支"
          />
        </label>
        <div className="rc-history-list">
          {filtered.map((row) => (
            <button
              key={row.id}
              className={r?.id === row.id ? 'active' : ''}
              onClick={() => choose(row.id)}
            >
              <div>
                {img(row, 17)}
                {row.id}
                {row.project && ' · ' + row.project}
                <time>刚刚</time>
              </div>
              <strong>{row.title}</strong>
              <small>
                <GitBranch size={13} />
                {row.branch}
              </small>
            </button>
          ))}
          {!filtered.length && (
            <div className="rc-empty">{q ? '没有匹配的会话' : '暂无已归档会话'}</div>
          )}
        </div>
      </section>
      {r ? (
        <div className="rc-reader">
          <div className="rc-reader-title">
            <strong>{r.title}</strong>
            <div className="push" />
            <em>
              {revived ? <CircleCheck size={14} /> : <Archive size={14} />}
              {revived ? '已恢复' : '已归档'}
            </em>
          </div>
          <div className="rc-meta">
            {r.project && (
              <>
                <FolderGit2 size={14} />
                {r.project}
                <i />
              </>
            )}
            <span>{r.id}</span>
            <i />
            <GitBranch size={14} />
            {r.branch}
            <i />
            <GitMerge size={14} />
            已合并到 main
          </div>
          <div className="rc-chat">
            <div className="rc-message">{info.prompt}</div>
            <div className="rc-author">
              {img(r, 22)}
              <strong>{r.childAgent.name}</strong>
              <span>{r.model.name}</span>
            </div>
            <p>{info.answer}</p>
            {info.source && (
              <>
                <div className="rc-commit">
                  <div>
                    <GitCommitHorizontal size={17} />
                    <b>提交 {info.hash}</b>
                    <div className="push" />2 个文件
                  </div>
                  {(
                    [
                      [info.source, info.add, info.del],
                      [info.test, info.more, 0],
                    ] as const
                  ).map(([file, a, d]) => (
                    <div key={file}>
                      <FileCode2 size={16} />
                      {file}
                      <div className="push" />
                      <span>+{a}</span>
                      {d > 0 && <em>−{d}</em>}
                    </div>
                  ))}
                </div>
                <div className="rc-tests">
                  <CircleCheck size={16} />
                  {info.n} / {info.n} 项测试通过
                </div>
              </>
            )}
          </div>
          <div className={'rc-restore' + (revived ? ' revived' : '')}>
            <div className="rc-restore-icon">
              {revived ? <CircleCheck size={21} /> : <FolderGit2 size={21} />}
            </div>
            <div>
              <strong>
                {revived
                  ? '已恢复 ' + r.id + ' 的工作区'
                  : r.cleaned
                    ? 'Worktree 已清理'
                    : 'Worktree 已保留'}
              </strong>
              <small>
                {revived
                  ? info.hash
                    ? '上次停在提交 ' + info.hash + '，历史消息已保留。'
                    : '工作区已就绪，历史消息已保留。'
                  : r.cleaned
                    ? '恢复时将从 ' + r.branch + ' 重新创建工作区。'
                    : '可直接使用原工作区继续。'}
              </small>
            </div>
            <div className="push" />
            {revived ? (
              <>
                <button className="rc-see-folder" onClick={() => go('batch-space')}>
                  查看工作区
                </button>
                {resume && (
                  <button className="primary" onClick={() => resume(r)}>
                    继续原会话
                    <ArrowRight size={15} />
                  </button>
                )}
              </>
            ) : (
              <button
                className="primary"
                onClick={() => {
                  search('')
                  choose(r.id)
                  restore(r.id)
                }}
              >
                <ArchiveRestore size={16} />
                恢复会话
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="rc-placeholder">
          <Archive size={40} />
          <strong>{q ? '没有匹配的会话' : '暂无已归档会话'}</strong>
          <button className="b-sub" onClick={() => go('batch-space')}>
            查看工作区
          </button>
        </div>
      )}
    </div>
  )
}
export function initialState<T extends RecoveryRow>(rows: T[], page: string): RecoveryState<T> {
  const after = results.includes(page)
  const report = after
    ? applyCleanup(
        rows,
        ready(rows).map((r) => r.id),
      )
    : null
  return {
    rows: report?.rows ?? rows,
    report: report && { ...report, count: report.cleanedIds.length },
    restored: null,
  }
}
export default function Reclaim<T extends RecoveryRow>({
  state,
  update,
  page,
  go,
  title = 'v2.8 缺陷修复',
  preference = null,
  resume = null,
}: RecoveryProps<T>) {
  const { rows, report, restored } = state
  const archived = rows.filter((r) => r.archived).length
  function execute(ids: string[], only: boolean) {
    const valid = rows.filter(
      (r) => ids.includes(r.id) && (only ? archiveOnlyAllowed(r, rows) : !keepReason(r, rows)),
    )
    const count = valid.filter((r) => !r.archived).length
    const effect = only
      ? {
          rows: rows.map((r) => (valid.includes(r) ? { ...r, archived: true } : r)),
          freedMB: 0,
          cleanedIds: [],
          skippedIds: [],
        }
      : applyCleanup(rows, ids)
    if (only ? !count : !effect.cleanedIds.length) return
    update({ rows: effect.rows, report: { ...effect, count, only }, restored: null })
    go('batch-reclaimed')
  }
  function restore(id: string) {
    update({
      rows: rows.map((r) =>
        r.id === id && r.archived ? { ...r, cleaned: false, archived: false } : r,
      ),
      report: null,
      restored: id,
    })
  }
  return (
    <>
      <Heading {...{ go, page, archived, title, rows, preference }} />
      {page === 'batch-archive' ? (
        <ArchivePane {...{ rows, restore, restored, go, resume }} />
      ) : page === 'batch-reclaimed' && report ? (
        <Receipt {...{ rows, report, go }} />
      ) : (
        <Scan {...{ rows, execute }} />
      )}
    </>
  )
}
