import { expandHistory } from './launchPreferences'
import { catalog, sessionPath } from './workspaces'
import { useFocusMode } from '../../components/shell/preferences'
import { guardrailsEnabled } from '../guardrails/config'
import { managed, routeFor, source } from '../guardrails/catalog'
import { eligible } from '../guardrails/policy'
import { useEffect, useRef, useState, type MouseEvent } from 'react'
import {
  acknowledgeSend,
  initial,
  importingDisabled,
  isCodexImport,
  launch,
  matchingThreads,
  moveThreads,
  persist,
  projects,
  type Thread,
} from './threads'

type Menu = { kind: 'row' | 'sidebar'; id: number; above: boolean } | 'filter' | null
type View = { project: number; history: boolean; query: string; filter: number; reverse: boolean }
type Undo = { threads: Thread[]; view: View }
export type HistoryController = ReturnType<typeof useHistory>

export function go(target: string) {
  window.location.assign('argus-' + target)
}

const listView = (project: number, history: boolean): View => ({
  project,
  history,
  query: '',
  filter: -1,
  reverse: false,
})

export function useHistory(hash: string) {
  const [start] = useState(() => launch(hash))
  const [data, setData] = useState(start.data)
  const [hideImports, setHideImports] = useState(start.hideImports)
  const [view, setView] = useState({ ...listView(start.p, start.h), filter: start.agent })
  const { project, history, query, filter, reverse } = view
  const [expanded, setExpanded] = useState(() => projects.map((_, i) => i === project))
  const [showPast, setShowPast] = useState(() => history || expandHistory())
  useEffect(() => {
    const sync = () => setShowPast(history || expandHistory())
    window.addEventListener('argus:preferences', sync)
    return () => window.removeEventListener('argus:preferences', sync)
  }, [history])
  const [selection, select] = useState(start.checked)
  const [menu, setMenu] = useState<Menu>(
    start.menu === -2
      ? 'filter'
      : start.menu >= 0
        ? { kind: 'row', id: start.menu, above: false }
        : null,
  )
  const [detail, setDetail] = useState(start.detail)
  const [message, setMessage] = useState(start.moved ? '已将 2 个会话移到项目列表' : '')
  const [undo, remember] = useState<Undo | null>(
    start.moved ? { threads: initial, view: listView(0, true) } : null,
  )
  const [focus, setFocus] = useFocusMode()
  const list = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function syncScope() {
      const hide = importingDisabled()
      setHideImports(hide)
      if (!hide) return
      // An old selection must never move a now-hidden record, nor turn a
      // hidden preview into a new session with a different owner.
      const hidden = new Set(data.filter(isCodexImport).map((thread) => thread.id))
      select((ids) => ids.filter((id) => !hidden.has(id)))
      setDetail((id) => (hidden.has(id) ? -1 : id))
      setMenu(null)
    }
    window.addEventListener('argus:agents', syncScope)
    return () => window.removeEventListener('argus:agents', syncScope)
  }, [data])

  // Filtering never mutates the backing array. In particular, a disabled
  // provider must not lose its records when another thread is edited.
  const visible = data.filter((t) => !t.inactive && (!hideImports || !isCodexImport(t)))
  const projectThreads = visible.filter((t) => t.p === project)
  const pool = projectThreads.filter((t) => t.hist === history)
  const historyCount = projectThreads.filter((t) => t.hist).length
  const rows = matchingThreads(pool, filter, query, reverse)
  const active = visible.find((t) => t.id === detail)

  function save(items: Thread[]) {
    persist(items)
    setData(items)
  }

  function notify(text = '', previous?: Thread[]) {
    setMessage(text)
    remember(previous ? { threads: previous, view } : null)
  }

  function clearSelection() {
    select([])
    setMenu(null)
    notify()
  }

  function updateView(fields: Partial<View>) {
    clearSelection()
    setView({ ...view, ...fields })
  }

  function navigate(p = project, h = false) {
    clearSelection()
    setView(listView(p, h))
    setShowPast(h || expandHistory())
    setDetail(-1)
    setExpanded((states) => states.map((x, k) => k === p || x))
  }

  function preview(t: Thread, fromSidebar = false) {
    if (fromSidebar && t.id === 0 && !t.hist) return go('thread.html')
    if (project !== t.p) navigate(t.p, t.hist)
    else clearSelection()
    setDetail(t.id)
  }

  function newSession(p = project) {
    if (catalog.visible(p)) go(sessionPath(catalog.slots[p]))
  }

  function move(ids: number[], toHistory: boolean) {
    const first = data.find((t) => t.id === ids[0])
    if (!first) return
    save(moveThreads(data, ids, toHistory))
    navigate(first.p, toHistory)
    notify('已将 ' + ids.length + ' 个会话移' + (toHistory ? '回历史会话' : '到项目列表'), data)
  }

  function pin(t: Thread) {
    clearSelection()
    save(data.map((d) => (d.id === t.id ? { ...d, pin: !d.pin } : d)))
    notify(t.pin ? '已取消置顶' : '已置顶会话', data)
  }

  function undoLast() {
    if (!undo) return
    save(undo.threads)
    navigate(undo.view.project, undo.view.history)
    setView(undo.view)
    notify('已撤销')
  }

  function canSend(agent: number) {
    if (!guardrailsEnabled) return true
    // Indexed conversations keep their original endpoint. Do not replace it
    // or promote a history row merely because an attempted send was blocked.
    const connection = (
      [
        ['codex', 'GPT-5.4'],
        ['claude', 'Claude Sonnet 4.6'],
        ['gemini', 'Gemini 3.1 Pro'],
      ] as const
    )[active?.a ?? agent]
    if (!connection) return false
    const route = routeFor(connection[0], connection[1])
    return route.available && eligible(source(active?.p ?? project), managed, route)
  }

  function send(draft: string, agent: number) {
    if (!canSend(agent)) return
    const reply = acknowledgeSend(data, active, project, agent, draft)
    if (!reply) return
    save([...data.filter((t) => t.id !== reply.id), reply])
    navigate(reply.p, false)
    setDetail(reply.id)
    if (active?.hist) notify('已在原会话中继续，已移到项目列表')
  }

  function pick(id: number) {
    select((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]))
    setMenu(null)
    notify()
  }

  function options(t: Thread, e: MouseEvent<HTMLElement>, kind: 'row' | 'sidebar') {
    e.preventDefault()
    e.stopPropagation()
    clearSelection()
    const wrapper = e.currentTarget.closest('.row, .sub') ?? e.currentTarget
    const above = wrapper.getBoundingClientRect().bottom > window.innerHeight - 245
    const close = menu && menu !== 'filter' && menu.id === t.id && menu.kind === kind
    setMenu(close ? null : { id: t.id, kind, above })
  }

  function reset() {
    save(initial)
    navigate(0)
    setExpanded(projects.map((_, k) => k === 0))
    notify('已重置本地演示')
  }

  useEffect(() => {
    if (!menu && detail === -1) return
    function dismiss(e: KeyboardEvent) {
      if (e.key !== 'Escape' || e.isComposing || document.querySelector('dialog[open]')) return
      if (menu) setMenu(null)
      else setDetail(-1)
    }
    window.addEventListener('keydown', dismiss)
    return () => window.removeEventListener('keydown', dismiss)
  }, [menu, detail])
  useEffect(() => {
    list.current?.scrollTo(0, 0)
  }, [view])
  useEffect(() => {
    if (message) {
      const timer = window.setTimeout(() => {
        setMessage('')
        remember(null)
      }, 5500)
      return () => window.clearTimeout(timer)
    }
  }, [message, undo])

  return {
    view,
    updateView,
    navigate,
    newSession,
    visible,
    rows,
    pool,
    list,
    historyCount,
    recentCount: projectThreads.length - historyCount,
    active,
    detail,
    preview,
    closePreview: () => setDetail(-1),
    canSend,
    send,
    selection,
    pick,
    selectAll: () => {
      select(selection.length === rows.length ? [] : rows.map((t) => t.id))
      notify()
    },
    clearSelection,
    menu,
    setMenu,
    options,
    pin,
    move,
    reset,
    message,
    undo,
    undoLast,
    notify,
    expanded,
    setExpanded,
    showPast,
    setShowPast,
    focus,
    setFocus,
  }
}
