import { WorkspaceReview, type Overlap } from './WorkspaceReview.js'
import { ReadScope, EvidenceList, type Evidence, type Matches } from './AssistantEvidence.js'
import { useEffect, useRef, useState } from 'react'
import {
  ArrowUp,
  ArrowUpRight,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  History,
  FlaskConical,
  Link2,
  ListChecks,
  LoaderCircle,
  MessageCircleQuestion,
  MessageSquareText,
  Monitor,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react'
import { InCaption } from './WindowSlots.js'
import { Mascot } from './BotHome.js'
import { Dropdown } from './Dropdown.js'
import { Dialog } from './Controls.js'
import { host } from '../client/projectBots.js'
import { useDirectory } from '../client/directory.js'
import type { Session } from '../contracts/argus.js'
import { ComposerTextarea } from './ComposerDraft.js'
import { LiveReply } from './LiveReply.js'
import { UserMessage } from './Transcript.js'
import './assistant.css'

type Mode = 'assist' | 'demand'
export type HelperConfig = {
  ReadRepository?: boolean
  ShareSnippets?: boolean
  Enabled: boolean
  Mode: Mode
  Agent: string
  Program: string
  Model: string
  Revision: number
}
type Options = { Agent: string; Program: string; Models: string[] }
type Badge = {
  Notices?: Record<string, string>
  Overlap?: boolean
  Unread: boolean
  Busy: boolean
  Revision: number
}
type Subject = {
  Goal?: string
  ID: string
  Title: string
  Phase: string
  Status: string
  Summary: string
  Version: string
  Suggestion: string
  Later?: boolean
  CanSend?: boolean
  Followed?: boolean
  Model: string
  Agent: string
}
type Activity = {
  Sources?: Evidence[]
  Shared?: number
  Model?: string
  Usage?: { Used: number; Capacity: number }
  ID: string
  Kind: string
  At: number
  Text: string
  Session?: string
  Question?: string
  Findings?: { Kind: string; Text: string; Refs: { SessionID: string; Title: string }[] }[]
}
type View = {
  Overlaps?: Overlap[]
  Config: HelperConfig
  Busy: boolean
  Sessions: Subject[]
  Activity: Activity[]
  Problem?: string
  Cursor: number
}
const modes = [
  {
    value: 'demand',
    label: '按需响应',
    description: '平时只显示本地状态。你提问或委托后才调用模型。',
    icon: <MessageSquareText size={15} />,
  },
  {
    value: 'assist',
    label: '主动协助',
    description: '主动核对执行结果，发现遗漏时给出建议。经你确认后，再向原会话追加任务。',
    icon: <Sparkles size={15} />,
  },
]
const empty: HelperConfig = {
  Enabled: false,
  Mode: 'assist',
  Agent: '',
  Program: '',
  Model: '',
  Revision: 0,
}
const simulated: Options[] = [
  { Agent: 'codex', Program: 'mock-codex', Models: ['GPT-5.4', 'GPT-5.3-Codex'] },
  { Agent: 'opencode-acp', Program: 'mock-open', Models: ['内部模型 A', '内部模型 B'] },
]
const mockKey = 'argus.mock.assistant.v21'
function mockConfigs(): Record<string, HelperConfig> {
  return JSON.parse(localStorage.getItem(mockKey) || '{}')
}
export function saveMockHelper(id: string, c: HelperConfig) {
  localStorage.setItem(
    mockKey,
    JSON.stringify({ ...mockConfigs(), [id]: { ...c, Revision: c.Revision + 1 } }),
  )
  window.dispatchEvent(new Event(mockKey))
}
export function useHelperConfig(id?: string, mock = false) {
  const [config, set] = useState<HelperConfig>()
  const [error, fail] = useState('')
  useEffect(() => {
    let live = true
    if (id) {
      if (mock) set(mockConfigs()[id] ?? empty)
      else
        host<HelperConfig>('ProjectAssistantSettings', id).then(
          (c) => {
            if (live) set(c)
          },
          (e) => {
            if (live) fail(String(e))
          },
        )
    }
    return () => {
      live = false
    }
  }, [id, mock])
  return { config, set, error, mock }
}

export function HelperSettings({
  config: c,
  set,
  error,
  mock,
}: ReturnType<typeof useHelperConfig>) {
  const [choices, list] = useState<Options[]>()
  const registry = useDirectory()
  useEffect(() => {
    let live = true
    if (c?.Enabled && !choices) {
      if (mock) list(simulated)
      else
        host<Options[]>('ProjectAssistantOptions').then(
          (data) => {
            if (live) list(data || [])
          },
          () => {
            if (live) list([])
          },
        )
    }
    return () => {
      live = false
    }
  }, [c?.Enabled, choices, mock])
  if (!c) return <small>{error || '正在读取项目设置…'}</small>
  const current = choices?.find((o) => o.Agent === c.Agent && o.Program === c.Program)
  return (
    <div className="pa-settings">
      <div className="pa-enable">
        <Mascot />
        <div>
          <b>项目助手</b>
          <small>跟进本项目在 Argus 中发起或续聊的普通会话。</small>
        </div>
        <button
          type="button"
          className="pa-switch"
          role="switch"
          aria-label="项目助手"
          aria-checked={c.Enabled}
          onClick={() =>
            set({ ...c, Enabled: !c.Enabled, ReadRepository: false, ShareSnippets: false })
          }
        >
          <i />
        </button>
      </div>
      {c.Enabled ? (
        <>
          <div className="pa-pair">
            <div>
              默认 Agent
              <Dropdown
                label="助手默认 Agent"
                heading="选择助手 Agent"
                value={current ? String(choices!.indexOf(current)) : ''}
                busy={!choices?.length}
                triggerLabel={
                  current
                    ? registry.labels[current.Agent]
                    : c.Agent || (!choices ? '正在检测…' : '请选择')
                }
                options={(choices || []).map((o, i) => ({
                  value: String(i),
                  label: registry.labels[o.Agent] || o.Agent,
                  description: o.Program,
                }))}
                select={(value) => {
                  const o = choices![Number(value)]
                  if (!o) return
                  set({
                    ...c,
                    ShareSnippets: false,
                    Agent: o.Agent,
                    Program: o.Program,
                    Model: o.Models[0] || '',
                  })
                }}
              />
            </div>
            <div>
              默认模型
              <Dropdown
                label="助手默认模型"
                heading="选择固定模型"
                value={c.Model}
                triggerLabel={c.Model || '请选择'}
                busy={!current}
                options={(current?.Models || []).map((label) => ({ label, value: label }))}
                select={(Model) => set({ ...c, Model, ShareSnippets: false })}
              />
            </div>
          </div>
          <small>
            {choices && !choices.length
              ? '暂无可隔离分析的 Agent 和模型，请先在设置中接入并启用模型。'
              : choices && c.Agent && !current?.Models.includes(c.Model)
                ? '已选安装或模型不可用，请重新选择。'
                : '仅供项目助手使用。模型不可用时暂停，不自动切换。'}
          </small>
          <div className="pa-mode-label">工作模式</div>
          <div className="pa-segments">
            {modes.map((m) => (
              <button
                key={m.value}
                type="button"
                aria-pressed={c.Mode === m.value}
                onClick={() => set({ ...c, Mode: m.value as Mode })}
              >
                {m.icon}
                {m.label}
              </button>
            ))}
          </div>
          <small>
            {c.ReadRepository && c.Mode === 'assist'
              ? '在本机查找可复用实现，发现明确的改动重叠时提醒你。'
              : modes.find((m) => m.value === c.Mode)?.description}
          </small>
          {!mock && <ReadScope config={c} set={set} />}
        </>
      ) : (
        c.Revision > 0 && (
          <small>停止自动跟进并保留助手记录。原会话和已经发出的任务继续运行。</small>
        )
      )}
    </div>
  )
}

export type HelperRail = {
  badges: Record<string, Badge>
  active: string
  open: (id: string) => void
}
export function useHelperBadges(mock = false) {
  const [state, update] = useState<Record<string, Badge>>({})
  useEffect(() => {
    let current = 0
    function load() {
      const token = ++current
      if (mock)
        update(
          Object.fromEntries(
            Object.entries(mockConfigs())
              .filter(([, c]) => c.Enabled)
              .map(([id, c]) => [id, { Revision: c.Revision, Busy: false, Unread: false }]),
          ),
        )
      else
        host<Record<string, Badge>>('AssistantBadges').then(
          (x) => {
            if (token === current) update(x || {})
          },
          () => {},
        )
    }
    load()
    const off = mock ? undefined : window.wails?.Events?.On('argus:assistant', load)
    window.addEventListener(mockKey, load)
    window.addEventListener('focus', load)
    return () => {
      current++
      off?.()
      window.removeEventListener(mockKey, load)
      window.removeEventListener('focus', load)
    }
  }, [mock])
  return state
}
export function HelperRow({ rail, id }: { rail: HelperRail; id: string }) {
  const b = rail.badges[id]
  if (!b) return null
  return (
    <button
      type="button"
      className={'thread pa-row' + (rail.active === id ? ' active' : '')}
      onClick={() => rail.open(id)}
    >
      <Mascot />
      项目助手
      {b.Overlap ? (
        <i className="ev-dot" title="工作区存在改动重叠" />
      ) : b.Busy ? (
        <LoaderCircle size={14} className="pa-spin" />
      ) : b.Unread ? (
        <i title="有新建议或结果" />
      ) : null}
    </button>
  )
}
const clock = (n: number) =>
  new Date(n).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
const shortcuts = [
  ['汇总项目进展', '汇总今天的项目进展，列出需要跟进的事情。', ClipboardList],
  ['检查未完成事项', '看看今天有哪些任务还没有按要求完成。', ListChecks],
  ['查找关联问题', '哪些会话之间可能存在关联？请给出依据。', Link2],
] as const
type Props = {
  id: string
  name: string
  back: () => void
  settings: () => void
  visit: (id: string) => void
  mock?: Session[]
  simulate?: (session: Session) => Promise<void>
  memory: Map<string, { text: string; top: number }>
}
export function ProjectAssistant({
  id,
  name,
  back,
  settings,
  visit,
  mock,
  simulate,
  memory,
}: Props) {
  const registry = useDirectory()
  const [data, set] = useState<View>()
  const [busy, lock] = useState(false)
  const [error, fail] = useState('')
  const [matches, matched] = useState<Matches>()
  useEffect(() => {
    matched(undefined)
  }, [data?.Config.Revision])
  const [history, show] = useState(false)
  const [text, type] = useState(memory.get(id)?.text || '')
  const [answer, focus] = useState('')
  const [recalled, recall] = useState('')
  const [waiting, expect] = useState('')
  const [tick, refresh] = useState(0)
  const area = useRef<HTMLDivElement>(null)
  const restored = useRef(false)
  const mockHistory = useRef<Activity[]>([])
  useEffect(() => {
    let token = 0
    function load() {
      const k = ++token
      if (mock) {
        const config = mockConfigs()[id] || empty
        const Sessions = mock
          .filter(
            (x) =>
              x.projectId === id &&
              !x.history &&
              x.turnId &&
              !x.archived &&
              !x.reclaimed &&
              !!x.messages?.length &&
              !x.assignment,
          )
          .map(
            (x): Subject => ({
              ID: x.id,
              Title: x.title,
              Phase: x.pending ? '待回复' : x.status === 'running' ? '进行中' : '已回复',
              Status: x.pending ? 'wait' : x.status === 'running' ? 'run' : 'other',
              Summary: x.messages.at(-1)?.text || '',
              Version: x.turnId || '',
              Suggestion:
                x.status === 'completed' &&
                x.verification.status !== 'passed' &&
                !x.messages.some((m) => m.text.includes('项目助手 · 经你确认'))
                  ? '模拟建议 · 请核对原任务的验证结果。'
                  : '',
              CanSend: x.status === 'completed' && !x.pending && !x.queue?.length,
              Later: !!localStorage.getItem(mockKey + '/' + x.turnId),
              Model: x.modelId,
              Agent: x.agentId,
            }),
          )
        set({ Config: config, Busy: false, Sessions, Activity: mockHistory.current, Cursor: 0 })
        return
      }
      host<View>('ReadProjectAssistant', id).then(
        (v) => {
          if (k !== token || !v.Config.Enabled) return
          set(v)
          if (v.Cursor && !document.hidden)
            void host('MarkAssistantRead', id, v.Cursor).catch(() => {})
        },
        (e) => {
          if (k === token) fail(String(e))
        },
      )
    }
    load()
    const off = mock
      ? undefined
      : window.wails?.Events?.On('argus:assistant', ({ data }) => {
          if ((Array.isArray(data) ? data[0] : data) === id) load()
        })
    window.addEventListener('focus', load)
    return () => {
      token++
      off?.()
      window.removeEventListener('focus', load)
    }
  }, [id, tick, mock])
  useEffect(() => {
    if (data && !restored.current && area.current) {
      area.current.scrollTop = memory.get(id)?.top || 0
      restored.current = true
    }
    if (
      waiting &&
      data &&
      !data.Busy &&
      (data.Problem || data.Activity.some((a) => a.ID === waiting))
    ) {
      focus(waiting)
      expect('')
      area.current?.scrollTo(0, 0)
    }
  }, [data, waiting, id, memory])
  async function operate(work: () => Promise<void>) {
    if (busy) return
    lock(true)
    fail('')
    try {
      await work()
      refresh((x) => x + 1)
    } catch (e) {
      fail(String(e))
    } finally {
      lock(false)
    }
  }
  if (!data)
    return (
      <main className="pa-page">
        <p>{error || '正在读取项目会话…'}</p>
        <button onClick={back}>返回</button>
      </main>
    )
  const { Config: c, Sessions: rows, Activity: entries } = data
  const repo = !!c.ReadRepository && !mock
  const pins = entries.filter((e) => e.Kind === 'pin').flatMap((e) => e.Sources || [])
  const evidenceProps = { id, rev: c.Revision, visit, pins, reload: () => refresh((x) => x + 1) }
  const plain = c.Mode === 'demand'
  const suggestion = rows.find((x) => x.Suggestion && !x.Later && !x.Followed)
  const ask = (q: string) =>
    operate(async () => {
      if (!q.trim()) return
      const last = repo ? entries.find((e) => e.ID === answer)?.Question : undefined
      const request = last
        ? q.trim() + '\n上一个问题 · ' + last.split('\n上一个问题')[0]?.slice(0, 280)
        : q.trim()
      if (repo) matched(await host<Matches>('QueryProjectEvidence', id, c.Revision, request, false))
      const run = mock
        ? crypto.randomUUID()
        : await host<string>('AskProjectAssistant', id, c.Revision, request)
      if (mock)
        mockHistory.current = [
          {
            ID: run,
            Text:
              '模拟汇总 · ' +
              rows.length +
              ' 个会话，' +
              rows.filter((r) => r.Status === 'wait').length +
              ' 项待答。',
            Kind: 'answer',
            Question: q,
            At: Date.now(),
            Findings: rows.slice(0, 6).map((r) => ({
              Kind: 'fact',
              Text: r.Summary,
              Refs: [{ SessionID: r.ID, Title: r.Title }],
            })),
          },
          ...mockHistory.current,
        ]
      if (q === text) {
        type('')
        memory.set(id, { text: '', top: 0 })
      }
      focus('')
      expect(run)
    })
  const change = (m: string) =>
    operate(async () => {
      if (mock) saveMockHelper(id, { ...c, Mode: m as Mode })
      else await host('SetAssistantMode', id, m, c.Revision)
      focus('')
      expect('')
    })
  const act = (x: Subject, Later: boolean) =>
    operate(async () => {
      recall('')
      if (mock) {
        const target = mock.find((s) => s.id === x.ID)
        if (Later) localStorage.setItem(mockKey + '/' + x.Version, '1')
        else if (target && simulate) await simulate(target)
        return
      }
      await host('ActOnFollowUp', {
        Project: id,
        Session: x.ID,
        Version: x.Version,
        Revision: c.Revision,
        Later,
      })
      focus('')
    })
  const ongoing = rows.find((x) => x.Followed && x.Status === 'run')
  const pending = rows.find((x) => x.Status === 'wait')
  const running = rows.filter((x) => x.Status === 'run').length
  const waitCount = rows.filter((x) => x.Status === 'wait').length
  const item = entries.find((a) => a.ID === answer)
  const selected = rows.find((x) => x.ID === recalled && x.Suggestion && !x.Followed)
  const spotlight =
    selected ||
    (plain && !item
      ? undefined
      : item
        ? rows.find(
            (x) =>
              x.Suggestion &&
              !x.Later &&
              !x.Followed &&
              item.Findings?.some(
                (f) => f.Kind === 'gap' && f.Refs.some((r) => r.SessionID === x.ID),
              ),
          ) || pending
        : suggestion || pending)
  const isGap = spotlight?.Suggestion && spotlight.Status !== 'wait'
  const sources = repo && matches && (
    <>
      <div className="ev-tools">
        <b>本机检索 · {matches.Sources?.length || 0} 条来源</b>
        <small>
          {matches.Partial ? '已达到读取范围，仅展示部分命中。' : ''}
          {c.ShareSnippets ? '已允许发送必要片段' : '仓库内容留在本机'}
        </small>
      </div>
      <EvidenceList {...evidenceProps} rows={matches.Sources || []} />
    </>
  )
  function findings(a: Activity) {
    return (
      <div className="pa-findings">
        {a.Text && <LiveReply text={a.Text} />}
        {a.Findings?.map((f, i) => (
          <div className="pa-finding" key={i}>
            <small>
              {
                (
                  { gap: '遗漏', fact: '事实', inference: '推断', next: '建议' } as Record<
                    string,
                    string
                  >
                )[f.Kind]
              }
            </small>
            <div>
              <LiveReply text={f.Text} />
              {f.Refs.map((r) => (
                <button
                  key={r.SessionID}
                  onClick={() =>
                    r.SessionID.startsWith('source/')
                      ? area.current?.querySelector('.ev-list')?.scrollIntoView()
                      : visit(r.SessionID)
                  }
                >
                  {r.Title}
                  <ArrowUpRight size={13} />
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    )
  }
  return (
    <main className="pa-page">
      <InCaption>
        <div className="pa-bar">
          <b>项目助手</b>
          <small>
            <ShieldCheck size={14} />
            {repo ? '只读检索' : '自动跟进'}
          </small>
        </div>
      </InCaption>
      <InCaption tools>
        <button className="pa-edit" onClick={settings}>
          <SlidersHorizontal size={15} />
          项目设置
        </button>
      </InCaption>
      <div
        className="pa-scroll"
        ref={area}
        onScroll={(e) => memory.set(id, { text, top: e.currentTarget.scrollTop })}
      >
        <div className="pa-lane">
          <div className="pa-heading">
            <Mascot />
            <div>
              <strong>{plain ? '项目概况' : repo ? '项目助手' : '今日简报'}</strong>
              <small>
                {name}　·　自动跟进 {rows.length} 个会话　·　{plain ? '按需响应' : '主动协助'}
              </small>
            </div>
            <button onClick={() => show(true)}>
              <History size={15} />
              {repo ? '读取记录' : '助手活动'}
            </button>
          </div>
          {repo && !item && (
            <WorkspaceReview
              id={id}
              rev={c.Revision}
              links={data.Overlaps || []}
              visit={visit}
              reload={evidenceProps.reload}
            />
          )}
          {repo && !item && (
            <>
              <div className="pa-section">
                <b>项目记忆</b>
                <small>
                  {pins.length ? '已固定 ' + pins.length + ' 条' : '本地会话、项目文档与代码'}
                </small>
              </div>
              {pins.length ? (
                <EvidenceList {...evidenceProps} rows={pins} />
              ) : (
                <p>输入功能名、工单号或函数名，查找当时的约定和当前实现。点图钉可固定来源。</p>
              )}
            </>
          )}
          {item ? (
            <>
              <div className="live-stream pa-dialogue" key={item.ID}>
                {item.Question && (
                  <section data-role="user">
                    <UserMessage text={item.Question}>{item.Question}</UserMessage>
                  </section>
                )}
                {findings(item)}
              </div>
              {sources}
              <button
                className="pa-link"
                onClick={() => {
                  focus('')
                  matched(undefined)
                  recall('')
                }}
              >
                返回项目概况
              </button>
            </>
          ) : (
            <p>
              {!rows.length
                ? '在此项目发起或续聊普通会话后，助手会在这里跟进。'
                : ongoing
                  ? '正在原会话中补充验证 · ' + ongoing.Title
                  : !plain && suggestion
                    ? '有一项修改需要核对。' +
                      (waitCount ? '还有 ' + waitCount + ' 项需要你答复。' : '')
                    : '当前有 ' + running + ' 个会话在执行，' + waitCount + ' 个在等你回复。'}
            </p>
          )}
          {!item && sources}
          {data.Busy && (
            <div className="pa-note">
              <LoaderCircle size={16} className="pa-spin" />
              正在核对项目进展…
            </div>
          )}
          {plain && !item && (
            <div className="pa-note">
              <MessageSquareText size={16} />
              按需响应 · 当前仅显示本地状态，你提问或委托后才调用模型。
            </div>
          )}
          {spotlight && (
            <section className="pa-card">
              <div className="pa-inner">
                {isGap ? <FlaskConical size={19} /> : <MessageCircleQuestion size={19} />}
                <div>
                  <b>
                    {spotlight.Title} · {isGap ? '缺少验证结果' : '需要你决定'}
                  </b>
                  <p>{isGap ? spotlight.Suggestion : spotlight.Summary}</p>
                  {isGap && spotlight.Goal && (
                    <small className="pa-goal">原要求 · {spotlight.Goal}</small>
                  )}
                  <div className="pa-actions">
                    {isGap ? (
                      <>
                        <button
                          className="primary"
                          disabled={!spotlight.CanSend || busy}
                          onClick={() => act(spotlight, false)}
                        >
                          继续验证
                        </button>
                        <button onClick={() => act(spotlight, true)} disabled={busy}>
                          稍后处理
                        </button>
                      </>
                    ) : (
                      <button className="primary" onClick={() => visit(spotlight.ID)}>
                        前往答复
                      </button>
                    )}
                    <button className="pa-source" onClick={() => visit(spotlight.ID)}>
                      原会话
                      <ArrowUpRight size={14} />
                    </button>
                  </div>
                </div>
              </div>
              <small>
                <ShieldCheck size={14} />
                {isGap
                  ? spotlight.CanSend
                    ? '仅追加原范围验证，不提交、不推送。沿用原会话模型策略，可能消耗额度。'
                    : '请在原会话核对当前状态。'
                  : '仅该任务等待答复，其他会话继续执行。'}
              </small>
            </section>
          )}
          <div className="pa-section">
            <b>{spotlight ? '其他会话' : '本项目会话'}</b>
            <small>按最近活动排序</small>
          </div>
          {rows
            .filter((x) => x !== spotlight)
            .map((x) => (
              <button
                className="pa-subject"
                key={x.ID}
                data-status={x.Status}
                onClick={() => {
                  if (x.Suggestion && !x.Followed) {
                    recall(x.ID)
                    area.current?.scrollTo(0, 0)
                  } else visit(x.ID)
                }}
              >
                {x.Status === 'wait' ? (
                  <MessageCircleQuestion size={15} />
                ) : x.Status === 'run' ? (
                  <LoaderCircle size={15} className="pa-spin" />
                ) : x.Status === 'done' ? (
                  <CheckCircle2 size={15} />
                ) : (
                  <MessageSquareText size={15} />
                )}
                <b>{x.Title}</b>
                <span>{x.Summary}</span>
                <small>{x.Later ? '已暂缓' : x.Suggestion ? '待核对' : x.Phase}</small>
                <ChevronRight size={14} />
              </button>
            ))}
          <div className="pa-shortcuts">
            {shortcuts.map(([title, q, Icon]) => (
              <button
                key={title}
                disabled={busy || data.Busy || (!rows.length && !repo)}
                onClick={() => ask(q)}
              >
                <Icon size={15} />
                {title}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="pa-lane pa-footer">
        {(error || data.Problem) && <p role="alert">{error || data.Problem}</p>}
        <div className="pa-box">
          <ComposerTextarea
            minimum={44}
            text={text}
            onChange={(e) => {
              type(e.target.value)
              memory.set(id, { text: e.target.value, top: area.current?.scrollTop || 0 })
            }}
            placeholder={
              repo ? '询问项目决策、已有实现或相关会话…' : '询问项目进展，或交代需要跟进的事情…'
            }
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault()
                if (!e.repeat && !data.Busy && (rows.length || repo)) void ask(text)
              }
            }}
          />
          <div className="pa-tools">
            <span>
              {registry.labels[c.Agent] || c.Agent} <small>{c.Model}</small>
            </span>
            <Dropdown
              label="工作模式"
              heading="工作模式 · 仅对当前项目生效"
              options={modes}
              busy={busy}
              value={c.Mode}
              select={change}
              placement="floating"
              footer={<button onClick={settings}>项目设置</button>}
            />
            <small>
              <ShieldCheck size={14} />
              {repo ? (c.ShareSnippets ? '允许必要片段' : '仓库仅本机') : '确认后追加'}
            </small>
            <button
              className="pa-send"
              aria-label="发送给项目助手"
              onClick={() => ask(text)}
              disabled={!text.trim() || busy || data.Busy || (!rows.length && !repo)}
            >
              <ArrowUp size={17} />
            </button>
          </div>
        </div>
        <div className="pa-bottom">
          <small>
            <Monitor size={14} />
            {name}　·　自动跟进 {rows.length} 个会话
          </small>
          <small>Enter 发送　Shift + Enter 换行</small>
        </div>
      </div>
      {history && (
        <Dialog title="助手活动" close={() => show(false)}>
          <div className="pa-history">
            {rows
              .filter((r) => r.Suggestion && !r.Followed)
              .map((x) => (
                <button
                  key={x.ID}
                  onClick={() => {
                    recall(x.ID)
                    show(false)
                    area.current?.scrollTo(0, 0)
                  }}
                >
                  {x.Later ? '已暂缓' : '待核对'} · {x.Title} ↗
                </button>
              ))}
            {!entries.length && <p>暂无跟进记录</p>}
            {entries.map((a) => (
              <section key={a.ID}>
                <small>
                  {new Date(a.At).toLocaleDateString()}　{clock(a.At)}　{a.Question || '助手跟进'}　
                  {a.Model} {a.Usage?.Used ? '· 上下文 ' + a.Usage.Used.toLocaleString() : ''}
                </small>
                {findings(a)}
                {repo && a.Sources?.length ? (
                  <>
                    <small>
                      本机命中 {a.Sources.length} 条 · 提供给助手模型的仓库摘录 {a.Shared || 0} 条
                    </small>
                    <EvidenceList id={id} rev={c.Revision} rows={a.Sources} visit={visit} />
                  </>
                ) : null}
                {a.Session && <button onClick={() => visit(a.Session!)}>原会话 ↗</button>}
              </section>
            ))}
          </div>
        </Dialog>
      )}
    </main>
  )
}
