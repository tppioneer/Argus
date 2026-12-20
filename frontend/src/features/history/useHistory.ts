import { guardrailsEnabled } from '../guardrails/config'
import { managed, routeFor, source } from '../guardrails/catalog'
import { eligible } from '../guardrails/policy'
import { useEffect, useRef, useState, type MouseEvent } from 'react'
import {
  acknowledgeSend,
  initial,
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
  const [view, setView] = useState({ ...listView(start.p, start.h), filter: start.agent })
  const { project, history, query, filter, reverse } = view
  const [expanded, setExpanded] = useState(() => projects.map((_, i) => i === project))
  const [showPast, setShowPast] = useState(history)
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
  const [focus, setFocus] = useState(true)
  const list = useRef<HTMLDivElement>(null)

  // Filtering never mutates the backing array. In particular, a disabled
  // provider must not lose its records when another thread is edited.
  const visible = start.hideImports ? data.filter((t) => !isCodexImport(t)) : data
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
    setShowPast(h)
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
    go('modes.html' + (p ? '?project=' + p : '') + '#select')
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
    setFocus(true)
    notify('已重置本地演示')
  }

  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.isComposing) return
      if (e.key === 'Escape') {
        if (menu) setMenu(null)
        else if (detail !== -1) setDetail(-1)
        else if (selection.length) select([])
        else if (query) updateView({ query: '' })
        else notify()
      }
      if (e.ctrlKey && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        go('thread.html#search')
      }
      if (e.ctrlKey && e.key.toLowerCase() === 'n') {
        e.preventDefault()
        newSession()
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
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
