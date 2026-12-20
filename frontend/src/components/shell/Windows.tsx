import { useEffect, useState, type MouseEvent, type ReactNode } from 'react'
import {
  Archive,
  ChevronDown,
  ChevronRight,
  ChevronsUpDown,
  Columns2,
  History,
  Minus,
  PanelLeft,
  Pin,
  Plus,
  Square,
  SquarePen,
  X,
} from 'lucide-react'
import { ProfileName, SettingsGear } from './SettingsGear'
import logo from '../../assets/brand/Argus.svg'
import {
  agents,
  byRecency,
  importingDisabled,
  isCodexImport,
  logos,
  persist,
  projects,
  storedThreads,
  type Thread,
} from '../../features/history/model'
import { catalog, firstProject, sessionPath } from '../../features/history/workspaces'
import { expandHistory } from '../../features/history/launchPreferences'
import { isNativeWindow, windowAction } from '../../services/window'
import { ProjectIcon } from './kit'
import './win.css'

/** Only the local thread preview uses an iframe to reproduce the original viewport. */
export function link(page: string): void {
  const host = window.frameElement?.hasAttribute('data-argus-app') ? window.parent : window
  host.location.assign('argus-' + page)
}

export function jump(project: number, extra = ''): void {
  link('history.html#p' + project + extra)
}

/** Search, counts, and the project tree share the same opt-out rules. */
export function records(): Thread[] {
  const rows = storedThreads()
  const hide = importingDisabled()
  return rows.filter((row) => !row.inactive && (!hide || !isCodexImport(row)))
}

/** A hidden history row is still owned by its source and must survive edits. */
export function putRows(items: Thread[]): void {
  const visibleIds = new Set(items.map((item) => item.id))
  const retained = storedThreads().filter((row) => !visibleIds.has(row.id))
  persist([...items, ...retained])
}

const byRank = byRecency()

function openThread(thread: Thread): void {
  link(thread.id === 0 && !thread.hist ? 'thread.html' : 'history.html#thread-' + thread.id)
}

type WinBarProps = {
  group?: string | null
  page?: string
  project?: number
  setup?: boolean
  openGroup?: () => void
}

function toggleWindow(event: MouseEvent<HTMLButtonElement>, className: 'winCollapse' | 'winMax') {
  event.currentTarget.closest('.workbench,.app')?.classList.toggle(className)
}

function CaptionButtons() {
  if (!isNativeWindow()) {
    // A browser tab must not minimize or close its containing window.
    return (
      <div className="winBtns">
        <Minus />
        <button
          type="button"
          title="最大化或还原"
          onClick={(event) => toggleWindow(event, 'winMax')}
        >
          <Square />
        </button>
        <X />
      </div>
    )
  }

  return (
    <div className="winBtns winNativeBtns">
      <button type="button" title="最小化" onClick={() => windowAction('minimize')}>
        <Minus />
      </button>
      <button type="button" title="最大化或还原" onClick={() => windowAction('maximize')}>
        <Square />
      </button>
      <button type="button" title="关闭窗口" onClick={() => windowAction('close')}>
        <X />
      </button>
    </div>
  )
}

export function WinBar({ group, page, project, setup = false, openGroup }: WinBarProps) {
  function goToGroup() {
    if (project != null) jump(project)
    else link(group === '我的 Bot' ? 'bot.html' : 'history.html#project')
  }

  return (
    <div className="winBar">
      <div className="winLogo">
        <img src={logo} alt="" draggable={false} />
        Argus
        {!setup && (
          <button
            type="button"
            title="显示或隐藏项目栏"
            onClick={(event) => toggleWindow(event, 'winCollapse')}
          >
            <PanelLeft size={18} />
          </button>
        )}
      </div>
      {!setup && (
        <div className="winCaption">
          <button type="button" title="管理项目" onClick={() => link('thread.html#projects')}>
            项目
          </button>
          {group && (
            <>
              <ChevronRight />
              <button type="button" onClick={openGroup ?? goToGroup}>
                {group}
              </button>
            </>
          )}
          <ChevronRight />
          <b>{page || '新建会话'}</b>
        </div>
      )}
      <CaptionButtons />
    </div>
  )
}

type HistoryRowProps = { p: number; source?: readonly Thread[] }

export function HistoryRow({ p, source = records() }: HistoryRowProps) {
  const [open, setOpen] = useState(expandHistory)
  useEffect(() => {
    const sync = () => setOpen(expandHistory())
    window.addEventListener('argus:preferences', sync)
    return () => window.removeEventListener('argus:preferences', sync)
  }, [])
  const rows = source.filter((thread) => thread.p === p && thread.hist).sort(byRank)
  if (!rows.length) return null

  return (
    <div className="wHistory">
      <div className="wHistLink">
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-label={(open ? '折叠' : '展开') + projects[p] + '的历史会话'}
        >
          {open ? <ChevronDown /> : <ChevronRight />}
        </button>
        <button type="button" onClick={() => jump(p, '-history')}>
          <History size={15} />
          历史会话
          <em>{rows.length}</em>
        </button>
      </div>
      {open && (
        <div className="wRecents">
          {rows.slice(0, 3).map((row) => (
            <OneThread key={row.id} r={row} />
          ))}
          <button type="button" className="wAll" onClick={() => jump(p, '-history')}>
            查看全部 {rows.length} 个 <ChevronRight size={13} />
          </button>
        </div>
      )}
    </div>
  )
}

export function OneThread({ r, selected = false }: { r: Thread; selected?: boolean }) {
  return (
    <button
      type="button"
      className={'winThread ' + (selected ? 'wSelected' : '')}
      onClick={() => openThread(r)}
      title={agents[r.a] + ' · ' + r.title + ' · ' + r.branch}
      aria-current={selected ? 'page' : undefined}
    >
      <img src={logos[r.a]} alt={agents[r.a]} className={!r.a ? 'openai' : ''} />
      <span>{r.title}</span>
      {r.pin && <Pin size={13} />}
    </button>
  )
}

type HeadingProps = {
  index: number
  children?: ReactNode
  closed?: boolean
  toggle: () => void
  active?: boolean
  name?: string
  create?: () => void
  openProject?: () => void
}

export function Heading({
  index,
  children,
  closed = false,
  toggle,
  active = false,
  name,
  create,
  openProject,
}: HeadingProps) {
  const projectName = name || projects[index]
  const path = catalog.slots[index] ? sessionPath(catalog.slots[index]) : 'modes.html#select'
  return (
    <div className={'winProject ' + (active ? 'wSelected' : '')}>
      <button
        type="button"
        className="wExp"
        onClick={toggle}
        aria-label={(closed ? '展开' : '折叠') + projectName}
        aria-expanded={!closed}
      >
        {closed ? <ChevronRight /> : <ChevronDown />}
      </button>
      <button
        type="button"
        className="wName"
        onClick={openProject ?? (() => jump(index))}
        title={'查看 ' + projectName + ' 的全部会话'}
      >
        <ProjectIcon icon={index} />
        {projectName}
      </button>
      {children}
      <button
        className="wEdit"
        type="button"
        onClick={create ?? (() => link(path))}
        title="新建项目会话"
      >
        <SquarePen size={15} />
      </button>
    </div>
  )
}

type ProjectsProps = {
  children?: ReactNode
  page?: string
  activeProject?: number
  running?: (index: number) => ReactNode
  runningIds?: (number | undefined)[]
}
export function Projects({
  children,
  page = '',
  activeProject = firstProject,
  running,
  runningIds,
}: ProjectsProps) {
  const [closed, setClosed] = useState<boolean[]>(() =>
    projects.map((_, index) => index !== activeProject),
  )
  useEffect(() => {
    setClosed((previous) => previous.map((v, i) => (i === activeProject ? false : v)))
  }, [activeProject])
  const compare = ['parallel', 'compare-code', 'compare-live'].includes(page)
  const source = records()
  function toggleAll() {
    const next = !closed.some(Boolean)
    setClosed(closed.map(() => next))
  }

  return (
    <div className="tree winTree">
      <div className="wLabel">
        <button type="button" title="项目管理" onClick={() => link('thread.html#projects')}>
          项目
        </button>
        <span />
        <button type="button" title="新建项目" onClick={() => link('thread.html#create')}>
          <Plus size={16} />
        </button>
        <button type="button" title="展开或折叠所有项目" onClick={toggleAll}>
          <ChevronsUpDown size={15} />
        </button>
      </div>
      {projects.map(
        (name, index) =>
          catalog.visible(index) && (
            <div key={name} className="winPart">
              <Heading
                index={index}
                closed={closed[index]}
                toggle={() => setClosed(closed.map((value, i) => (i === index ? !value : value)))}
              />
              {!closed[index] && (
                <>
                  {running?.(index)}
                  {index === 0 && children}
                  {index === 0 && compare && (
                    <button
                      type="button"
                      className="winThread wSelected"
                      onClick={() => link('modes.html#parallel')}
                    >
                      <Columns2 size={16} />
                      API 用量卡片
                    </button>
                  )}
                  {source
                    .filter((row) => row.p === index && !row.hist && !runningIds?.includes(row.id))
                    .sort(byRank)
                    .map((row) => (
                      <OneThread key={row.id} r={row} selected={page === 'team' && row.id === 0} />
                    ))}
                  <HistoryRow p={index} source={source} />
                </>
              )}
            </div>
          ),
      )}
    </div>
  )
}

export function ArchiveLink() {
  return (
    <button type="button" className="wArchive" onClick={() => link('space.html#open')}>
      <Archive size={17} />
      已归档
    </button>
  )
}

export function Profile() {
  return (
    <>
      <ArchiveLink />
      <div className="profile">
        <div className="userpic" />
        <ProfileName />
        <SettingsGear size={17} />
      </div>
    </>
  )
}
