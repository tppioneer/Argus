import { ThreadTools } from './WorkbenchRail.js'
import { useState } from 'react'
import { Archive, FolderInput, History, Pencil, Pin, PinOff } from 'lucide-react'
import type { Session } from '../contracts/argus.js'
import { independent, listProject } from '../client/catalog.js'
import { archiveReason } from '../client/space.js'
import type { Navigation } from './useNavigation.js'
import { Dialog } from './Controls.js'
import { Dropdown, type Option } from './Dropdown.js'
import { ProjectIcon } from './Workspace.js'
import './session-menu.css'

export function SessionMenu({
  session: s,
  nav,
  sidebar,
}: {
  sidebar?: boolean
  session: Session
  nav: Navigation
}) {
  const [mode, open] = useState('')
  const [title, set] = useState('')
  const [target, select] = useState('')
  const close = () => open('')
  if (s.archived || s.history || !independent(nav.state, s.id))
    return sidebar ? null : <strong>{s.title}</strong>
  const origin = nav.state.projects.find((p) => p.id === s.projectId)!
  const locations = nav.state.projects.filter((p) => p.id !== listProject(s))
  const reason = archiveReason(s)
  const actions: Option[] = [
    {
      value: 'pin',
      label: s.pinned ? '取消置顶' : '置顶会话',
      icon: s.pinned ? <PinOff size={16} /> : <Pin size={16} />,
    },
    { value: 'rename', label: '重命名', icon: <Pencil size={16} /> },
  ]
  if (s.sourceKey)
    actions.push({ value: 'history', label: '移回历史会话', icon: <History size={16} /> })
  if (locations.length)
    actions.push({ value: 'move', label: '移至项目', icon: <FolderInput size={16} /> })
  actions.push({ value: 'archive', label: '归档会话', icon: <Archive size={16} /> })
  const blocked = (mode === 'archive' || mode === 'history') && reason
  function choose(action: string) {
    if (action === 'pin' || action === 'unpin')
      return nav.organize([s.id], s.pinned ? 'unpin' : 'pin', close)
    set(s.title)
    select(locations[0]?.id ?? '')
    open(action)
  }
  function submit() {
    if (nav.disabled || blocked) return
    if (mode === 'rename' && title.trim()) nav.editSession(s, { title: title.trim() }, close)
    if (mode === 'move' && target) nav.editSession(s, { listProjectId: target }, close)
    if (mode === 'history') nav.organize([s.id], 'history', close)
    if (mode === 'archive') nav.manageSpace(s.projectId, [s.id], { action: 'archive' }, close)
  }
  return (
    <>
      {sidebar ? (
        <ThreadTools
          pinned={!!s.pinned}
          title={s.title}
          busy={nav.disabled}
          choose={choose}
          options={actions}
        />
      ) : (
        <div className="session-menu" title={s.title}>
          <Dropdown
            label="当前会话菜单"
            heading="整理会话"
            triggerLabel={<strong>{s.title}</strong>}
            value=""
            busy={nav.disabled}
            options={actions}
            select={choose}
          />
        </div>
      )}
      {mode && (
        <Dialog
          title={actions.find((o) => o.value === mode)?.label ?? '整理会话'}
          busy={nav.busy}
          close={close}
        >
          <div className="catalog-form session-edit">
            {mode === 'rename' && (
              <label>
                会话名称
                <input
                  autoFocus
                  maxLength={80}
                  value={title}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => set(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.nativeEvent.isComposing && !e.repeat) submit()
                  }}
                />
              </label>
            )}
            {mode !== 'rename' && <p>{s.title}</p>}
            {blocked ? (
              <small>{reason}，请在任务结束后再整理。</small>
            ) : (
              <>
                {mode === 'move' && (
                  <>
                    <div className="session-location">
                      工作项目 · {origin.name}
                      <small>{s.workspace?.path ?? origin.path}</small>
                    </div>
                    <span>移至项目列表</span>
                    <Dropdown
                      label="目标项目"
                      heading="选择项目"
                      options={locations.map((p) => ({
                        value: p.id,
                        label: p.name,
                        description: p.path,
                        icon: <ProjectIcon id={p.icon ?? p.id} />,
                      }))}
                      value={target}
                      busy={nav.disabled}
                      select={select}
                    />
                    <small>只改变列表位置。继续对话、执行任务和归档仍使用 {origin.name}。</small>
                  </>
                )}
                {mode === 'history' && (
                  <small>返回 {origin.name} 的历史会话，保留对话内容并取消置顶和跨项目移动。</small>
                )}
                {mode === 'archive' && (
                  <small>将会话归档到 {origin.name}，保留工作区。可从「归档与回收」恢复。</small>
                )}
              </>
            )}
            <footer>
              <button onClick={close} disabled={nav.busy}>
                {blocked ? '知道了' : '取消'}
              </button>
              {!blocked && (
                <button
                  className="primary"
                  onClick={submit}
                  disabled={nav.disabled || (mode === 'rename' && !title.trim())}
                >
                  {mode === 'rename'
                    ? '保存名称'
                    : mode === 'move'
                      ? '确认移动'
                      : mode === 'archive'
                        ? '确认归档'
                        : '移回历史'}
                </button>
              )}
            </footer>
          </div>
        </Dialog>
      )}
    </>
  )
}
