import { HelperSettings, useHelperConfig, saveMockHelper } from './ProjectAssistant.js'
import { useState } from 'react'
import { Eye, EyeOff, Pencil, Plus } from 'lucide-react'
import { agentName } from '../client/agents.js'
import { listProject, searchSessions, type Match } from '../client/catalog.js'
import type { Project, ProjectSymbol } from '../contracts/argus.js'
import { Dialog } from './Controls.js'
import { RailSearch, type RailHit } from './RailSearch.js'
import { ArchivePreview } from './Library.js'
import { ProjectIcon } from './Workspace.js'
import type { Navigation } from './useNavigation.js'
import './catalog.css'
import './project-catalog.css'

type Props = { nav: Navigation }
export function SearchAll({ nav }: Props) {
  const [query, search] = useState('')
  const [preview, show] = useState('')
  const { current, history, archive } = searchSessions(nav.state, query)
  const selected = history.find((hit) => hit.session.id === preview)
  if (selected)
    return <ArchivePreview nav={nav} session={selected.session} close={() => show('')} />
  const term = query.trim().toLowerCase()
  function row({ session: s, project: p, filed, duplicate, sameTitle, excerpt }: Match): RailHit {
    return {
      id: s.id,
      title: s.title,
      agent: s.agentId,
      path: p.path,
      excerpt,
      group: s.archived
        ? '已归档'
        : s.history
          ? '历史会话'
          : !term
            ? '最近会话'
            : excerpt
              ? '消息'
              : '会话',
      subtitle: [
        p.name,
        agentName(s.agentId),
        filed && '列表 ' + filed.name,
        sameTitle && s.id,
        duplicate && p.path,
      ]
        .filter(Boolean)
        .join(' · '),
      open: () => (s.history && !s.archived ? show(s.id) : nav.locate(s)),
    }
  }
  const results = (term ? current : current.slice(0, 3)).map(row)
  for (const p of nav.state.projects)
    if (!p.hidden && [p.name, p.path].some((t) => t.toLowerCase().includes(term)))
      results.push({
        id: 'project/' + p.id,
        title: p.name,
        icon: p.icon ?? p.id,
        subtitle: p.path,
        group: '项目',
        open: () => nav.choose(p),
      })
  results.push(...history.map(row), ...archive.map(row))
  return <RailSearch {...{ results, query, search }} close={nav.close} disabled={nav.disabled} />
}
const icons = {
  orbit: '行星',
  nova: '太阳',
  copy: '图层',
  pixel: '方块',
  slate: '六边形',
  folder: '文件夹',
}
export function ProjectName({
  nav,
  project,
  back,
}: Props & { project?: Project; back?: () => void }) {
  const helper = useHelperConfig(project?.id, true)
  const [name, set] = useState(project?.name ?? '')
  const [path, setPath] = useState(project?.path ?? '')
  const [icon, choose] = useState<ProjectSymbol>(
    project?.icon ??
      (!project || project.id === 'orbit' ? 'orbit' : project.id === 'nova' ? 'nova' : 'copy'),
  )
  const close = back ?? nav.close
  return (
    <Dialog title={project ? '项目设置' : '新建项目'} close={close} busy={nav.busy}>
      <form
        className="catalog-form project-form"
        onSubmit={(e) => {
          e.preventDefault()
          if (name.trim())
            nav.projectName(
              name,
              icon,
              project ? undefined : path.trim(),
              project?.id,
              project
                ? () => {
                    if (helper.config) saveMockHelper(project.id, helper.config)
                    close()
                  }
                : undefined,
            )
        }}
      >
        <div className="project-symbols" role="group" aria-label="项目图标">
          {(Object.keys(icons) as ProjectSymbol[]).map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={icon === id}
              title={icons[id]}
              aria-label={icons[id]}
              onClick={() => choose(id)}
            >
              <ProjectIcon id={id} />
            </button>
          ))}
        </div>
        <label>
          项目名称
          <input autoFocus maxLength={48} value={name} onChange={(e) => set(e.target.value)} />
        </label>
        <label>
          {project ? '项目路径' : '项目路径（选填）'}
          <input
            value={path}
            readOnly={!!project}
            placeholder="留空时自动分配模拟目录"
            onChange={(e) => setPath(e.target.value)}
          />
        </label>
        <small>
          {project
            ? '只更改显示名称和图标，保留项目路径与会话。'
            : '路径仅用于本地演示，不会读取磁盘文件。'}
        </small>
        {project && <HelperSettings {...helper} />}
        {nav.error && <p role="alert">{nav.error}</p>}
        <footer>
          <button type="button" onClick={close} disabled={nav.busy}>
            取消
          </button>
          <button
            className="primary"
            disabled={
              nav.disabled ||
              !name.trim() ||
              (!!project && (!helper.config || (helper.config.Enabled && !helper.config.Model)))
            }
          >
            {project ? '保存修改' : '创建项目'}
          </button>
        </footer>
      </form>
    </Dialog>
  )
}
export function ProjectManager({ nav }: Props) {
  const [edit, select] = useState<string>()
  const project = nav.state.projects.find((p) => p.id === edit)
  if (edit) return <ProjectName nav={nav} project={project} back={() => select(undefined)} />
  return (
    <Dialog title="项目管理" close={nav.close} busy={nav.busy}>
      <div className="managed-projects">
        {nav.state.projects.map((p) => {
          const sessions = nav.state.sessions.filter((s) => listProject(s) === p.id && !s.archived)
          const past = sessions.filter((s) => s.history).length
          const toggle = p.hidden ? '重新显示' : '从侧栏隐藏'
          return (
            <div key={p.id}>
              <button onClick={() => nav.choose(p)} disabled={nav.disabled} title={p.path}>
                <ProjectIcon id={p.icon ?? p.id} />
                <span>
                  <strong>{p.name}</strong>
                  <small>{p.path}</small>
                </span>
                <span>
                  {sessions.length - past} 个会话<small>{past} 个历史会话</small>
                </span>
              </button>
              <button
                aria-label={'编辑 ' + p.name}
                title="编辑项目"
                disabled={nav.disabled}
                onClick={() => select(p.id)}
              >
                <Pencil size={15} />
              </button>
              <button
                aria-label={toggle + ' ' + p.name}
                title={toggle}
                disabled={nav.disabled}
                onClick={() => nav.projectVisibility(p.id, !p.hidden)}
              >
                {p.hidden ? <Eye size={16} /> : <EyeOff size={16} />}
              </button>
            </div>
          )
        })}
        {!nav.state.projects.length && <p>尚未打开项目。</p>}
      </div>
      {nav.error && <p role="alert">{nav.error}</p>}
      <footer className="project-actions">
        <small>当前和待处理项目始终显示在侧栏。</small>
        <button className="primary" disabled={nav.disabled} onClick={() => select('new')}>
          <Plus size={16} />
          新建项目
        </button>
      </footer>
    </Dialog>
  )
}
