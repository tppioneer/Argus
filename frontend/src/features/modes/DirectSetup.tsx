import React, { useState, useEffect, useRef } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  Bot,
  Boxes,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronsUpDown,
  CircleCheck,
  Ellipsis,
  GitBranch,
  History,
  Inbox,
  ChartNoAxesColumn,
  Monitor,
  PanelLeft,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  SquarePen,
  Star,
  Unplug,
  X,
} from 'lucide-react'
import openai from '@lobehub/icons-static-svg/icons/openai.svg'
import zai from '@lobehub/icons-static-svg/icons/zai.svg'
import deepseek from '@lobehub/icons-static-svg/icons/deepseek-color.svg'
import claude from '@lobehub/icons-static-svg/icons/claude-color.svg'
import { Brand, Frame } from './SetupShell'
import { WinBar, Projects, ArchiveLink } from '../../components/shell/Windows'
import { projects } from '../history/model.ts'
import { ProjectIcon } from '../../components/shell/kit'
import './firstRun.css'
import './direct.css'
import { ModeTabs, Participants, ModePreview } from './SessionModes'
import {
  AUTO,
  canAssign,
  sessionPool,
  resolveAssignment,
  type SessionGuard,
  type SessionPool,
} from './sessionPool'
import { guardrailsEnabled } from '../guardrails/config'
import {
  assignments as enterpriseRoutes,
  managed,
  routeFor,
  source,
  sources,
  workspaces,
} from '../guardrails/catalog'
import { evaluate } from '../guardrails/policy'
import { Rules } from '../guardrails/Rules'
import enterprise from './enterprise.svg'
import {
  ScopeBadge,
  Attachment,
  ReportPicker,
  Interception,
  zoneLabel,
  type Report,
} from './GuardedSession'
import { ModelPicker } from './ModelPicker'
import ScopeFocus from './ScopeFocus'

import type {
  Activity,
  Agent,
  AgentPreference,
  HistoryScope,
  Mode,
  OpenPage,
  Plan,
  Profile,
} from './types'

type SetupProps = {
  open: OpenPage
  botShell?: boolean
  waiting?: number
  startSession?: boolean
  initialCenter?: boolean
  initialMode?: Mode
  example?: boolean
  initialTask?: string
  sampleAgents?: Agent[]
  activity?: Activity
}
type AgentControls = {
  catalog: Agent[]
  prefs: Profile['prefs']
  logged: boolean
  login: (setup: boolean) => void
  edit: (agent: Agent) => void
  busy: string
  rescan: () => void
  showScope: () => void
}
type SelectProps = AgentControls & {
  active: string[]
  setActive: (ids: string[]) => void
  done: () => void
  returning: boolean
  skip: () => void
  historyScope: HistoryScope
}
type CenterProps = AgentControls & {
  agents: Agent[]
  defaultId: string | null
  makeDefault: (id: string) => void
  add: (id: string) => void
  remove: (id: string) => void
  setMain: (agent: Agent, model: string) => void
}
type WorkspaceProps = {
  page: string
  go: OpenPage
  agents: Agent[]
  defaultId: string | null
  prefs: Profile['prefs']
  choose: () => void
  notice: string
  ask: (message: string) => void
  children: React.ReactNode
  open: OpenPage
  botShell: boolean
  waiting: number
  initialMode: Mode
  initialTask: string
  autoExample: boolean
  sessions: Activity[0]
  setSessions: Activity[1]
}
const enterpriseAgent: Agent = {
  id: 'enterprise',
  name: '企业 Agent',
  vendor: '内部平台',
  icon: enterprise,
  tint: '#edf5ff',
  models: enterpriseRoutes.map((r) => r.name),
}
export const directAgents: Agent[] = [
  ...(guardrailsEnabled ? [enterpriseAgent] : []),
  {
    id: 'codex',
    name: 'Codex',
    vendor: 'OpenAI',
    icon: openai,
    tint: '#f0f2f6',
    models: ['GPT-5.4', 'GPT-5.3-Codex', 'GPT-5.4 mini'],
  },
  {
    id: 'zcode',
    name: 'ZCode',
    vendor: 'Z.ai',
    icon: zai,
    tint: '#f0f2f6',
    models: ['GLM-5.1', 'GLM-5', 'GLM-4.7', 'GLM-4.5-Air'],
  },
  {
    id: 'deepseek',
    name: 'DeepSeek Harness',
    vendor: 'DeepSeek',
    icon: deepseek,
    tint: '#eaf1ff',
    models: ['DeepSeek V4 Pro', 'DeepSeek V4 Flash'],
  },
  {
    id: 'claude',
    name: 'Claude Code',
    vendor: 'Anthropic',
    icon: claude,
    tint: '#fff0e9',
    models: ['Claude Sonnet 4.6', 'Claude Opus 4.6', 'Claude Haiku 4.5'],
  },
]
const key = 'argus.direct.selection.focus-example.v2'
export const catalogById = Object.fromEntries(directAgents.map((a) => [a.id, a]))
const preset = (a: Agent) => ({ models: a.models, main: a.models[0] })
const standard = (agents = directAgents) => Object.fromEntries(agents.map((a) => [a.id, preset(a)]))
const sampleTask = '检查登录超时后无法重新登录的问题，并补充回归测试。'
function demoProfile() {
  const prefs = standard()
  prefs.zcode = { models: catalogById.zcode.models.slice(0, 3), main: 'GLM-5' }
  const connected = ['codex', 'zcode', 'deepseek']
  if (guardrailsEnabled) connected.unshift(enterpriseAgent.id)
  return { connected, defaultId: connected[0], logged: false, prefs }
}
const empty: Profile = { connected: [], defaultId: null, logged: false, prefs: standard() }
function read(): Profile | null {
  try {
    const data: Profile | null = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (!data || !Array.isArray(data.connected)) return null
    // Existing profiles predate this optional connection. Retain unrelated selections
    // when switching deployments without silently connecting a new Agent.
    if (guardrailsEnabled) data.prefs.enterprise ??= preset(enterpriseAgent)
    else if (data.connected.includes(enterpriseAgent.id)) {
      data.connected = data.connected.filter((id) => id !== enterpriseAgent.id)
      if (data.defaultId === enterpriseAgent.id) data.defaultId = data.connected[0] ?? null
    }
    if (data.connected.some((id) => !Object.hasOwn(catalogById, id))) return null
    if (data.connected.length && (!data.defaultId || !data.connected.includes(data.defaultId)))
      return null
    for (const a of directAgents) {
      const pref = data.prefs[a.id]
      if (!pref.models.includes(pref.main) || pref.models.some((m) => !a.models.includes(m)))
        return null
    }
    return data
  } catch {
    return null
  }
}
function Mark({ agent: a, size = 19 }: { agent: Agent; size?: number }) {
  return <img alt="" width={size} height={size} src={a.icon} />
}
function Logo({ agent: a, size = 32 }: { agent: Agent; size?: number }) {
  return (
    <span className="dr-logo" style={{ backgroundColor: a.tint }}>
      <Mark agent={a} size={size} />
    </span>
  )
}
function ModelDialog({
  agent: a,
  config,
  close,
  save,
}: {
  agent: Agent
  config: AgentPreference
  close: () => void
  save: (next: AgentPreference) => void
}) {
  const [draft, set] = useState(config)
  const { models, main } = draft
  const box = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = box.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])
  function toggle(model: string) {
    const next = a.models.filter((m) => (m === model ? !models.includes(m) : models.includes(m)))
    if (!next.length) return
    set({ models: next, main: next.includes(main) ? main : next[0] })
  }
  return (
    <dialog
      ref={box}
      aria-labelledby="dr-title"
      className="dr-popup"
      onCancel={close}
      onClick={(e) => {
        if (e.target === box.current) close()
      }}
    >
      <div className="dr-content">
        <header>
          <Logo agent={a} size={29} />
          <div>
            <h2 id="dr-title">{a.name} 模型设置</h2>
            <p>勾选要在 Argus 中使用的模型，点星标设为默认。</p>
          </div>
          <span className="push" />
          <button aria-label="关闭" onClick={close}>
            <X size={17} />
          </button>
        </header>
        <div className="dr-caption">
          可用模型
          <span>
            {models.length} / {a.models.length}
          </span>
          <div className="push" />
          <button onClick={() => set(preset(a))}>
            <History size={14} />
            沿用 {a.name} 默认设置
          </button>
        </div>
        <div className="dr-picks">
          {a.models.map((m) => {
            const active = models.includes(m),
              checked = m === main
            return (
              <div key={m} className={active ? 'on' : ''}>
                <button
                  className="dr-select"
                  role="checkbox"
                  aria-checked={active}
                  onClick={() => toggle(m)}
                  aria-label={m}
                  disabled={active && models.length === 1}
                >
                  <span>{active && <Check size={13} />}</span>
                  <Mark agent={a} size={20} />
                  <b>{m}</b>
                  {guardrailsEnabled && <small>{zoneLabel[routeFor(a.id, m).zone]}</small>}
                </button>
                {active && (
                  <button
                    className={'dr-star ' + (checked ? 'is-star' : '')}
                    onClick={() => set({ models, main: m })}
                    aria-pressed={checked}
                    aria-label={'将 ' + m + ' 设为默认'}
                    title="设为默认模型"
                  >
                    {checked && '默认'}
                    <Star size={17} fill={checked ? 'currentColor' : 'none'} />
                  </button>
                )}
              </div>
            )
          })}
        </div>
        <div className="dr-limit">
          <ShieldCheck size={15} />
          只更改 Argus 的偏好设置，保留 {a.name} 原配置。
        </div>
        <div className="dr-footer">
          <button onClick={close}>取消</button>
          <button className="primary" onClick={() => save(draft)}>
            保存设置
          </button>
        </div>
      </div>
    </dialog>
  )
}
const scopeNames = { projects: '仅已添加的项目', all: '全部项目', off: '不索引历史会话' }
function HistoryDialog({
  scope,
  close,
  save,
}: {
  scope: HistoryScope
  close: () => void
  save: (scope: HistoryScope) => void
}) {
  const [enabled, toggle] = useState(scope !== 'off')
  const [choice, pick] = useState<HistoryScope>(scope === 'all' ? 'all' : 'projects')
  const box = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = box.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])
  return (
    <dialog
      ref={box}
      aria-labelledby="dr-history-title"
      className="dr-popup dr-history"
      onCancel={close}
      onClick={(e) => {
        if (e.target === box.current) close()
      }}
    >
      <div className="dr-content">
        <header>
          <Logo agent={catalogById.codex} size={29} />
          <div>
            <h2 id="dr-history-title">Codex 历史会话</h2>
            <p>接入后，历史会话默认折叠在所属项目下。</p>
          </div>
          <span className="push" />
          <button aria-label="关闭" onClick={close}>
            <X size={17} />
          </button>
        </header>
        <button
          type="button"
          className="dr-index"
          role="switch"
          aria-label="在本机建立会话索引"
          aria-checked={enabled}
          onClick={() => toggle(!enabled)}
        >
          <span>
            <b>在本机建立会话索引</b>
            <small>同步标题、项目路径和最近对话时间。</small>
          </span>
          <span className="dr-index-toggle" aria-hidden="true">
            <i />
          </span>
        </button>
        <div className="dr-caption" id="dr-history-label">
          同步范围
        </div>
        <div className="dr-history-scope" role="radiogroup" aria-labelledby="dr-history-label">
          {(
            [
              ['projects', '仅显示已加入 Argus 的项目及其历史会话。'],
              ['all', '也包含尚未加入 Argus 的本机项目。'],
            ] as const
          ).map(([key, note]) => (
            <button
              key={key}
              role="radio"
              aria-checked={choice === key}
              aria-label={scopeNames[key]}
              disabled={!enabled}
              onClick={() => pick(key)}
            >
              <i />
              <span>
                <b>
                  {scopeNames[key]}
                  {key === 'projects' && <em>推荐</em>}
                </b>
                <small>{note}</small>
              </span>
            </button>
          ))}
        </div>
        <div className="dr-limit">
          <ShieldCheck size={16} />
          {enabled
            ? '打开时才读取会话正文，原始记录保留在 Codex。'
            : '仅接入 Codex，不读取历史会话。'}
        </div>
        <div className="dr-footer">
          <button onClick={close}>取消</button>
          <button className="primary" onClick={() => save(enabled ? choice : 'off')}>
            保存设置
          </button>
        </div>
      </div>
    </dialog>
  )
}
function FirstScan({ catalog }: { catalog: Agent[] }) {
  const orbits = [
    [-134, -49, 60],
    [158, -109, 56],
    [109, 92, 54],
    [-149, 121, 48],
  ]
  return (
    <Frame phase="dr-first">
      <main className="fr-radar" role="status">
        <div className="fr-scan" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
          <div className="fr-ray" />
          <Brand />
          {catalog.slice(0, orbits.length).map((a, i) => {
            const [x, y, w] = orbits[i]
            return (
              <div
                className="fr-orbit"
                key={a.id}
                title={a.name}
                style={{
                  left: 'calc(50% + ' + x + 'px)',
                  top: 'calc(50% + ' + y + 'px)',
                  width: w,
                  height: w,
                }}
              >
                <Mark agent={a} size={Math.round(w * 0.56)} />
              </div>
            )
          })}
        </div>
        <h1>欢迎使用 Argus</h1>
        <p>正在检测本机已安装的 Agent…</p>
        <div className="fr-meter">
          <i />
        </div>
      </main>
    </Frame>
  )
}
function SelectAgents({
  catalog,
  prefs,
  logged,
  login,
  active,
  setActive,
  edit,
  done,
  busy,
  rescan,
  returning,
  skip,
  historyScope,
  showScope,
}: SelectProps) {
  const toggle = (id: string) =>
    setActive(active.includes(id) ? active.filter((v) => v !== id) : [...active, id])
  return (
    <Frame
      phase="dr-first"
      skip={skip}
      returning={returning}
      foot="沿用本机 Agent 的登录和模型配置，Argus 不会改写原设置。"
    >
      <main className="dr-choose">
        <Brand />
        <h1>接入本机 Agent</h1>
        <p>检测到 {catalog.length} 个 Agent，选择后即可使用已有配置。</p>
        <div className="dr-cards">
          {catalog.map((a) => {
            const selected = active.includes(a.id),
              needs = a.id === 'claude' && !logged
            return (
              <section
                key={a.id}
                className={'dr-card ' + (selected ? 'picked ' : '') + (needs ? 'needs' : '')}
              >
                <button
                  role="checkbox"
                  aria-checked={selected}
                  aria-label={a.name}
                  className="dr-pick"
                  disabled={needs}
                  onClick={() => toggle(a.id)}
                >
                  {!needs && <span className="fr-tick">{selected && <Check size={14} />}</span>}
                  <Logo agent={a} size={37} />
                  <strong>{a.name}</strong>
                  <span className="dr-ready">
                    <i />
                    {needs ? '需要登录' : prefs[a.id].models.length + ' 个模型可用'}
                  </span>
                </button>
                <div className="dr-card-bottom">
                  {needs ? (
                    <button className="dr-login" disabled={!!busy} onClick={() => login(true)}>
                      {busy === 'login' ? '正在登录…' : '前往登录'}
                      <ArrowUpRight size={15} />
                    </button>
                  ) : (
                    <button
                      className="dr-edit"
                      aria-label={'设置 ' + a.name + ' 的模型'}
                      onClick={() => edit(a)}
                    >
                      {prefs[a.id].main}
                      <ChevronsUpDown size={15} />
                    </button>
                  )}
                </div>
              </section>
            )
          })}
        </div>
        <div className="dr-index-row">
          {active.includes('codex') && (
            <button className="dr-import" onClick={showScope} aria-label="选择 Codex 历史会话范围">
              <History size={17} />
              <b>Codex 历史会话</b>
              <i />
              <span>{scopeNames[historyScope]}</span>
              <strong>
                选择范围
                <ChevronRight size={15} />
              </strong>
            </button>
          )}
        </div>
        <button className="primary fr-cta" onClick={done} disabled={!active.length || !!busy}>
          {returning
            ? '保存选择'
            : active.length
              ? '接入 ' + active.length + ' 个 Agent'
              : '选择 Agent 后继续'}
          <ArrowRight size={17} />
        </button>
        <button className="dr-scan" onClick={rescan} disabled={!!busy}>
          <RefreshCw size={14} className={busy === 'scan' ? 'dr-spin' : ''} />
          {busy === 'scan' ? '正在检测…' : '重新检测'}
        </button>
      </main>
    </Frame>
  )
}
function AgentCenter({
  catalog,
  agents,
  defaultId,
  makeDefault,
  prefs,
  edit,
  logged,
  login,
  add,
  remove,
  setMain,
  busy,
  rescan,
  showScope,
}: CenterProps) {
  const [menu, show] = useState<string | null>(null)
  const toggle = (id: string) => show((old) => (old === id ? null : id))
  useEffect(() => {
    const fn = (e: KeyboardEvent) => {
      if (e.key === 'Escape') show(null)
    }
    window.addEventListener('keydown', fn)
    return () => window.removeEventListener('keydown', fn)
  }, [])
  const others = catalog.filter((a) => !agents.includes(a))
  return (
    <main className="dr-center">
      {menu && (
        <button className="dr-close-menu" aria-label="收起菜单" onClick={() => show(null)} />
      )}
      <div className="dr-center-title">
        <h1>Agent 中心</h1>
        <div className="push" />
        <button className="dr-scan" onClick={rescan} disabled={!!busy}>
          <RefreshCw size={15} className={busy === 'scan' ? 'dr-spin' : ''} />
          {busy === 'scan' ? '正在检测…' : '重新检测'}
        </button>
      </div>
      <div className="dr-group-label">
        已接入 <span>{agents.length}</span>
      </div>
      <div className="dr-box">
        {!agents.length && <div className="dr-empty">选择下方的 Agent 即可开始。</div>}
        {agents.map((a) => (
          <div key={a.id} className="dr-agent">
            <Logo agent={a} size={29} />
            <div className="dr-title">
              <b>
                {a.name}
                {a.id === defaultId && <small>默认 Agent</small>}
              </b>
              <span>
                <i />
                {a.vendor} · {prefs[a.id].models.length} 个模型已启用
              </span>
            </div>
            <div className="push" />
            <div className="dr-relative">
              <button className="dr-current" title="默认模型" onClick={() => toggle('main' + a.id)}>
                {prefs[a.id].main}
                <ChevronsUpDown size={15} />
              </button>
              {menu === 'main' + a.id && (
                <div className="dr-menu">
                  <span>默认模型</span>
                  {prefs[a.id].models.map((m) => (
                    <button
                      key={m}
                      onClick={() => {
                        setMain(a, m)
                        show(null)
                      }}
                    >
                      {m}
                      {m === prefs[a.id].main && <Check size={15} />}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <button
              className="dr-config"
              aria-label={'管理 ' + a.name + ' 的模型'}
              onClick={() => edit(a)}
            >
              管理模型
            </button>
            <div className="dr-relative">
              <button
                className="dr-more"
                aria-label={a.name + ' 更多操作'}
                onClick={() => toggle('more' + a.id)}
              >
                <Ellipsis size={19} />
              </button>
              {menu === 'more' + a.id && (
                <div className="dr-menu">
                  {a.id !== defaultId && (
                    <button
                      onClick={() => {
                        makeDefault(a.id)
                        show(null)
                      }}
                    >
                      设为默认 Agent
                      <Star size={15} />
                    </button>
                  )}
                  {a.id === 'codex' && (
                    <button
                      onClick={() => {
                        showScope()
                        show(null)
                      }}
                    >
                      历史会话范围
                      <History size={15} />
                    </button>
                  )}
                  <button
                    className="dr-red"
                    onClick={() => {
                      remove(a.id)
                      show(null)
                    }}
                  >
                    断开接入
                    <Unplug size={15} />
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
      {!!others.length && (
        <>
          <div className="dr-group-label">
            本机其他 Agent <span>{others.length}</span>
          </div>
          <div className="dr-box">
            {others.map((a) => {
              const needs = a.id === 'claude' && !logged
              return (
                <div key={a.id} className="dr-agent">
                  <Logo agent={a} size={29} />
                  <div className="dr-title">
                    <b>{a.name}</b>
                    <span>
                      <i className={needs ? 'amber' : ''} />
                      {a.vendor} · {needs ? '需要登录' : '可直接接入'}
                    </span>
                  </div>
                  <div className="push" />
                  <button
                    className="dr-connect"
                    disabled={!!busy}
                    onClick={() => (needs ? login(false) : add(a.id))}
                  >
                    {needs ? (
                      <>
                        {busy === 'login' ? '正在登录…' : '前往登录'}
                        <ArrowUpRight size={15} />
                      </>
                    ) : (
                      <>
                        接入
                        <Plus size={15} />
                      </>
                    )}
                  </button>
                </div>
              )
            })}
          </div>
        </>
      )}
      <div className="dr-limit">
        <ShieldCheck size={15} />
        模型来自各 Agent 已有配置。更改默认模型只影响 Argus 的新会话。
      </div>
    </main>
  )
}
function Workspace({
  page,
  go,
  agents,
  defaultId,
  prefs,
  choose,
  notice,
  ask,
  children,
  open,
  botShell,
  waiting,
  initialMode,
  initialTask,
  autoExample,
  sessions,
  setSessions,
}: WorkspaceProps) {
  const [sidebar, toggle] = useState(true)
  const projectNames = guardrailsEnabled ? workspaces.map((w) => w.name) : projects
  const [project, select] = useState(() => {
    const requested = new URLSearchParams(location.search).get('project')
    if (guardrailsEnabled && requested !== null && !/^\d+$/.test(requested)) return -1
    const n = Number(requested)
    if (projectNames[n]) return n
    // Never default an unrecognized requested workspace to a trusted repository.
    return guardrailsEnabled ? -1 : 0
  })
  const projectName = projectNames[project] ?? '未识别项目'
  const nonGit = guardrailsEnabled && source(project).nonGit === true
  const [draft, set] = useState(initialTask)
  const [report, attach] = useState<Report | null>(null)
  const [origins, remember] = useState<number[]>([])
  const [rules, showRules] = useState(false)
  const guard: SessionGuard | undefined = guardrailsEnabled
    ? {
        scope: sources([...origins, project, ...(report ? [report.p] : [])]),
        policy: managed,
        routeFor,
      }
    : undefined
  function editDraft(text: string) {
    set(text)
    // Keep origins of text composed in a restricted workspace even after a switch.
    // The pre-filled task is a generic example rather than repository content.
    if (guard)
      remember((prev) =>
        text ? [...new Set([...prev, project, ...(report ? [report.p] : [])])] : [],
      )
  }
  function clearDraft() {
    set('')
    remember([])
    attach(null)
  }
  const [mode, changeMode] = useState(initialMode)
  const [active, pick] = useState<string | null>(null)
  const [models, put] = useState<Record<string, string>>(() =>
    autoExample && defaultId ? { [defaultId]: AUTO } : {},
  )
  const [inspected, inspect] = useState<Plan | null>(null)
  const [excluded, exclude] = useState<string[]>([])
  const [lead, setLead] = useState<string | null>(null)
  const [effort, setEffort] = useState('高')
  const [popup, pop] = useState<string | null>(null)
  const [hovered, hover] = useState<string | null>(null)
  const current = agents.find((a) => a.id === active) || agents.find((a) => a.id === defaultId)
  const focused = agents.find((a) => a.id === hovered) || current
  const pools: Record<string, SessionPool> = Object.fromEntries(
    agents.map((a) => [a.id, sessionPool(a.id, prefs[a.id].models, sessions, guard)]),
  )
  const modelOf = (a: Agent) =>
    models[a.id] === AUTO || prefs[a.id].models.includes(models[a.id])
      ? models[a.id]
      : prefs[a.id].main
  const assign = (id: string, m: string) => put((old) => ({ ...old, [id]: m }))
  const selected = current && modelOf(current)
  const members =
    mode === 'single'
      ? current
        ? [current]
        : []
      : agents.filter((a) => !excluded.includes(a.id) && (!guard || pools[a.id].next))
  const leader =
    members.find((a) => a.id === lead) || members.find((a) => a === current) || members[0]
  const toggleMember = (id: string) =>
    exclude((list) => (list.includes(id) ? list.filter((v) => v !== id) : [...list, id]))
  const menu = popup === 'models'
  const picker = popup === 'project'
  const candidates = members.map((a) => resolveAssignment(a, modelOf(a), pools[a.id]))
  const assignments = candidates.filter((a) => a !== null)
  const launch =
    assignments.length === members.length &&
    members.length >= (mode === 'single' ? 1 : 2) &&
    draft.trim().length > 0
  const close = () => {
    pop(null)
    inspect(null)
  }
  const plan = {
    mode,
    project: projectName,
    draft,
    assignments,
    leader: leader?.id,
    effort,
    attachment: report?.name,
    nonGit,
  }
  const blocked = !!guard && assignments.length < members.length
  const internalAgent =
    blocked && mode === 'single'
      ? [current, ...agents].find(
          (a) => a && pools[a.id].models.some((m) => m.enabled && m.zone === 'internal'),
        )
      : undefined
  function useInternal() {
    if (!internalAgent) return
    const local = pools[internalAgent.id].models
      .filter((m) => m.enabled && m.zone === 'internal')
      .sort((a, b) => a.active - b.active)[0]
    if (!local) return
    pick(internalAgent.id)
    assign(internalAgent.id, local.name)
    close()
    ask('已切换到 ' + local.name + '（内部），请确认后发送。')
  }
  function simulate() {
    if (!launch) return
    if (guard && assignments.some((a) => !canAssign(a, guard))) {
      close()
      ask('模型授权或可用性已变化，请重新选择。')
      return
    }
    setSessions((old) => [{ ...plan, id: old.length + 1 }, ...old])
    clearDraft()
    close()
    ask('已模拟分配给 ' + assignments.map((a) => a.model).join('、'))
  }
  function finish() {
    setSessions((old) => old.map((s) => (s.id === inspected?.id ? { ...s, ended: true } : s)))
    close()
    ask('会话已结束，模型占用已释放')
  }
  const togglePopup = (id: string) => pop((old) => (old === id ? null : id))
  const switchMode = (next: Mode) => {
    changeMode(next)
    close()
  }
  const home = () => {
    go('session')
    close()
  }
  const center = () => {
    go('center')
    close()
  }
  const preview = () => ask('此原型可体验 Agent 接入和工作模式设置。')
  function resetSession() {
    clearDraft()
    pick(current && selected === AUTO ? current.id : null)
    put(Object.fromEntries(Object.entries(models).filter(([, m]) => m === AUTO)))
    exclude([])
    setLead(null)
    setEffort('高')
    switchMode('single')
    home()
  }
  useEffect(() => {
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') close()
    }
    function outside(e: PointerEvent) {
      if (e.target instanceof Element && !e.target.closest('.dr-relative,.sm-dialog'))
        pop((p) => (p === 'preview' ? p : null))
    }
    window.addEventListener('keydown', escape)
    document.addEventListener('pointerdown', outside)
    return () => {
      window.removeEventListener('keydown', escape)
      document.removeEventListener('pointerdown', outside)
    }
  }, [])
  const sideButton = (
    <button aria-label="切换侧边栏" onClick={() => toggle(!sidebar)}>
      <PanelLeft size={17} />
    </button>
  )
  return (
    <div className="desk fr-desk">
      <div className="app fr-home dr-shell">
        <WinBar
          group={page === 'center' ? null : projectName}
          project={projects[project] ? project : undefined}
          openGroup={projects[project] ? undefined : () => togglePopup('project')}
          page={page === 'center' ? 'Agent 中心' : '新建会话'}
        />
        {sidebar && (
          <aside>
            <div className="windowbar">
              <div className="traffic">
                <i />
                <i />
                <i />
              </div>
              {sideButton}
            </div>
            <div className="navlist">
              {(
                [
                  [SquarePen, '新建会话', 'session', 'N'],
                  [Search, '搜索', 'search', 'K'],
                  [Inbox, '待处理', 'inbox'],
                  [Bot, '我的 Bot', 'bot'],
                  [Boxes, 'Agent 中心', 'center'],
                ] as const
              ).map(([Icon, t, v, k]) => (
                <button
                  key={v}
                  className={page === v ? 'active' : ''}
                  onClick={() => {
                    if (v === 'session') {
                      page === 'center' ? home() : resetSession()
                    } else if (v === 'center') {
                      center()
                    } else if (open && (['batch', 'inbox', 'bot'].includes(v) || v === 'search'))
                      open(v)
                    else preview()
                  }}
                >
                  <Icon />
                  {t}
                  {k && <kbd>Ctrl {k}</kbd>}
                  {v === 'inbox' && botShell && waiting > 0 && <b className="count">{waiting}</b>}
                </button>
              ))}
            </div>
            <Projects>
              {sessions.map((s) => (
                <button
                  key={'run' + s.id}
                  className="thread sm-running"
                  onClick={() => {
                    inspect(s)
                    pop('preview')
                  }}
                  title={s.draft}
                >
                  <img src={s.assignments[0].icon} width="15" height="15" alt="" />
                  <span>{s.draft}</span>
                </button>
              ))}
            </Projects>
            <ArchiveLink />
            <div className="profile">
              <div className="userpic">
                <i />
              </div>
              <strong>Alex Chen</strong>
              <button title="管理接入" aria-label="管理接入" onClick={choose}>
                <Settings size={18} />
              </button>
            </div>
          </aside>
        )}
        <div className="workspace">
          <div className="dr-top">
            {!sidebar && sideButton}
            <div className="push" />
            <ScopeFocus />
            {guard && (
              <button className="dr-action" onClick={() => showRules(true)}>
                <ShieldCheck size={16} />
                安全护栏
              </button>
            )}
            {page === 'center' && (draft || mode !== 'single') && (
              <button className="sm-back" onClick={home}>
                <ArrowLeft size={15} />
                返回会话
              </button>
            )}
            {page === 'center' ? (
              <button className="dr-action" onClick={choose}>
                <Plus size={16} />
                接入 Agent
              </button>
            ) : (
              <button className="dr-action" onClick={center}>
                <Boxes size={16} />
                Agent 中心
              </button>
            )}
          </div>
          {page === 'center' ? (
            children
          ) : (
            <main className="dr-session" data-mode={mode} data-guarded={guard ? true : undefined}>
              <section>
                <Brand />
                <h1>今天想完成什么？</h1>
                <div className="dr-context">
                  <div className="dr-relative">
                    <button onClick={() => togglePopup('project')}>
                      {projects[project] ? <ProjectIcon icon={project} /> : <Monitor size={16} />}
                      {projectName}
                      <ChevronDown size={14} />
                    </button>
                    {picker && (
                      <>
                        <div className="dr-menu">
                          {projectNames.map((q, idx) => (
                            <button
                              key={q}
                              onClick={() => {
                                select(idx)
                                close()
                              }}
                            >
                              {q}
                              {project === idx && <Check size={14} />}
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                  {!nonGit && project >= 0 && (
                    <>
                      <i />
                      <span>
                        <GitBranch size={15} />
                        main
                      </span>
                    </>
                  )}
                  {guard && (
                    <ScopeBadge guard={guard} project={project} details={() => showRules(true)} />
                  )}
                </div>
                <ModeTabs mode={mode} change={switchMode} />
                {mode !== 'single' && (
                  <Participants
                    {...{
                      mode,
                      agents,
                      members,
                      pools,
                      nonGit,
                      modelOf,
                      assign,
                      toggle: toggleMember,
                      leader: leader?.id,
                      lead: setLead,
                      manage: center,
                    }}
                  />
                )}
                <div className="dr-input">
                  {report && <Attachment report={report} remove={() => attach(null)} />}
                  <textarea
                    value={draft}
                    onChange={(e) => editDraft(e.target.value)}
                    placeholder={
                      mode === 'single'
                        ? '描述你想完成的任务…'
                        : mode === 'compare'
                          ? '输入同一项任务，比较各个 Agent 的方案…'
                          : '描述团队目标，由主控 Agent 分配任务…'
                    }
                    aria-label="任务"
                  />
                  <div className="dr-buttons">
                    {guard ? (
                      <ReportPicker
                        visible={popup === 'report'}
                        toggle={() => togglePopup('report')}
                        select={(r) => {
                          attach(r)
                          close()
                        }}
                      />
                    ) : (
                      <button className="dr-plus" aria-label="添加附件" onClick={preview}>
                        <Plus size={18} />
                      </button>
                    )}
                    {mode !== 'single' ? (
                      <div className="sm-members">
                        <div className="sm-chips">
                          {members.map((a) => (
                            <span key={a.id}>
                              <Mark agent={a} size={15} />
                            </span>
                          ))}
                        </div>
                        {mode === 'team' && leader
                          ? leader.name + ' 主控'
                          : '已选 ' + members.length + ' 个 Agent'}
                      </div>
                    ) : current && focused ? (
                      <ModelPicker
                        {...{
                          agents,
                          current,
                          focused,
                          focus: hover,
                          currentModel: modelOf(current),
                          menu,
                          enabled: prefs[focused.id],
                          pools,
                          manage: center,
                          toggle: () => {
                            hover(current.id)
                            togglePopup('models')
                          },
                          select: (value) => {
                            pick(focused.id)
                            assign(focused.id, value)
                            close()
                          },
                        }}
                      />
                    ) : (
                      <button className="dr-picked" onClick={choose}>
                        接入 Agent
                      </button>
                    )}
                    <div className="dr-relative sm-level">
                      <button
                        className="sm-effort"
                        aria-label={'推理强度 ' + effort}
                        aria-expanded={popup === 'effort'}
                        onClick={() => togglePopup('effort')}
                      >
                        <ChartNoAxesColumn size={15} />
                        <span>推理强度</span>
                        {effort}
                        <ChevronDown size={14} />
                      </button>
                      {popup === 'effort' && (
                        <div className="dr-menu">
                          <span>推理强度</span>
                          {['低', '中', '高', '极高'].map((v) => (
                            <button
                              key={v}
                              aria-pressed={v === effort}
                              onClick={() => {
                                setEffort(v)
                                close()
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
                      aria-label={
                        mode === 'single' ? '发送' : mode === 'compare' ? '开始并行' : '开始协作'
                      }
                      className={'dr-send' + (mode === 'single' ? '' : ' sm-send')}
                      disabled={!launch}
                      onClick={() => pop('preview')}
                    >
                      {mode === 'compare' ? '开始并行' : mode === 'team' ? '开始协作' : ''}
                      <ArrowUp size={mode === 'single' ? 19 : 16} />
                    </button>
                  </div>
                </div>
                <div className="dr-details">
                  <Monitor size={15} />
                  本地环境
                  <i />
                  <ShieldCheck size={15} />
                  默认权限
                  {mode === 'single' && current && (selected === AUTO || guard) && (
                    <span className="dr-estimate" aria-live="polite">
                      {blocked ? (
                        '尚未发送'
                      ) : (
                        <>
                          预计使用 <b>{assignments[0]?.model || '等待空闲模型'}</b>
                          {assignments[0]?.zone && (
                            <b className={'dr-zone ' + assignments[0].zone}>
                              {zoneLabel[assignments[0].zone]}
                            </b>
                          )}
                        </>
                      )}
                    </span>
                  )}
                  <span className="sm-meter" title="演示上下文用量">
                    <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                      <circle cx="10" cy="10" r="7.5" stroke="#dfe6ef" strokeWidth="2.8" />
                      <circle
                        cx="10"
                        cy="10"
                        r="7.5"
                        stroke="currentColor"
                        strokeWidth="2.8"
                        strokeDasharray="16 48"
                        strokeLinecap="round"
                      />
                    </svg>
                    34% 上下文
                  </span>
                </div>
                {blocked && (
                  <Interception
                    message={
                      mode !== 'single'
                        ? '请更换受限模型，或取消勾选相应的参与者。'
                        : report && evaluate(source(report.p), managed) !== 'allowed'
                          ? '附件来自 ' +
                            workspaces[report.p].name +
                            '，只能使用内部模型。草稿已保留。'
                          : '当前选择没有符合策略的可用模型。草稿已保留。'
                    }
                    change={internalAgent ? useInternal : undefined}
                    manage={mode === 'single' ? center : undefined}
                  />
                )}
              </section>
            </main>
          )}
        </div>
        {rules && guard && (
          <Rules
            policy={guard.policy}
            close={() => showRules(false)}
            choose={(i) => {
              select(i)
              showRules(false)
              home()
            }}
          />
        )}
        {popup === 'preview' && (
          <ModePreview
            plan={inspected || plan}
            close={close}
            simulate={simulate}
            finish={finish}
            example={
              !inspected && mode !== 'single' && !guard
                ? () => open(mode === 'compare' ? 'compare-live' : 'team')
                : null
            }
          />
        )}
        {notice && (
          <div className="dr-notice" role="status">
            <CircleCheck size={17} />
            {notice}
          </div>
        )}
      </div>
    </div>
  )
}
export default function DirectSetup({
  open,
  botShell = false,
  waiting = 0,
  startSession = false,
  initialCenter = false,
  initialMode = 'single',
  example = false,
  initialTask = example ? sampleTask : '',
  sampleAgents,
  activity,
}: SetupProps) {
  const catalog = sampleAgents || directAgents
  const [initial] = useState<Profile | null>(() =>
    sampleAgents
      ? {
          connected: catalog.map((a) => a.id),
          defaultId: catalog[0].id,
          logged: true,
          prefs: standard(catalog),
        }
      : location.hash === '#onboard'
        ? null
        : read() || (startSession ? demoProfile() : null),
  )
  const localActivity = useState<Plan[]>([])
  const [sessions, setSessions] = activity || localActivity
  const [profile, setProfile] = useState(initial || empty)
  const [page, go] = useState(
    initialCenter ? 'center' : initial ? 'session' : startSession ? 'choose' : 'scan',
  )
  const [returning, back] = useState(false)
  const [selection, select] = useState(profile.connected)
  const [settings, set] = useState(profile.prefs)
  const [dialog, edit] = useState<Agent | null>(null)
  const [historyScope, setScope] = useState<HistoryScope>(profile.historyScope || 'projects')
  const [scopeVisible, setScopeVisible] = useState(false)
  const showScope = () => setScopeVisible(true)
  const saveScope = (value: HistoryScope) => {
    if (inSetup) setScope(value)
    else sync({ historyScope: value })
    setScopeVisible(false)
  }
  const [busy, wait] = useState('')
  const [notice, notify] = useState('')
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const agents = profile.connected
    .map((id) => catalog.find((a) => a.id === id))
    .filter((a) => a !== undefined)
  const inSetup = page === 'choose'
  const prefs = inSetup ? settings : profile.prefs
  const ask = (text: string) => {
    clearTimeout(timer.current)
    notify(text)
    timer.current = setTimeout(() => notify(''), 1850)
  }
  useEffect(() => () => clearTimeout(timer.current), [])
  useEffect(() => {
    if (page !== 'scan') return
    const scan = setTimeout(() => go('choose'), 1950)
    return () => clearTimeout(scan)
  }, [page])
  function sync(diff: Partial<Profile>) {
    const value = { ...profile, ...diff }
    setProfile(value)
    if (sampleAgents) return
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch {
      ask('无法写入浏览器存储，偏好仅在当前页面有效。')
    }
  }
  function update(id: string, pref: AgentPreference) {
    const next = { ...prefs, [id]: pref }
    if (inSetup) set(next)
    else sync({ prefs: next })
    edit(null)
  }
  function commit(ids: string[]) {
    sync({
      connected: ids,
      defaultId:
        profile.defaultId && ids.includes(profile.defaultId) ? profile.defaultId : ids[0] || null,
      prefs: settings,
      historyScope: ids.includes('codex') ? historyScope : 'off',
    })
    go(ids.length ? 'center' : 'session')
  }
  function login(isSetup: boolean) {
    wait('login')
    setTimeout(() => {
      if (isSetup) {
        setProfile((last) => ({ ...last, logged: true }))
        select((ids) => [...new Set([...ids, 'claude'])])
      } else sync({ logged: true })
      wait('')
    }, 520)
  }
  function rescan() {
    wait('scan')
    setTimeout(() => {
      wait('')
      if (!inSetup) ask('检测完成，发现 ' + catalog.length + ' 个 Agent')
    }, 620)
  }
  function choose() {
    back(true)
    set(profile.prefs)
    setScope(profile.historyScope || 'projects')
    select(profile.connected)
    go('choose')
  }
  function remove(id: string) {
    const connected = profile.connected.filter((k) => k !== id)
    sync({
      connected,
      defaultId: profile.defaultId === id ? connected[0] || null : profile.defaultId,
      ...(id === 'codex' ? { historyScope: 'off' } : {}),
    })
  }
  if (page === 'scan') return <FirstScan catalog={catalog} />
  return (
    <>
      {inSetup ? (
        <SelectAgents
          {...{
            catalog,
            prefs,
            historyScope,
            showScope,
            logged: profile.logged,
            login,
            active: selection,
            setActive: select,
            edit,
            done: () => commit(selection),
            busy,
            rescan,
            returning,
            skip: () => (returning ? go('center') : commit([])),
          }}
        />
      ) : (
        <Workspace
          {...{
            page,
            go,
            agents,
            defaultId: profile.defaultId,
            prefs,
            choose,
            notice,
            ask,
            open,
            botShell,
            waiting,
            initialMode,
            initialTask,
            autoExample: example,
            sessions,
            setSessions,
          }}
        >
          <AgentCenter
            {...{
              catalog,
              agents,
              showScope,
              defaultId: profile.defaultId,
              makeDefault: (id) => sync({ defaultId: id }),
              prefs,
              edit,
              logged: profile.logged,
              login,
              add: (id) =>
                sync({ connected: [...profile.connected, id], defaultId: profile.defaultId || id }),
              remove,
              setMain: (a, m) => update(a.id, { ...prefs[a.id], main: m }),
              busy,
              rescan,
            }}
          />
        </Workspace>
      )}
      {scopeVisible && (
        <HistoryDialog
          scope={inSetup ? historyScope : profile.historyScope || 'projects'}
          close={() => setScopeVisible(false)}
          save={saveScope}
        />
      )}
      {dialog && (
        <ModelDialog
          agent={dialog}
          config={prefs[dialog.id]}
          close={() => edit(null)}
          save={(v) => update(dialog.id, v)}
        />
      )}
    </>
  )
}
