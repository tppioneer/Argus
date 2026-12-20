import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  Check,
  ChevronRight,
  History,
  Info,
  Plus,
  RefreshCw,
  RotateCcw,
  Star,
  Unplug,
} from 'lucide-react'
import { AgentIcon, Toggle } from '../../components/ui'
import { type Agent, type AgentPreference, type Profile } from '../modes/types'
import { readPool, writePool } from '../modes/poolPreferences'
import { PoolEditor, type PoolSettings } from '../modes/ModelPool'
import { readThreadModels, saveThreadModels, type Model } from '../thread/store'
import Manager from '../thread/Manager'
import {
  catalogById,
  directAgents,
  readProfile,
  demoProfile,
  saveProfile,
  preset,
} from './agentProfile'
import { routeFor } from '../guardrails/catalog'
import { managedPreview, type Apply, type Values } from './preferences'
import { Pick } from './panes'
import './agents.css'

export type AgentTab = 'access' | 'models' | 'pool'
const tabs = [
  ['access', 'Agent 接入'],
  ['models', '模型目录'],
  ['pool', '轮询池'],
] as const
export type AgentDraft = { profile: Profile; models: Model[]; pool: PoolSettings }
export function loadAgentDraft(): AgentDraft {
  return { profile: readProfile() ?? demoProfile(), models: readThreadModels(), pool: readPool() }
}
export function commitAgentDraft(initial: AgentDraft, next: AgentDraft) {
  if (initial.profile !== next.profile) saveProfile(next.profile)
  if (initial.models !== next.models) saveThreadModels(next.models)
  if (initial.pool !== next.pool) writePool(next.pool)
}

type Props = {
  value: AgentDraft
  update: (draft: AgentDraft) => void
  v: Values
  change: Apply
  tab: AgentTab
  switchTab: (next: AgentTab) => void
  selected: string
  inspect: (id: string) => void
}
export function AgentSettings({
  value,
  update,
  tab,
  switchTab,
  selected,
  inspect,
  v,
  change,
}: Props) {
  const { profile, models, pool } = value
  function modify(next: Profile) {
    update({ ...value, profile: next })
    change({ agent: next.defaultId ?? '' })
  }
  const chosen =
    selected && profile.connected.includes(selected) ? catalogById[selected] : undefined
  if (chosen)
    return (
      <AgentDetail
        key={chosen.id}
        agent={chosen}
        profile={profile}
        modify={modify}
        back={() => inspect('')}
      />
    )
  return (
    <div className="as-root">
      <div className="as-tabs" role="group" aria-label="Agent 与模型分类">
        {tabs.map(([id, title]) => (
          <button key={id} aria-pressed={tab === id} onClick={() => switchTab(id)}>
            {title}
          </button>
        ))}
      </div>
      {tab === 'access' && <Access {...{ profile, modify, inspect, v, change }} />}
      {tab === 'models' && (
        <Manager models={models} onChange={(models) => update({ ...value, models })} />
      )}
      {tab === 'pool' && (
        <PoolEditor value={pool} onChange={(pool) => update({ ...value, pool })} />
      )}
    </div>
  )
}

type ProfileProps = { profile: Profile; modify: (next: Profile) => void }
function Mark({ agent, size = 23 }: { agent: Agent; size?: number }) {
  return <AgentIcon decorative name={agent.name} src={agent.icon} size={size} />
}

function Access({
  profile,
  modify,
  inspect,
  v,
  change,
}: ProfileProps & { inspect: (id: string) => void; v: Values; change: Apply }) {
  const [busy, wait] = useState('')
  const currentProfile = useRef(profile)
  currentProfile.current = profile
  const [notice, notify] = useState('')
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  const connected = profile.connected.map((id) => catalogById[id])
  const others = directAgents.filter((a) => !profile.connected.includes(a.id))
  const current = connected.find((a) => a.id === profile.defaultId) ?? connected[0]
  function scan() {
    wait('scan')
    notify('')
    timer.current = setTimeout(() => {
      wait('')
      notify('已检测到 ' + directAgents.length + ' 个 Agent')
    }, 580)
  }
  function connect(a: Agent) {
    if (profile.connected.includes(a.id)) return
    modify({
      ...profile,
      connected: [...profile.connected, a.id],
      defaultId: profile.defaultId || a.id,
    })
    notify('已选择 ' + a.name + '，点击「完成」后生效')
  }
  function login() {
    wait('login')
    timer.current = setTimeout(() => {
      wait('')
      modify({ ...currentProfile.current, logged: true })
      notify('演示登录成功，可接入 Claude Code')
    }, 480)
  }
  return (
    <div className="as-access">
      <div className="as-intro">
        <h3>新会话默认值</h3>
        <span role="status">{notice}</span>
        <button className="as-text" disabled={!!busy} onClick={scan}>
          <RefreshCw size={14} className={busy === 'scan' ? 'as-spinning' : ''} />
          {busy === 'scan' ? '正在检测…' : '重新检测'}
        </button>
      </div>
      {current ? (
        <div className="as-defaults ap-lines">
          <div>
            <b>默认 Agent</b>
            <Pick
              name="默认 Agent"
              value={current.name}
              options={connected.map((a) => a.name)}
              icon={<Mark agent={current} size={17} />}
              set={(name) =>
                modify({ ...profile, defaultId: connected.find((a) => a.name === name)!.id })
              }
            />
          </div>
          <div>
            <b>模型选择</b>
            <Pick
              name="模型选择"
              value={v.route}
              options={['自动轮询', '使用默认模型']}
              set={(route) => change({ route })}
            />
          </div>
        </div>
      ) : (
        <div className="as-empty">尚未接入 Agent。请先在下方选择一个本机 Agent。</div>
      )}
      {current && (
        <p className="ap-note">
          <Info size={14} />
          {v.route === '自动轮询'
            ? '优先使用在用会话数最少的模型，数量相同时轮流使用。'
            : '新会话优先使用 ' +
              current.name +
              ' 的默认模型 ' +
              profile.prefs[current.id].main +
              '。'}
        </p>
      )}
      {connected.length > 0 && (
        <>
          <h3>
            已接入<span className="ap-count">{connected.length}</span>
          </h3>
          <div className="ap-lines as-list">
            {connected.map((a) => (
              <button
                className="as-connection"
                key={a.id}
                onClick={() => inspect(a.id)}
                aria-label={'管理 ' + a.name}
              >
                <Mark agent={a} />
                <span className="as-title">
                  <b>{a.name}</b>
                  {a === current && <span className="ap-default">默认</span>}
                  <small>
                    {a.vendor} · {profile.prefs[a.id].models.length} 个模型
                  </small>
                </span>
                <span className="as-model" title="默认模型">
                  {profile.prefs[a.id].main}
                </span>
                <ChevronRight size={16} />
              </button>
            ))}
          </div>
        </>
      )}
      {others.length > 0 && (
        <>
          <h3>
            本机未接入<span className="ap-count">{others.length}</span>
          </h3>
          <div className="ap-lines as-list">
            {others.map((a) => {
              const needs = a.id === 'claude' && !profile.logged
              return (
                <div key={a.id} className="as-connection">
                  <Mark agent={a} />
                  <span className="as-title">
                    <b>{a.name}</b>
                    <small>
                      {a.vendor} · {needs ? '需要登录' : '可直接接入'}
                    </small>
                  </span>
                  <button
                    disabled={!!busy}
                    className="as-link"
                    aria-label={(needs ? '登录 ' : '接入 ') + a.name}
                    onClick={() => (needs ? login() : connect(a))}
                  >
                    {!needs && <Plus size={14} />}
                    {needs ? (busy === 'login' ? '登录中…' : '模拟登录') : '接入'}
                  </button>
                </div>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}

function AgentDetail({
  profile,
  modify,
  agent: a,
  back,
}: ProfileProps & { agent: Agent; back: () => void }) {
  const config = profile.prefs[a.id]
  const enabled = profile.historyScope !== 'off'
  const [lastScope, remember] = useState<'all' | 'projects'>(
    profile.historyScope === 'all' ? 'all' : 'projects',
  )
  const [confirm, ask] = useState(false)
  const current = a.id === profile.defaultId
  function update(pref: AgentPreference) {
    modify({ ...profile, prefs: { ...profile.prefs, [a.id]: pref } })
  }
  function toggle(name: string) {
    const models = a.models.filter((m) => config.models.includes(m) !== (name === m))
    if (models.length)
      update({ models, main: models.includes(config.main) ? config.main : models[0] })
  }
  function disconnect() {
    const connected = profile.connected.filter((id) => id !== a.id)
    modify({
      ...profile,
      connected,
      defaultId: current ? (connected[0] ?? null) : profile.defaultId,
      historyScope: a.id === 'codex' ? 'off' : profile.historyScope,
    })
    back()
  }
  const guarded = managedPreview()
  return (
    <div className="as-detail">
      <div className="as-detail-head">
        <button className="as-back" onClick={back} aria-label="返回 Agent 接入">
          <ArrowLeft size={17} />
        </button>
        <Mark agent={a} />
        <b>{a.name}</b>
        {current ? (
          <span className="ap-default">默认 Agent</span>
        ) : (
          <button className="as-text" onClick={() => modify({ ...profile, defaultId: a.id })}>
            设为默认 Agent
          </button>
        )}
        <button className="as-remove" onClick={() => ask(true)}>
          <Unplug size={14} />
          断开接入
        </button>
      </div>
      <h3>
        可用模型
        <span className="ap-count">
          {config.models.length} / {a.models.length}
        </span>
        <button className="as-text" onClick={() => update(preset(a))}>
          <RotateCcw size={14} />
          沿用 {a.name} 默认设置
        </button>
      </h3>
      <div className="ap-lines">
        {a.models.map((m) => {
          const checked = config.models.includes(m),
            main = m === config.main
          return (
            <div key={m} className="as-option">
              <button
                role="checkbox"
                aria-checked={checked}
                aria-label={m}
                disabled={checked && config.models.length === 1}
                onClick={() => toggle(m)}
              >
                <i>{checked && <Check size={13} />}</i>
                {m}
                {guarded && (
                  <small>
                    {
                      { internal: '内部', external: '外部', unknown: '未核验' }[
                        routeFor(a.id, m).zone
                      ]
                    }
                  </small>
                )}
              </button>
              {checked && (
                <button
                  className="as-star"
                  aria-pressed={main}
                  title="设为默认模型"
                  aria-label={'将 ' + m + ' 设为默认'}
                  onClick={() => update({ ...config, main: m })}
                >
                  {main && '默认'}
                  <Star size={16} fill={main ? 'currentColor' : 'none'} />
                </button>
              )}
            </div>
          )
        })}
      </div>
      <p className="ap-note">
        <Info size={14} />
        勾选的模型可供新会话选择和轮询。星标指定固定使用的默认模型。
      </p>
      {a.id === 'codex' && (
        <>
          <h3>
            <History size={16} />
            历史会话
          </h3>
          <div className="ap-lines as-history">
            <div className="ap-row">
              <div>
                <b>在本机建立会话索引</b>
                <p>预览时才读取正文，原始记录保留在 Codex。</p>
              </div>
              <Toggle
                label="在本机建立会话索引"
                checked={enabled}
                onChange={(on) => modify({ ...profile, historyScope: on ? lastScope : 'off' })}
              />
            </div>
            <div className="ap-row">
              <b>同步范围</b>
              <div className="as-range" role="radiogroup" aria-label="同步范围">
                {(
                  [
                    ['projects', '仅已添加的项目'],
                    ['all', '全部项目'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    role="radio"
                    aria-checked={enabled && lastScope === key}
                    disabled={!enabled}
                    onClick={() => {
                      remember(key)
                      modify({ ...profile, historyScope: key })
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
      {confirm && (
        <Disconnect
          agent={a}
          cancel={() => ask(false)}
          accept={disconnect}
          fallback={
            current ? catalogById[profile.connected.find((id) => id !== a.id) ?? ''] : undefined
          }
          last={profile.connected.length === 1}
        />
      )}
    </div>
  )
}
function Disconnect({
  agent,
  cancel,
  accept,
  fallback,
  last,
}: {
  agent: Agent
  cancel: () => void
  accept: () => void
  fallback?: Agent
  last: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      className="as-confirm"
      aria-label="断开接入"
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        e.stopPropagation()
        cancel()
      }}
    >
      <h3>断开 {agent.name} 的接入？</h3>
      <p>
        点击设置中的「完成」后生效，历史记录会保留。
        {last
          ? '再次接入 Agent 后才能新建会话。'
          : fallback
            ? fallback.name + ' 将成为默认 Agent。'
            : ''}
      </p>
      <div>
        <button className="ap-btn" onClick={cancel}>
          取消
        </button>
        <button className="ap-btn" onClick={accept}>
          确认断开
        </button>
      </div>
    </dialog>
  )
}
