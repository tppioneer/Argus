import { ArrowUpRight, Bookmark, Check, CheckCircle2, CornerDownLeft, Inbox, X } from 'lucide-react'
import { useState, useRef, useEffect, type SyntheticEvent } from 'react'
import { createRoot } from 'react-dom/client'
import { WinBar } from '../../components/shell/Windows'
import { fileNames, original, projects, seed } from './fixtures'
import { pad } from './marks'
import { Sidebar, TitleBar } from './Navigation'
import { Conversation, Review } from './Review'
import { Routing, Plan } from './Decisions'
import { Overview, MergeReview } from './Overview'
import {
  busy,
  decisionsFor,
  reminderVisible,
  assignProject,
  canResolve,
  shouldDispatch,
  type Task,
  type Panel,
  type Decision,
  type Home,
  type Resume,
  type Resolution,
  type ReviewMemory,
} from './queue'
import '../../styles/multi.css'
import './flow.css'

import { guardrailsEnabled } from '../guardrails/config'
import { managed, routeFor, scopeForProject } from '../guardrails/catalog'
import { eligible } from '../guardrails/policy'

// The foreground conversation on this fixed review scene belongs to Atlas Docs.
// Tasks surfaced in the attention panel never enter its context.
function canSendReview() {
  if (!guardrailsEnabled) return true
  const route = routeFor('codex', 'GPT-5.4')
  return route.available && eligible(scopeForProject('atlas'), managed, route)
}

function Demo({ reset }: { reset: () => void }) {
  const [tasks, setTasks] = useState(seed),
    [home, setHome] = useState<Home>(
      location.hash === '#overview' ? true : location.hash === '#mr' ? 'mr' : false,
    ),
    [panel, setPanel] = useState<Panel>(''),
    [seen, markSeen] = useState<number[]>([]),
    [file, setFile] = useState(0),
    [lines, place] = useState([42, 29]),
    [policy, setPolicy] = useState(true),
    [pause, stop] = useState(false),
    [dismissed, hush] = useState(false),
    [draft, setDraft] = useState(original),
    [sent, sendMsg] = useState(''),
    [returned, returnHint] = useState<Resume | null>(null),
    [menu, toggle] = useState(''),
    [hold, setHold] = useState(true),
    [stale, change] = useState(false),
    [ver, version] = useState(2),
    [deferred, defer] = useState<Panel[]>([]),
    [actions, record] = useState<string[]>([]),
    [events, log] = useState([
      'S-1051 已回传 7 项测试结果',
      'S-1050 已回传 5 项测试结果',
      'S-1042 已提交订单方案 v2，等待授权',
      '三个客户门户问题需要指定项目',
    ])
  const input = useRef<HTMLTextAreaElement>(null),
    sel = useRef<[number, number]>([original.length, original.length]),
    scroller = useRef<HTMLDivElement>(null),
    scrolls = useRef([0, 0]),
    taskLock = useRef(false),
    mem = useRef<ReviewMemory>(null)
  const route = tasks.filter((t) => t.phase === 'route'),
    plan = tasks.find((t) => t.phase === 'plan'),
    active = tasks.filter(busy),
    queued = tasks.some((t) => t.phase === 'queued')
  const keys = decisionsFor(tasks)
  const waiting = route.length + Number(!!plan),
    decisions = keys.length
  const stalled = !!waiting && !active.length && !queued
  const alert = stalled && !dismissed
  const current = lines[file]
  const point = fileNames[file] + ' · ' + current
  const pending = reminderVisible(decisions, dismissed, stalled, pause, policy)
  const remember = (e: SyntheticEvent<HTMLTextAreaElement>) => {
    sel.current = [e.currentTarget.selectionStart, e.currentTarget.selectionEnd]
  }
  function snapshot() {
    if (!mem.current)
      mem.current = {
        pos: scroller.current?.scrollTop || 0,
        file,
        anchor: lines[file],
        sel: [...sel.current],
        draft,
      }
  }
  function compare() {
    snapshot()
    toggle('')
    setPanel('')
    setHome('mr')
    stop(false)
  }
  function go() {
    snapshot()
    toggle('')
    setPanel('')
    setHome(true)
    stop(false)
  }
  function open(which?: Decision) {
    if (!decisions) return go()
    snapshot()
    toggle('')
    setHome(false)
    defer([])
    record([])
    setPanel(which && keys.includes(which) ? which : keys[0])
    stop(false)
    returnHint(null)
  }
  function back() {
    const saved = mem.current
    const leaving = !!(panel || home)
    setHome(false)
    setPanel('')
    stop(false)
    hush(true)
    toggle('')
    if (leaving && saved) {
      const brief = actions.length ? actions.join(' · ') : '后台任务保持原状态'
      const preserved = saved?.file ?? file,
        ln = saved?.anchor ?? lines[file]
      const clue =
        preserved === 0 && ln === 42
          ? '核对 now 和 expiresAt 相等时的处理。'
          : preserved === 1 && ln === 29
            ? '上次看到过期用例的断言。'
            : '接着检查上次标记的代码行。'
      returnHint({ note: clue, info: brief + (saved?.draft ? ' · 已保留草稿' : '') })
      requestAnimationFrame(() => {
        if (scroller.current) scroller.current.scrollTop = saved?.pos || 0
        if (saved?.draft && input.current) {
          input.current.focus({ preventScroll: true })
          input.current.setSelectionRange(...saved.sel)
          sel.current = saved.sel
        }
        mem.current = null
      })
      record([])
    }
  }
  function updateAndNext(updated: Task[], message: string, skip = false) {
    const added = [...actions, message]
    const postponed = skip ? [...deferred, panel] : deferred
    const unresolved = decisionsFor(updated)
    const next = unresolved.find((x) => !postponed.includes(x))
    setTasks(updated)
    record(added)
    defer(postponed)
    log((a) => [message, ...a])
    setPanel(next || 'finish')
  }
  function assign(ids: number[], p: string) {
    if (!ids.length || !projects.includes(p)) return
    updateAndNext(assignProject(tasks, ids, p), ids.length + ' 项开始只读分析')
  }
  function resolve(key: Resolution, v?: number, detail?: string) {
    if (taskLock.current || !plan || !canResolve(key, stale, ver, v)) return
    taskLock.current = true
    updateAndNext(
      tasks.map((t) => (t === plan ? { ...t, phase: key } : t)),
      key === 'approved'
        ? 'S-1042 已获准按 v' + v + ' 修改'
        : key === 'adjust'
          ? 'S-1042 重新分析'
          : '已拒绝修改',
    )
    if (key === 'adjust' && detail) log((a) => ['S-1042 已补充要求 · ' + detail, ...a])
  }
  function release() {
    setTasks((ts) => ts.map((t) => (t.phase === 'queued' ? { ...t, phase: 'running' } : t)))
    log((e) => ['已派发 S-1048', ...e])
  }
  useEffect(() => {
    if (shouldDispatch(queued, hold, decisions, active.length)) release()
  }, [decisions, hold, queued, active.length])
  function changePlan() {
    toggle('')
    if (!plan || ver === 3) return
    if (panel !== 'plan') open('plan')
    version(3)
    change(true)
    log((a) => ['S-1042 方案更新为 v3，旧版不能再批准', ...a])
  }
  function inject() {
    toggle('')
    const one = active[0]
    if (!one) return
    setTasks(tasks.map((t) => (t === one ? { ...t, phase: 'done' } : t)))
    log((a) => ['S-' + one.n + ' 已回传结果', ...a])
  }
  function simulateStall() {
    snapshot()
    toggle('')
    setPanel('')
    setHome(false)
    stop(false)
    hush(false)
    returnHint(null)
    mem.current = null
    setTasks(seed.map((t) => (busy(t) || t.phase === 'queued' ? { ...t, phase: 'done' } : t)))
    taskLock.current = false
    change(false)
    version(2)
    record([])
    defer([])
    log(['可独立完成的 4 项已结束', '4 项任务等待 2 个决定'])
  }
  function jump() {
    scroller.current
      ?.querySelector('.row-focus')
      ?.scrollIntoView({ block: 'center', behavior: 'instant' })
  }
  function mark() {
    if (panel) return
    markSeen((xs) => [...new Set([...xs, file])])
    returnHint(null)
    stop(true)
    hush(false)
  }
  function switchFile(idx: number) {
    if (panel || home) return
    scrolls.current[file] = scroller.current?.scrollTop ?? 0
    setFile(idx)
    returnHint(null)
    stop(false)
    requestAnimationFrame(() => {
      if (scroller.current) scroller.current.scrollTop = scrolls.current[idx]
    })
  }
  function send() {
    if (canSendReview() && draft.trim()) {
      sendMsg(draft)
      setDraft('')
      returnHint(null)
      sel.current = [0, 0]
      hush(false)
      stop(true)
    }
  }
  function later() {
    updateAndNext(tasks, '稍后处理 1 个决定', true)
  }
  useEffect(() => {
    const click = (e: PointerEvent) => {
      if (e.target instanceof Element && !e.target.closest('.popover')) toggle('')
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (menu) toggle('')
        else if (panel || home) back()
        else hush(true)
      }
    }
    window.addEventListener('pointerdown', click)
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('pointerdown', click)
      window.removeEventListener('keydown', key)
    }
  })
  return (
    <div className="desk focus-desk">
      <div className="app">
        <WinBar
          group={home ? '我的 Bot' : 'Atlas Docs'}
          project={home ? undefined : 2}
          page={home === 'mr' ? 'MR 检视' : home ? '后台任务' : panel ? '待处理' : '代码审查'}
        />
        <Sidebar
          {...{
            home,
            queue: panel,
            decisionCount: decisions,
            open: () => (panel ? back() : open()),
            go,
            close: back,
            alert,
          }}
        />
        <div className="workspace">
          <TitleBar
            {...{
              home,
              setHome: back,
              menu,
              toggle,
              policy,
              setPolicy: (v) => {
                setPolicy(v)
                hush(false)
              },
              inject,
              simulateStall,
              changePlan,
              reset,
              go,
              compare,
            }}
          />
          {home === 'mr' ? (
            <MergeReview />
          ) : home ? (
            <Overview
              {...{
                tasks,
                decisions,
                routeCount: route.length,
                open,
                hold,
                setHold,
                queued,
                run: release,
                events,
                waiting,
                alert: stalled,
              }}
            />
          ) : (
            <div className="stage">
              <Review
                {...{
                  file,
                  setFile: switchFile,
                  anchor: current,
                  setAnchor: (n) => {
                    if (!panel) {
                      place((a) => a.map((v, i) => (i === file ? n : v)))
                      returnHint(null)
                    }
                  },
                  seen,
                  mark,
                  scroller,
                  queue: panel,
                  jump,
                }}
              />
              <div className="tray">
                {!panel && (
                  <Conversation
                    {...{
                      pause: pending,
                      action: () => open(),
                      dismiss: () => hush(true),
                      alert,
                      decisions,
                      waiting,
                      routeCount: route.length,
                      returned,
                      focusLine: point,
                      draft,
                      setDraft,
                      input,
                      remember,
                      send,
                      allowed: canSendReview(),
                      sent,
                      jump,
                    }}
                  />
                )}
                {panel && (
                  <div className="decisions" key={panel}>
                    <div className="sec-head">
                      <Inbox size={18} />
                      <strong>后台待处理</strong>
                      {decisions > 0 && <span className="counter">{decisions}</span>}
                      {pad}
                      <button onClick={back} className="exit" aria-label="回到原会话">
                        <X size={17} />
                      </button>
                    </div>
                    {panel === 'route' && (
                      <Routing
                        key={route.map((t) => t.n).join()}
                        rows={route}
                        proceed={assign}
                        later={later}
                      />
                    )}
                    {panel === 'plan' && plan && (
                      <Plan
                        key={ver + String(stale)}
                        {...{
                          task: plan,
                          stale,
                          ver,
                          renew: () => change(false),
                          approve: (v) => resolve('approved', v),
                          decline: () => resolve('declined'),
                          adjust: (note) => resolve('adjust', undefined, note),
                          later,
                        }}
                      />
                    )}
                    {panel === 'finish' && (
                      <div className="finish">
                        <div className="done-icon">
                          <Check size={27} />
                        </div>
                        <h2>{decisions ? '本轮处理结束' : '需要你的决定都处理完了'}</h2>
                        <div className="recap">
                          {actions.map((text, i) => (
                            <div key={i}>
                              <CheckCircle2 size={15} />
                              {text}
                            </div>
                          ))}
                        </div>
                        <p>
                          回到 {point}
                          {mem.current?.draft ? '，继续编辑草稿' : ' 继续审查'}。
                        </p>
                        <button className="primary return-btn" onClick={back}>
                          回到原来的位置 <CornerDownLeft size={15} />
                        </button>
                        <button className="more-detail" onClick={go}>
                          看全部后台任务
                          <ArrowUpRight size={14} />
                        </button>
                      </div>
                    )}
                    {panel !== 'finish' && (
                      <div className="returnline">
                        <Bookmark size={13} />
                        <span>{point}</span>
                        {pad}
                        <button onClick={back}>
                          回到审查 <kbd>Esc</kbd>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
function App() {
  const [n, t] = useState(0)
  return <Demo key={n} reset={() => t(n + 1)} />
}
createRoot(document.getElementById('root')!).render(<App />)
