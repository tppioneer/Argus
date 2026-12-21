import {
  type FormEvent,
  type ReactNode,
  type KeyboardEvent as ReactKeyboardEvent,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import {
  ArrowRight,
  ArrowLeft,
  Bot,
  Boxes,
  Braces,
  Check,
  ChevronDown,
  ChevronRight,
  Folder,
  Network,
  LockKeyhole,
  Minus,
  Plus,
  Sparkles,
} from 'lucide-react'
import robot from '../../assets/brand/argusBot.svg'
import { agent, agents, workerModels } from './taskTypeConfig'
import { ServerIcon } from './TaskTypes'
import { projects } from './hostPlan'
import { ProjectIcon } from '../../components/shell/kit'
import {
  type BotProfile,
  type BotPreferences,
  type BotRole,
  defaultPrefs,
  prefsError,
  isBotProfile,
  promptVariables as fields,
} from './botPreferences'
import type { Choice } from './dispatch'
import { toolCatalog } from './botTools'
import { guardrailsEnabled } from '../guardrails/config'
import { enterprise, hostModel } from './guardedRoutes'

type AdvanceProps = {
  config: BotPreferences
  patch: (update: Partial<BotPreferences>) => void
  role: BotRole
  setRole: (role: BotRole) => void
}
type CreateProps = {
  profiles: BotProfile[]
  cancel: () => void
  create: (bot: BotProfile) => void
  defaults?: BotPreferences
}
type SwitchProps = {
  active?: number
  onLimit?: (value: number) => void
  profiles: BotProfile[]
  current: BotProfile
  switchTo: (id: string) => void
  create: () => void
}
type ChooserProps = {
  label: string
  kind: 'switch' | 'project' | 'worker'
  trigger: ReactNode
  children: ReactNode
  disabled?: boolean
}
type OptionProps = {
  icon: ReactNode
  title: string
  subtitle?: string
  selected: boolean
  choose: () => void
}
type ChoiceProps = { locked?: boolean; value: Choice; change: (choice: Choice) => void }

const key = 'argus.bot.profiles.v2'
export const firstSelection = (): Choice => ({
  projectId: null,
  worker: guardrailsEnabled ? enterprise : defaultPrefs.worker,
})
export function restoreBots() {
  let profiles: BotProfile[] = [],
    current: string | null = null
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (
      saved &&
      typeof saved === 'object' &&
      'profiles' in saved &&
      Array.isArray(saved.profiles)
    ) {
      const selected = 'current' in saved ? saved.current : null
      profiles = saved.profiles.filter(isBotProfile)
      current = profiles.find((p) => p.id === selected)?.id || profiles[0]?.id || null
    }
  } catch {
    /* No local cache is equivalent to a first launch. */
  }
  return {
    profiles,
    current,
    active: null,
    threads: [],
    choice: firstSelection(),
    creating: !current,
  }
}
export function storeBots(profiles: BotProfile[], current: string | null) {
  try {
    localStorage.setItem(key, JSON.stringify({ profiles, current }))
    return true
  } catch {
    return false
  }
}
const variableNames = {
  request: '用户输入',
  tools: '可用工具',
  project: '所属项目',
  id: '任务编号',
  title: '任务标题',
  detail: '任务描述',
  action: '处理要求',
}
function Advanced({ config, patch, role, setRole }: AdvanceProps) {
  const field = role === 'lead' ? 'leadPrompt' : 'workerPrompt'
  const input = useRef<HTMLTextAreaElement>(null)
  function insert(token: string) {
    const el = input.current
    if (!el) return
    const pos = el.selectionStart,
      val = '{{' + token + '}}'
    patch({ [field]: el.value.slice(0, pos) + val + el.value.slice(el.selectionEnd) })
    requestAnimationFrame(() => {
      el.focus()
      el.setSelectionRange(pos + val.length, pos + val.length)
    })
  }
  return (
    <div className="qb-adv">
      <div className="qb-segment">
        {(['lead', 'worker'] as const).map((r) => (
          <button type="button" aria-pressed={role === r} key={r} onClick={() => setRole(r)}>
            {r === 'lead' ? (
              <>
                <Network size={15} />
                宿主 Agent
              </>
            ) : (
              <>
                <Boxes size={15} />子 Agent
              </>
            )}
          </button>
        ))}
      </div>
      <div className="qb-caption">MCP 服务</div>
      <div className="qb-tools">
        {toolCatalog.map(({ id, name, details }) => {
          const enabled = config.tools[id][role]
          return (
            <button
              type="button"
              title={details}
              key={id}
              aria-label={name}
              aria-pressed={enabled}
              onClick={() =>
                patch({
                  tools: { ...config.tools, [id]: { ...config.tools[id], [role]: !enabled } },
                })
              }
            >
              <ServerIcon name={name} size={17} />
              {name}
              {enabled ? <Check size={14} /> : <Plus size={14} />}
            </button>
          )
        })}
      </div>
      <div className="qb-caption">
        <label htmlFor="qb-prompt">{role === 'lead' ? '宿主' : '子 Agent '}提示词</label>
        <label className="qb-variable">
          <Braces size={14} />
          插入变量
          <ChevronDown size={12} />
          <select
            aria-label="插入变量"
            value=""
            onChange={(e) => {
              if (e.target.value) insert(e.target.value)
            }}
          >
            <option value="" disabled>
              插入变量
            </option>
            {fields[role].map((v) => (
              <option key={v} value={v}>
                {variableNames[v]} {'{{' + v + '}}'}
              </option>
            ))}
          </select>
        </label>
      </div>
      <textarea
        key={role}
        id="qb-prompt"
        ref={input}
        spellCheck={false}
        value={config[field]}
        onChange={(e) => patch({ [field]: e.target.value })}
      />
    </div>
  )
}
export function CreateBot({ profiles, cancel, create, defaults = defaultPrefs }: CreateProps) {
  const [name, setName] = useState(profiles.length ? '' : '小汐')
  const [project, bindProject] = useState(projects[0])
  const [config, set] = useState(() => structuredClone(defaults))
  const [more, expand] = useState(false)
  const [role, setRole] = useState<BotRole>('lead')
  const [error, fail] = useState('')
  const patch = (update: Partial<BotPreferences>) => {
    set((c) => ({ ...c, ...update }))
    fail('')
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const title = name.trim()
    if (!title) return fail('请给 Bot 起个名字。')
    if (profiles.some((b) => b.name === title)) return fail('已有同名 Bot，请换个名字。')
    const invalid = prefsError(config)
    if (invalid) {
      expand(true)
      setRole(invalid.includes('主控') ? 'lead' : 'worker')
      return fail(invalid.replace('主控', '宿主'))
    }
    create({ id: 'bot-' + Date.now(), name: title, projectId: project.id, prefs: config })
  }
  return (
    <>
      <div className="topbar bs-top qb-create-top">
        {profiles.length ? (
          <button onClick={cancel} aria-label="返回">
            <ArrowLeft size={18} />
          </button>
        ) : (
          <Bot size={19} />
        )}
        <strong>我的 Bot</strong>
        <i />
        <span className="bs-demo">离线演示</span>
      </div>
      <div className={'qb-create' + (more ? ' qb-expanded' : '')}>
        <form className="qb-form" onSubmit={submit}>
          <div className="qb-intro">
            <div className="bs-hero">
              <img src={robot} alt="" width={98} />
              <i />
              <b />
              <em />
            </div>
            <h1>创建 Bot</h1>
          </div>
          <div className="qb-identity">
            <label className="qb-label" htmlFor="qb-name">
              Bot 名称
            </label>
            <input
              id="qb-name"
              placeholder="给 Bot 起个名字"
              autoComplete="off"
              value={name}
              onChange={(e) => {
                setName(e.target.value)
                fail('')
              }}
            />
            <div className="qb-label">
              绑定项目 <small>每个 Bot 仅处理一个项目</small>
            </div>
            <Chooser
              kind="project"
              label="绑定项目"
              trigger={
                <>
                  <ProjectIcon icon={project.icon} />
                  <b>{project.name}</b>
                </>
              }
            >
              {projects.map((p) => (
                <Option
                  key={p.id}
                  icon={<ProjectIcon icon={p.icon} />}
                  title={p.name}
                  selected={project.id === p.id}
                  choose={() => bindProject(p)}
                />
              ))}
            </Chooser>
          </div>
          <div className="qb-label qb-lead">
            宿主 Agent{' '}
            <small>
              {guardrailsEnabled ? '分发和汇总仅使用内部模型' : '负责派发任务和收集结果'}
            </small>
          </div>
          <div
            className="qb-hosts"
            aria-label="宿主 Agent"
            role="group"
            data-guarded={guardrailsEnabled || undefined}
          >
            {agents
              .filter((a) => !guardrailsEnabled || hostModel(a.name))
              .map((a) => (
                <button
                  type="button"
                  key={a.name}
                  aria-pressed={config.lead === a.name}
                  onClick={() =>
                    patch({
                      lead: a.name,
                      ...(guardrailsEnabled && { leadModel: hostModel(a.name) }),
                    })
                  }
                >
                  <img src={a.icon} alt="" width={28} height={28} />
                  <span>{a.name}</span>
                  {config.lead === a.name && (
                    <i>
                      <Check size={11} />
                    </i>
                  )}
                </button>
              ))}
          </div>
          <button
            type="button"
            aria-expanded={more}
            className="qb-disclosure"
            onClick={() => expand(!more)}
          >
            <ChevronRight size={16} />
            高级选项{!more && <small>MCP 服务、提示词</small>}
          </button>
          {more && <Advanced {...{ config, patch, role, setRole }} />}
          {error && <p role="alert">{error}</p>}
          <footer>
            {!!profiles.length && (
              <button type="button" className="qb-cancel" onClick={cancel}>
                取消
              </button>
            )}
            <button type="submit" className="primary qb-create-button" disabled={!name.trim()}>
              创建并开始对话
              <ArrowRight size={16} />
            </button>
          </footer>
        </form>
      </div>
    </>
  )
}
function Chooser({ label, kind, trigger, children, disabled = false }: ChooserProps) {
  const [shown, toggle] = useState(false)
  const box = useRef<HTMLDivElement>(null),
    triggerButton = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => {
    if (!shown || kind === 'switch') return
    const el = box.current
    const sheet = el?.querySelector<HTMLDivElement>('.qb-sheet')
    if (!el || !sheet) return
    const home = el.closest('.bs-start'),
      form = el.closest('.bs-composer')
    const position = () => {
      const button = el.getBoundingClientRect()
      const room = home ? home.getBoundingClientRect().bottom - button.bottom - 22 : 0
      const down = room >= 190
      sheet.style.top = down ? 'calc(100% + 9px)' : 'auto'
      sheet.style.maxHeight = down ? Math.floor(room) + 'px' : 'min(355px,47vh)'
      const gap = form?.querySelector('textarea')?.value
        ? button.top - form.getBoundingClientRect().top
        : 0
      sheet.style.bottom = down ? 'auto' : 'calc(100% + ' + (8 + gap) + 'px)'
    }
    position()
    window.addEventListener('resize', position)
    return () => window.removeEventListener('resize', position)
  }, [shown, kind])
  useEffect(() => {
    if (!shown) return
    const dismiss = (e: KeyboardEvent | FocusEvent | PointerEvent) => {
      if (e instanceof KeyboardEvent && e.key === 'Escape') {
        toggle(false)
        triggerButton.current?.focus()
      }
      if (e.type !== 'keydown' && e.target instanceof Node && !box.current?.contains(e.target))
        toggle(false)
    }
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('focusin', dismiss)
    document.addEventListener('keydown', dismiss)
    return () => {
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('focusin', dismiss)
      document.removeEventListener('keydown', dismiss)
    }
  }, [shown])
  const arrow = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (!['ArrowDown', 'ArrowUp'].includes(e.key)) return
    e.preventDefault()
    if (!shown) toggle(true)
    requestAnimationFrame(() => {
      if (!box.current) return
      const items = [
        ...box.current.querySelectorAll<HTMLButtonElement>('.qb-sheet button:not(:disabled)'),
      ]
      const i = items.findIndex((item) => item === document.activeElement)
      items[
        i < 0 ? 0 : (i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length
      ]?.focus()
    })
  }
  return (
    <div className={'qb-picker qb-' + kind} ref={box} onKeyDown={arrow}>
      <button
        type="button"
        disabled={disabled}
        ref={triggerButton}
        aria-label={label}
        aria-expanded={shown}
        className="qb-trigger"
        onClick={() => toggle(!shown)}
      >
        {trigger}
        <ChevronDown size={14} />
      </button>
      {shown && (
        <div
          className="qb-sheet"
          onClick={(e) => {
            if (e.target instanceof Element && e.target.closest('button')) {
              toggle(false)
              triggerButton.current?.focus()
            }
          }}
        >
          {children}
        </div>
      )}
    </div>
  )
}
function Option({ icon, title, subtitle, selected, choose }: OptionProps) {
  return (
    <button
      type="button"
      aria-label={title}
      className="qb-option"
      aria-pressed={selected}
      onClick={choose}
    >
      {icon}
      <div>
        <b>{title}</b>
        {subtitle && <small>{subtitle}</small>}
      </div>
      {selected && <Check size={16} />}
    </button>
  )
}
export function BotSwitch({
  profiles,
  current,
  switchTo,
  create,
  active = 0,
  onLimit,
}: SwitchProps) {
  const limit = current.prefs.limit
  return (
    <Chooser
      label="切换 Bot"
      kind="switch"
      trigger={
        <>
          <img src={robot} width={32} alt="" />
          <strong>{current.name}</strong>
        </>
      }
    >
      <div className="qb-section-name">我的 Bot</div>
      {profiles.map((profile) => (
        <Option
          key={profile.id}
          icon={<img src={robot} width={30} alt="" />}
          title={profile.name}
          subtitle={
            (projects.find((p) => p.id === profile.projectId)?.name ?? projects[0].name) +
            ' · ' +
            profile.prefs.lead
          }
          selected={profile.id === current.id}
          choose={() => {
            if (profile.id !== current.id) switchTo(profile.id)
          }}
        />
      ))}
      <div className="qb-rule" />
      {!guardrailsEnabled && onLimit && (
        <div className="qb-concurrency" onClick={(e) => e.stopPropagation()}>
          <div>
            <strong>并发任务数</strong>
            <div role="group" aria-label={current.name + ' 的并发任务数'}>
              <button
                type="button"
                aria-label="减少并发任务数"
                disabled={active > 0 || limit <= 1}
                onClick={() => onLimit(limit - 1)}
              >
                <Minus size={14} />
              </button>
              <output aria-live="polite">{limit}</output>
              <button
                type="button"
                aria-label="增加并发任务数"
                disabled={active > 0 || limit >= 8}
                onClick={() => onLimit(limit + 1)}
              >
                <Plus size={14} />
              </button>
            </div>
          </div>
          {active > 0 ? (
            <small>
              <LockKeyhole size={13} />
              {active} 项执行中，空闲后可修改
            </small>
          ) : (
            <small>仅对当前 Bot 生效，自动保存</small>
          )}
        </div>
      )}
      <button className="qb-add" onClick={create}>
        <Plus size={16} />
        创建 Bot
      </button>
    </Chooser>
  )
}
export function TaskChoices({ value, change, locked }: ChoiceProps) {
  const project = projects.find((p) => p.id === value.projectId)
  const worker = agent(value.worker) ?? agents[0]
  const models = workerModels()
  const selectProject = (projectId: string | null) => change({ ...value, projectId })
  return (
    <div className="qb-choices">
      <Chooser
        label={locked ? '查看绑定项目' : '选择项目'}
        kind="project"
        trigger={
          project ? (
            <>
              <ProjectIcon icon={project.icon} />
              <b>{project.name}</b>
            </>
          ) : (
            <>
              <Folder size={17} />
              项目<span className="qb-optional">可选</span>
            </>
          )
        }
      >
        {locked && project ? (
          <div className="qb-binding">
            <div className="qb-section-name">当前 Bot 的绑定项目</div>
            <div>
              <ProjectIcon icon={project.icon} />
              <b>{project.name}</b>
              <Check size={16} />
            </div>
            <p>所有对话都在这个项目内处理。其他项目请切换或创建 Bot。</p>
          </div>
        ) : (
          <>
            <div className="qb-section-name">选择项目</div>
            <Option
              icon={<Sparkles size={18} color="#087cf3" />}
              title="不指定项目"
              subtitle="由宿主按任务识别所属项目"
              selected={!project}
              choose={() => selectProject(null)}
            />
            <div className="qb-rule" />
            {projects.map((p) => (
              <Option
                key={p.id}
                icon={<ProjectIcon icon={p.icon} />}
                title={p.name}
                selected={p.id === project?.id}
                choose={() => selectProject(p.id)}
              />
            ))}
          </>
        )}
      </Chooser>
      <i />
      <Chooser
        label="选择子 Agent"
        kind="worker"
        trigger={
          <>
            <span className="qb-caption-worker">子 Agent</span>
            <img src={worker.icon} width={16} alt="" />
            <b>{worker.name}</b>
          </>
        }
      >
        <div className="qb-section-name">选择子 Agent</div>
        {agents
          .filter((a) => models.get(a.name)?.length !== 0)
          .map((a) => (
            <Option
              key={a.name}
              icon={<img src={a.icon} width={18} alt="" />}
              title={a.name}
              selected={worker.name === a.name}
              choose={() => change({ ...value, worker: a.name })}
            />
          ))}
        <div className="qb-rule" />
        <p>仅用于接下来派发的新任务</p>
      </Chooser>
    </div>
  )
}
