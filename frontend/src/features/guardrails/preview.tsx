import { useEffect, useState, type MouseEvent } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Folder,
  ArrowUp,
  Bot,
  Boxes,
  ChartNoAxesColumn,
  Check,
  ChevronDown,
  ChevronRight,
  FileText,
  GitBranch,
  Inbox,
  LockKeyhole,
  Monitor,
  Plus,
  Repeat2,
  Search,
  Settings,
  ShieldCheck,
  ShieldHalf,
  SquarePen,
  X,
} from 'lucide-react'
import { WinBar, Projects, ArchiveLink, link } from '../../components/shell/Windows'
import { ProjectIcon } from '../../components/shell/kit'
import '../../styles/multi.css'
import '../modes/firstRun.css'
import '../modes/direct.css'
import { Brand } from '../modes/SetupShell'
import { ModeTabs } from '../modes/SessionModes'
import type { Mode } from '../modes/types'
import '../modes/modelPicker.css'
import ScopeFocus from '../modes/ScopeFocus'
import { Batch } from './Batch'
import { Picker, AgentIcon } from './Picker'
import { Rules } from './Rules'
import {
  display,
  agents,
  assignments,
  workspaces as repos,
  plainDirectory,
  managed,
  sources,
  description,
  reports,
  zone,
  permitted,
} from './fixtures'
import { evaluate, pick, eligible } from './policy'
import './guardrails.css'

type Popup = 'models' | 'project' | 'report' | 'effort' | null
const nav = [
  [SquarePen, '新建会话', 'N'],
  [Search, '搜索', 'K'],
  [Inbox, '待处理'],
  [Bot, '我的 Bot'],
  [Boxes, 'Agent 中心'],
] as const
const example = '检查登录超时后无法重新登录的问题，并补充回归测试。'
const sceneIds = [
  'sensitive',
  'allowed',
  'policy',
  'blocked',
  'bot',
  'unknown',
  'stale',
  'busy',
  'plain',
]
const scene = () =>
  sceneIds.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'sensitive'
function Prototype({ start }: { start: string }) {
  const initial =
    start === 'plain'
      ? repos.indexOf(plainDirectory)
      : start === 'unknown'
        ? 3
        : ['sensitive', 'busy'].includes(start)
          ? 1
          : 0
  const [project, setProject] = useState(initial)
  const [rules, show] = useState(start === 'policy')
  const [bot, toggleBot] = useState(start === 'bot')
  const [popup, open] = useState<Popup>(
    ['blocked', 'bot', 'policy'].includes(start) ? null : 'models',
  )
  const [agent, selectAgent] = useState(0)
  const [fixed, setFixed] = useState(start === 'blocked' ? assignments[2].id : '')
  const [attachment, attach] = useState<number | null>(start === 'blocked' ? 0 : null)
  const [draft, editDraft] = useState(
    start === 'blocked' ? '结合这份分析文档，检查登录页的错误处理逻辑。' : example,
  )
  const [origins, remember] = useState<number[]>([])
  const [notice, notify] = useState('')
  const [effort, eff] = useState('高')
  const [mode, changeMode] = useState<Mode>('single')
  const [busy, setBusy] = useState(start === 'busy')
  const policy = { ...managed, current: start !== 'stale' }
  const report = attachment === null ? null : reports[attachment]
  const scope = sources([...origins, project, ...(report ? [report.p] : [])])
  const state = evaluate(scope, policy)
  const allowed = state === 'allowed'
  const plain = repos[project] === plainDirectory
  const pool = (i: number) =>
    agents[i].routes.map((r) => ({
      ...r,
      available: r.available && (!busy || r.zone !== 'internal'),
    }))
  const next = (i: number) => pick(scope, policy, pool(i))
  const manual = pool(agent).find((r) => r.id === fixed)
  const blocked =
    mode === 'single' &&
    (manual
      ? !eligible(scope, policy, manual)
      : !agents[agent].routes.some((r) => eligible(scope, policy, r)))
  const participants = agents.map((a, i) => ({ ...a, i, model: next(i) }))
  const chosen = blocked ? null : manual ? (manual.available ? manual : null) : next(agent)
  const details = () => {
    open(null)
    show(true)
  }
  function toggle(kind: Popup) {
    notify('')
    open(popup === kind ? null : kind)
  }
  function select(i: number, id: string) {
    const route = agents[i].routes.find((r) => r.id === id)
    if (
      id
        ? !route || !eligible(scope, policy, route)
        : !agents[i].routes.some((r) => eligible(scope, policy, r))
    )
      return
    selectAgent(i)
    setFixed(id)
    open(null)
    notify('')
  }
  function switchProject(p: number) {
    toggleBot(false)
    setProject(p)
    open(null)
    show(false)
    notify('')
  }
  function newSession(p: number) {
    switchProject(p)
    setFixed('')
    selectAgent(0)
    attach(null)
    remember([])
    editDraft(example)
    changeMode('single')
  }
  function changeReport(n: number | null) {
    attach(n)
    open(null)
    notify('')
  }
  function changeText(next: string) {
    // A draft typed in a restricted project cannot be declassified by switching projects.
    if (!next) remember([])
    else remember((old) => [...new Set([...old, project, ...(report ? [report.p] : [])])])
    editDraft(next)
    notify('')
  }
  function send() {
    open(null)
    // Fresh preflight for the preview. This does not call an actual Agent.
    if (!draft.trim() || blocked) return
    const candidates =
      mode === 'single' ? [chosen] : participants.map((a) => a.model).filter(Boolean)
    if (mode !== 'single' && candidates.length < 2) {
      notify('可用 Agent 不足 2 个，无法启动。')
      return
    }
    if (candidates.some((r) => !r || !r.available || !eligible(scope, policy, r))) {
      notify('正在等待符合策略的模型，不会切换到受限模型。')
      return
    }
    notify(
      '分配预览 · ' +
        candidates.map((r) => r && display(r) + '（' + zone(r) + '）').join('、') +
        '。未发送实际请求。',
    )
  }
  useEffect(() => {
    const keyboard = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        open(null)
        notify('')
      }
      if (event.ctrlKey && event.key === 'Enter' && !bot && !rules) send()
    }
    document.addEventListener('keydown', keyboard)
    return () => document.removeEventListener('keydown', keyboard)
  })
  function outside(event: MouseEvent) {
    if (!(event.target instanceof Element)) return
    const target = event.target
    if (!target.closest('.gr-pop')) open(null)
    // Selecting a workspace in the gallery keeps its simulated draft and sources.
    const button = target.closest('button')
    if (!button) return
    if (button.closest('.winProject') && !button.closest('.wExp')) {
      const part = button.closest('.winPart')
      if (!part) return
      const index = Array.from(document.querySelectorAll('.winPart')).indexOf(part)
      if (!repos[index]) return
      button.closest('.wEdit') ? newSession(index) : switchProject(index)
      event.preventDefault()
      event.stopPropagation()
    }
  }
  const mixedSource = report && !permitted(report.p, policy) ? repos[report.p].name : undefined
  const info =
    state === 'unknown'
      ? '来源待核验'
      : state === 'stale'
        ? '策略已过期'
        : allowed
          ? plain
            ? '普通目录'
            : '白名单仓库'
          : !permitted(project, policy)
            ? '敏感仓库'
            : '含敏感来源'
  const changeToInternal = () => {
    const internal = pool(0).filter((a) => a.zone === 'internal')
    const target = pick(scope, policy, internal) ?? internal[0]
    if (!target) return
    selectAgent(0)
    setFixed(target.id)
    open(null)
    notify('已切换到 ' + display(target) + '（内部）。草稿已保留，请确认后发送。')
  }
  const navTo = (n: number) => {
    if (n === 3) {
      open(null)
      toggleBot(true)
    } else if (n === 0) {
      if (bot) toggleBot(false)
      else newSession(project)
    } else
      link(n === 4 ? 'modes.html#center' : n === 1 ? 'thread.html#search' : 'thread.html#inbox')
  }
  return (
    <div className="desk fr-desk gr-root" onClickCapture={outside}>
      <div className="app fr-home dr-shell">
        <WinBar group={bot ? '我的 Bot' : repos[project].name} page={bot ? '小汐' : '新建会话'} />
        <aside>
          <div className="navlist">
            {nav.map(([Icon, label, shortcut], i) => (
              <button
                key={i}
                className={i === (bot ? 3 : 0) ? 'active' : ''}
                onClick={() => navTo(i)}
              >
                <Icon />
                {label}
                {shortcut && <kbd>Ctrl {shortcut}</kbd>}
              </button>
            ))}
          </div>
          <Projects />
          <ArchiveLink />
          <div className="profile">
            <div className="userpic">
              <i />
            </div>
            <strong>Alex Chen</strong>
            <button title="设置 · 安全护栏" onClick={details}>
              <Settings size={18} />
            </button>
          </div>
        </aside>
        <div className="workspace">
          {bot ? (
            <Batch policy={policy} details={details} />
          ) : (
            <>
              <div className="dr-top">
                <div className="push" />
                <ScopeFocus />
                <button className="dr-action" onClick={details}>
                  <ShieldCheck size={16} />
                  安全护栏
                </button>
              </div>
              <main className="dr-session" data-mode={mode}>
                <section>
                  <Brand />
                  <h1>今天想完成什么？</h1>
                  <div className="dr-context">
                    <div className="dr-relative gr-pop">
                      <button
                        aria-label="切换项目"
                        aria-expanded={popup === 'project'}
                        onClick={() => toggle('project')}
                      >
                        <ProjectIcon icon={project} />
                        {repos[project].name}
                        <ChevronDown size={14} />
                      </button>
                      {popup === 'project' && (
                        <div className="gr-menu gr-project">
                          {repos.map((r, i) => (
                            <button key={r.name} onClick={() => switchProject(i)}>
                              <ProjectIcon icon={i} />
                              {r.name}
                              <span className="gr-fill" />
                              <small>{permitted(i, policy) ? '允许外部模型' : '仅内部模型'}</small>
                              {i === project && <Check size={15} />}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <i />
                    <span>
                      {plain ? (
                        <>
                          <Folder size={15} />非 Git
                        </>
                      ) : (
                        <>
                          <GitBranch size={15} />
                          main
                        </>
                      )}
                    </span>
                    <i />
                    <button
                      title={description(scope, policy)}
                      className={'gr-scope ' + (allowed ? 'allowed' : '')}
                      onClick={details}
                    >
                      {allowed ? <ShieldCheck size={15} /> : <ShieldHalf size={15} />}
                      {info} · {allowed ? '可用外部模型' : '仅内部模型'} <ChevronRight size={13} />
                    </button>
                  </div>
                  <ModeTabs
                    mode={mode}
                    change={(m) => {
                      changeMode(m)
                      open(null)
                      notify('')
                    }}
                  />
                  {mode !== 'single' && (
                    <div className="gr-members">
                      {participants.map((a) => (
                        <div key={a.name}>
                          <span className="gr-row">
                            <AgentIcon index={a.i} />
                            {a.name}
                          </span>
                          <small>{a.model ? display(a.model) : '没有符合策略的可用模型'}</small>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className={'dr-input' + (blocked ? ' gr-locked' : '')}>
                    {report && (
                      <div className="gr-attach">
                        <FileText size={16} />
                        {report.name}
                        <span>{repos[report.p].name}</span>
                        <button onClick={() => changeReport(null)} title="移除附件">
                          <X size={14} />
                        </button>
                      </div>
                    )}
                    <textarea
                      aria-label="任务"
                      value={draft}
                      placeholder="描述你想完成的任务…"
                      onChange={(e) => changeText(e.target.value)}
                      onFocus={() => open(null)}
                    />
                    <div className="dr-buttons">
                      <div className="dr-relative gr-pop">
                        <button
                          className="dr-plus"
                          title="添加分析文档"
                          onClick={() => toggle('report')}
                        >
                          <Plus size={18} />
                        </button>
                        {popup === 'report' && (
                          <div className="gr-menu gr-project">
                            <div className="gr-caption">从本地会话添加文档</div>
                            {reports.map((r, i) => (
                              <button key={i} onClick={() => changeReport(i)}>
                                <FileText size={15} />
                                {r.name}
                                <span className="gr-fill" />
                                <small>{repos[r.p].name}</small>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                      {mode === 'single' ? (
                        <div className="dr-relative gr-pop">
                          <button
                            className={
                              'dr-picked' +
                              (popup === 'models' ? ' open' : '') +
                              (fixed ? '' : ' dr-rotate')
                            }
                            aria-label="选择 Agent 和模型"
                            aria-expanded={popup === 'models'}
                            onClick={() => toggle('models')}
                          >
                            <AgentIcon index={agent} />
                            {agents[agent].name}
                            <i />
                            {!manual && <Repeat2 size={16} />}
                            {manual?.name ?? '自动轮询'}
                            {blocked && <LockKeyhole size={13} />}
                            <ChevronDown size={15} />
                          </button>
                          {popup === 'models' && (
                            <Picker {...{ agent, scope, policy, fixed, select, details, busy }} />
                          )}
                        </div>
                      ) : (
                        <span className="gr-multi">
                          {mode === 'compare' ? '并行对比' : '团队协作'} ·{' '}
                          {participants.filter((p) => p.model).length} 个 Agent 可用
                        </span>
                      )}
                      <div className="dr-relative gr-pop">
                        <button className="gr-effort" onClick={() => toggle('effort')}>
                          <ChartNoAxesColumn size={15} />
                          推理强度 {effort}
                          <ChevronDown size={13} />
                        </button>
                        {popup === 'effort' && (
                          <div className="gr-menu gr-efforts">
                            {['低', '中', '高'].map((v) => (
                              <button
                                key={v}
                                onClick={() => {
                                  eff(v)
                                  open(null)
                                }}
                              >
                                {v}
                                {v === effort && <Check size={15} />}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="push" />
                      <button
                        className="dr-send"
                        aria-label="发送"
                        disabled={
                          blocked ||
                          !draft.trim() ||
                          (mode !== 'single' && participants.filter((p) => p.model).length < 2)
                        }
                        onClick={send}
                      >
                        <ArrowUp size={19} />
                      </button>
                    </div>
                  </div>
                  <div className="dr-details">
                    <Monitor size={15} />
                    本地环境
                    <i />
                    <ShieldCheck size={15} />
                    默认权限
                    {!blocked && mode === 'single' && (
                      <span className="dr-estimate">
                        预计使用 <b>{display(chosen)}</b>
                        {chosen && <span className={'gr-kind ' + chosen.zone}>{zone(chosen)}</span>}
                      </span>
                    )}
                    {blocked && (
                      <span className="gr-end gr-row">
                        <LockKeyhole size={13} />
                        尚未发送
                      </span>
                    )}
                  </div>
                  {blocked && (
                    <div className="gr-block gr-row" role="alert">
                      <span className="gr-lockicon">
                        <LockKeyhole size={18} />
                      </span>
                      <div>
                        <strong>当前会话不能使用外部模型</strong>
                        <p>
                          {state === 'unknown'
                            ? '无法核验全部内容的来源。'
                            : state === 'stale'
                              ? '仓库白名单已过期。'
                              : mixedSource
                                ? '附件来自敏感仓库 ' + mixedSource + '。'
                                : '会话包含未列入白名单的仓库内容。'}
                          草稿已保留，切换后可继续编辑。
                        </p>
                      </div>
                      <span className="gr-fill" />
                      <button className="gr-primary" onClick={changeToInternal}>
                        切换到内部模型
                      </button>
                    </div>
                  )}
                  {busy && mode === 'single' && !chosen && !blocked && (
                    <button className="gr-sim" onClick={() => setBusy(false)}>
                      演示内部模型恢复空闲
                    </button>
                  )}
                  {mode !== 'single' && participants.filter((a) => a.model).length < 2 && (
                    <p className="gr-hint">
                      当前只有一个可用的 Agent，请接入更多提供内部模型的 Agent。
                    </p>
                  )}
                  {notice && (
                    <div className="gr-status gr-row" role="status">
                      <ShieldCheck size={16} />
                      {notice}
                      <span className="gr-fill" />
                      <button title="关闭提示" onClick={() => notify('')}>
                        <X size={14} />
                      </button>
                    </div>
                  )}
                </section>
              </main>
            </>
          )}
        </div>
        {rules && (
          <Rules
            includePlain={start !== 'policy' || plain}
            policy={policy}
            close={() => show(false)}
            choose={(p) => {
              if (bot) newSession(p)
              else switchProject(p)
            }}
          />
        )}
      </div>
    </div>
  )
}
function App() {
  const [start, set] = useState(scene)
  useEffect(() => {
    const fn = () => set(scene())
    window.addEventListener('hashchange', fn)
    return () => window.removeEventListener('hashchange', fn)
  }, [])
  return <Prototype key={start} start={start} />
}
createRoot(document.getElementById('root')!).render(<App />)
