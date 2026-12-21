import { useState } from 'react'
import { Archive, CircleCheck, GitBranch, HardDrive, ShieldCheck } from 'lucide-react'
import { agentName } from '../client/agents.js'
import { archiveReason, cleanupReason } from '../client/space.js'
import type { CleanupTarget, Session, Snapshot } from '../contracts/argus.js'
import { Dialog } from './Controls.js'
import { Dropdown } from './Dropdown.js'
import type { Navigation } from './useNavigation.js'
import './space.css'

function reviewRows(chosen: Session[], state: Snapshot) {
  return chosen.map((s) => {
    const reason = cleanupReason(s, state)
    const workspace = s.workspace
    let target: CleanupTarget | undefined
    if (workspace && !reason) {
      const { path, branch, baseRevision } = workspace
      target = { sessionId: s.id, path, branch, baseRevision }
    }
    return {
      id: s.id,
      title: s.title,
      agent: agentName(s.agentId),
      branch: workspace?.branch,
      reason,
      target,
    }
  })
}

export function Space({ nav }: { nav: Navigation }) {
  const { state, disabled } = nav
  const [project, setProject] = useState(nav.project?.id ?? '')
  const [past, show] = useState(false)
  const [clean, select] = useState(false)
  const [ids, setIds] = useState<string[]>([])
  const [message, note] = useState('')
  const [review, setReview] = useState<ReturnType<typeof reviewRows>>()
  const current = state.projects.find((p) => p.id === project)
  const items = state.sessions.filter(
    (s) => s.projectId === project && !s.history && !!s.archived === past,
  )
  const available = items.filter((s) => !archiveReason(s))
  const chosen = available.filter((s) => ids.includes(s.id))
  const rows = review ?? reviewRows(chosen, state)
  const targets = rows.flatMap((row) => (row.target ? [row.target] : []))
  const cleanup = clean && targets.length > 0
  const keep = rows.length - targets.length
  function pick(next: string[]) {
    setIds(next)
    note('')
  }
  function reset() {
    setIds([])
    note('')
    select(false)
    setReview(undefined)
  }
  function finish(text: string) {
    reset()
    note(text)
  }

  if (review) {
    const back = () => setReview(undefined)
    return (
      <Dialog title="核对回收范围" close={nav.close} busy={nav.busy}>
        <section className="space-review">
          <h3>清理这 {targets.length} 个模拟工作区？</h3>
          <p>将归档 {rows.length} 个会话，保留对话和变更记录。不会删除本地文件。</p>
          <div className="space-group">
            <strong>
              <HardDrive size={16} />
              {current?.name}
              <small>{targets.length} 个可清理</small>
            </strong>
            <ul aria-label="回收清单">
              {rows.map((row) => (
                <li key={row.id}>
                  <span>
                    <b>{row.title}</b>
                    <small>
                      {row.agent} · {row.id}
                    </small>
                  </span>
                  <span>
                    <span className="space-branch">
                      <GitBranch size={14} />
                      {row.branch ?? current?.branch}
                    </span>
                    <small className={row.target ? 'space-clear' : undefined}>
                      {row.target ? '将清理' : '仅归档 · ' + row.reason}
                    </small>
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <p>
            <ShieldCheck size={17} />
            {keep ? '已排除 ' + keep + ' 个受保护的工作区。' : ''}清理前将再次核对分支和改动。
          </p>
        </section>
        <footer>
          <button autoFocus disabled={nav.busy} onClick={back}>
            返回清单
          </button>
          <button
            className="primary"
            disabled={disabled}
            onClick={() =>
              nav.manageSpace(
                project,
                rows.map((r) => r.id),
                { action: 'cleanup', targets },
                finish,
              )
            }
          >
            确认回收
          </button>
        </footer>
      </Dialog>
    )
  }
  return (
    <Dialog title="归档与回收" close={nav.close} busy={nav.busy}>
      <div className="space-tools">
        <Dropdown
          label="回收项目"
          heading="按项目核对"
          options={state.projects.map((p) => ({ label: p.name, value: p.id, description: p.path }))}
          value={project}
          busy={disabled}
          select={(id) => {
            reset()
            setProject(id)
          }}
        />
        <button
          onClick={() => {
            reset()
            show(!past)
          }}
        >
          {past ? '返回项目' : '已归档会话'}
        </button>
      </div>
      <section className="space-summary">
        {message ? (
          <>
            <CircleCheck size={22} />
            <div>
              <strong className="space-outcome" role="status">
                {message}
              </strong>
              <small>
                {past ? '会话已回到项目列表。' : '可在「已归档会话」中恢复对话和变更记录。'}
              </small>
            </div>
          </>
        ) : (
          <>
            {past ? <Archive size={22} /> : <HardDrive size={22} />}
            <div>
              <strong>
                {past ? '恢复归档会话' : cleanup ? '归档并清理' : '仅归档'} · {chosen.length} 个会话
              </strong>
              <small>
                {past
                  ? '恢复消息和结果，不恢复已清理的工作文件。'
                  : clean
                    ? '可清理 ' +
                      targets.length +
                      ' 个模拟工作区 · 保留 ' +
                      keep +
                      ' 个 · 清理前可核对'
                    : '只从项目列表收起，保留工作区和所有记录。'}
              </small>
            </div>
          </>
        )}
      </section>
      {!!available.length && (
        <label className="select-all">
          <input
            type="checkbox"
            disabled={disabled}
            checked={chosen.length === available.length}
            onChange={(e) => pick(e.target.checked ? available.map((s) => s.id) : [])}
          />
          全选可用会话
        </label>
      )}
      <div className="space-list">
        {!items.length && <p>{past ? '还没有已归档会话。' : '暂无项目会话。'}</p>}
        {items.map((s) => (
          <label key={s.id}>
            <input
              type="checkbox"
              checked={!archiveReason(s) && ids.includes(s.id)}
              disabled={!!archiveReason(s) || disabled}
              onChange={(e) =>
                pick(e.target.checked ? [...ids, s.id] : ids.filter((v) => v !== s.id))
              }
            />
            <span>
              <strong>{s.title}</strong>
              <small>
                {agentName(s.agentId)} · {s.id} ·{' '}
                {s.workspace?.branch ?? (s.reclaimed ? '已清理' : '项目目录')}
              </small>
            </span>
            <small>
              {past
                ? s.reclaimed
                  ? '恢复时新建工作区'
                  : '保留原工作区'
                : archiveReason(s) ||
                  cleanupReason(s, state) ||
                  (clean && ids.includes(s.id) ? '将清理' : '保留工作区')}
            </small>
          </label>
        ))}
      </div>
      {!past && (
        <label className="clean-option">
          <input
            type="checkbox"
            disabled={disabled}
            checked={clean}
            onChange={(e) => {
              note('')
              select(e.target.checked)
            }}
          />
          同时清理未更改的独立模拟工作区
        </label>
      )}
      <footer>
        <button disabled={nav.busy} onClick={nav.close}>
          完成
        </button>
        <button
          className="primary"
          disabled={disabled || !chosen.length}
          onClick={() => {
            if (cleanup) setReview(rows)
            else
              nav.manageSpace(
                project,
                chosen.map((s) => s.id),
                { action: past ? 'restore' : 'archive' },
                finish,
              )
          }}
        >
          {past ? '恢复所选' : cleanup ? '归档并清理' : '仅归档'}
        </button>
      </footer>
    </Dialog>
  )
}
