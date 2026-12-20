import { useState } from 'react'
import { Archive, HardDrive } from 'lucide-react'
import { agentName } from '../client/agents.js'
import { archiveReason, cleanupReason } from '../client/space.js'
import { Dialog } from './Controls.js'
import { Dropdown } from './Dropdown.js'
import type { Navigation } from './useNavigation.js'
import './space.css'

export function Space({ nav }: { nav: Navigation }) {
  const { state, disabled } = nav
  const [project, setProject] = useState(nav.project?.id ?? '')
  const [past, show] = useState(false)
  const [clean, select] = useState(false)
  const [ids, pick] = useState<string[]>([])
  const [message, note] = useState('')
  const items = state.sessions.filter(
    (s) => s.projectId === project && !s.history && !!s.archived === past,
  )
  const available = items.filter((s) => !archiveReason(s))
  const chosen = available.filter((s) => ids.includes(s.id))
  const cleanable = chosen.filter((s) => !cleanupReason(s, state))
  function reset() {
    pick([])
    note('')
    select(false)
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
        {past ? <Archive size={22} /> : <HardDrive size={22} />}
        <div>
          <strong>
            {past ? '恢复归档会话' : clean ? '归档并清理' : '仅归档'} · {chosen.length} 个会话
          </strong>
          <small>
            {past
              ? '恢复消息和结果，不恢复已清理的工作文件。'
              : clean
                ? '可以清理 ' + cleanable.length + ' 个模拟工作区，其他目录全部保留。'
                : '只从项目列表收起，保留工作区和所有记录。'}
          </small>
        </div>
      </section>
      {!!available.length && (
        <label className="select-all">
          <input
            type="checkbox"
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
              checked={ids.includes(s.id)}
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
                ? '已归档'
                : archiveReason(s) || cleanupReason(s, state) || (clean ? '将清理' : '保留工作区')}
            </small>
          </label>
        ))}
      </div>
      {!past && (
        <label className="clean-option">
          <input type="checkbox" checked={clean} onChange={(e) => select(e.target.checked)} />
          同时清理未更改的独立模拟工作区
        </label>
      )}
      {message && (
        <p className="space-outcome" role="status">
          {message}
        </p>
      )}
      <footer>
        <button disabled={nav.busy} onClick={nav.close}>
          完成
        </button>
        <button
          className="primary"
          disabled={disabled || !chosen.length}
          onClick={() =>
            nav.manageSpace(
              project,
              chosen.map((s) => s.id),
              past ? 'restore' : clean ? 'cleanup' : 'archive',
              (text) => {
                reset()
                note(text)
              },
            )
          }
        >
          {past ? '恢复所选' : clean ? '归档并清理' : '仅归档'}
        </button>
      </footer>
    </Dialog>
  )
}
