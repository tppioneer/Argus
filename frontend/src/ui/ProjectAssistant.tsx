import { Recipient } from './BotWork.js'
import { WorkspaceReview, type Overlap } from './WorkspaceReview.js'
import { EvidenceList, type Evidence } from './AssistantEvidence.js'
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
  ContextVersion?: number
  IncludeSynced?: boolean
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
  Reads?: string[]
  Level?: 'action' | 'advice' | 'quiet' | 'answer'
  VerifiedReads?: number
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
  Pending?: number
  Cursor: number
}
const modes = [
  {
    value: 'demand',
    label: '按需响应',
    description: '仅在你向项目助手提问时调用模型。',
    icon: <MessageSquareText size={15} />,
  },
  {
    value: 'assist',
    label: '主动协助',
    description: '复核已完成的普通任务，简短文字编辑可静默跳过。草稿只在本机匹配。',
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
          <small>结合项目代码与会话，分析已有实现及任务关联。</small>
        </div>
        <button
          type="button"
          className="pa-switch"
          role="switch"
          aria-label="项目助手"
          aria-checked={c.Enabled}
          onClick={() =>
            set({ ...c, Enabled: !c.Enabled, IncludeSynced: false, ContextVersion: 0 })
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
                    IncludeSynced: false,
                    ContextVersion: 0,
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
                select={(Model) => set({ ...c, Model, IncludeSynced: false, ContextVersion: 0 })}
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
          <small>{modes.find((m) => m.value === c.Mode)?.description}</small>
          {!mock && (
            <div className="pa-consent">
              <ShieldCheck size={16} />
              <div className="pa-consent-copy">
                <b>{c.ContextVersion === 1 ? '项目上下文 · 只读' : '确认项目访问范围'}</b>
                <p>
                  助手可将本项目的代码、文档、Git 历史及在 Argus
                  发起或续聊的普通会话内容发给所选模型，可能消耗额度。助手不能改仓或派发任务。
                </p>
                <label className="pa-synced">
                  <input
                    type="checkbox"
                    checked={!!c.IncludeSynced}
                    onChange={(e) =>
                      set({
                        ...c,
                        IncludeSynced: e.target.checked,
                        ContextVersion: e.target.checked ? 0 : c.ContextVersion,
                      })
                    }
                  />
                  <span>
                    允许向该模型提供本项目已同步的历史问答
                    <small>仅限已完整载入的普通会话。仅有标题的会话需先打开并载入。</small>
                  </span>
                </label>
                {c.Model && (
                  <small>
                    接收方　{registry.labels[c.Agent] || c.Agent} · {c.Model}
                  </small>
                )}
                {c.ContextVersion !== 1 && c.Model && (
                  <button type="button" onClick={() => set({ ...c, ContextVersion: 1 })}>
                    确认只读访问
                  </button>
                )}
              </div>
            </div>
          )}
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
const readLabels: Record<string, string> = {
  list_files: '文件列表',
  search_code: '搜索代码',
  read_file: '阅读文件',
  git_history: '提交历史',
  list_sessions: '会话列表',
  search_sessions: '搜索会话',
  read_session: '阅读会话',
  get_session_context: '会话上下文',
  list_active_tasks: '执行状态',
}
const shortcuts = [
  ['汇总项目进展', '汇总今天的项目进展，列出需要跟进的事情。', ClipboardList],
  [
    '查找可复用实现',
    '结合最近需求和当前代码，查找可复用实现，列出需要补齐的部分和依据。',
    ListChecks,
  ],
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
  const [data, set] = useState<View>()
  const [busy, lock] = useState(false)
  const [error, fail] = useState('')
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
  const repo = c.ContextVersion === 1 && !mock
  const paused = !mock && !repo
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
      if (paused) return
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
  const review =
    repo && !plain && !item
      ? entries.find((a) => a.Kind === 'review' && a.Level !== 'quiet' && a.Findings?.length)
      : undefined
  const insight = review?.Findings?.find((f) => f.Kind === 'next') || review?.Findings?.[0]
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
  function readings(a: Activity) {
    if (!repo) return null
    const sources = a.Sources || []
    return (
      <>
        {!!a.Reads?.length && (
          <small className="pa-access-log">
            只读工具 ·{' '}
            {a.VerifiedReads === undefined
              ? a.Reads.length + ' 次'
              : a.VerifiedReads + ' / ' + a.Reads.length + ' 次成功'}
            {' · '}
            {Array.from(new Set(a.Reads))
              .map((n) => readLabels[n] || n)
              .join('、')}
          </small>
        )}
        {!!sources.length && (
          <>
            <div className="ev-tools">
              <b>项目来源 · {sources.length} 条</b>
              <small>按读取时的位置记录</small>
            </div>
            <EvidenceList {...evidenceProps} rows={sources} />
          </>
        )}
      </>
    )
  }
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
              {f.Refs.map((r) =>
                r.SessionID.startsWith('source/project/') ? (
                  <small key={r.SessionID}>项目范围</small>
                ) : (
                  <button
                    key={r.SessionID}
                    onClick={() =>
                      r.SessionID.startsWith('source/')
                        ? (history
                            ? document.querySelector('[data-activity="' + CSS.escape(a.ID) + '"]')
                            : area.current
                          )
                            ?.querySelector<HTMLButtonElement>(
                              '[data-location="' + CSS.escape(r.Title) + '"] > button',
                            )
                            ?.click()
                        : visit(r.SessionID.replace(/^sync\//, ''))
                    }
                  >
                    {r.Title}
                    <ArrowUpRight size={13} />
                  </button>
                ),
              )}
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
            {repo ? '只读顾问' : paused ? '待确认' : '自动跟进'}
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
          {paused && (
            <div className="pa-note">
              新版助手需确认只读访问范围。确认前已暂停分析。
              <button onClick={settings}>前往项目设置</button>
            </div>
          )}
          {!!data.Pending && repo && !data.Busy && (
            <div className="pa-note pa-retry">
              <span>{data.Pending} 项任务待复核 · 仅重新分析，可能消耗模型额度</span>
              <button
                disabled={busy}
                onClick={() =>
                  operate(async () => {
                    await host('RetryProjectReviews', id, c.Revision)
                    focus('')
                  })
                }
              >
                重新复核
              </button>
            </div>
          )}
          {review && insight && !suggestion && (
            <button
              className="pa-note pa-insight"
              onClick={() => {
                focus(review.ID)
                area.current?.scrollTo(0, 0)
              }}
            >
              <Sparkles size={15} />
              <b>{review.Level === 'advice' ? '改进建议' : '最近分析'}</b>
              <span>{insight.Text}</span>
              <small>{clock(review.At)}</small>
              <ChevronRight size={15} />
            </button>
          )}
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
                <p>
                  询问设计缘由、代码实现或可复用的功能。助手会按需查阅项目资料，你可以固定常用来源。
                </p>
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
              {readings(item)}
              <button
                className="pa-link"
                onClick={() => {
                  focus('')
                  recall('')
                }}
              >
                返回项目概况
              </button>
            </>
          ) : (
            <p>
              {!rows.length
                ? repo
                  ? '还没有关联会话，可以直接提问，了解项目代码和设计。'
                  : '在此项目发起或续聊普通会话后，助手会在这里跟进。'
                : ongoing
                  ? '正在原会话中补充验证 · ' + ongoing.Title
                  : !plain && suggestion
                    ? '有一项修改需要核对。' +
                      (waitCount ? '还有 ' + waitCount + ' 项需要你答复。' : '')
                    : '当前有 ' + running + ' 个会话在执行，' + waitCount + ' 个在等你回复。'}
            </p>
          )}

          {data.Busy && (
            <div className="pa-note">
              <LoaderCircle size={16} className="pa-spin" />
              正在分析项目资料…
            </div>
          )}
          {plain && !paused && !item && (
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
                disabled={busy || data.Busy || paused || (!rows.length && !repo)}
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
                if (!paused && !e.repeat && !data.Busy && (rows.length || repo)) void ask(text)
              }
            }}
          />
          <div className="pa-tools">
            <button className="work-access" onClick={settings}>
              <ShieldCheck size={15} />
              {repo ? '项目上下文 · 只读' : paused ? '待确认' : '确认后追加'}
            </button>
            <Recipient agent={c.Agent} model={c.Model} click={settings} />
            <Dropdown
              label="工作模式"
              heading="工作模式 · 仅对当前项目生效"
              options={modes}
              busy={busy || paused}
              value={c.Mode}
              select={change}
              placement="floating"
              footer={<button onClick={settings}>项目设置</button>}
            />
            <button
              className="pa-send"
              aria-label="发送给项目助手"
              onClick={() => ask(text)}
              disabled={!text.trim() || busy || data.Busy || paused || (!rows.length && !repo)}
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
        <Dialog title={repo ? '读取记录' : '助手活动'} close={() => show(false)}>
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
            {repo && (
              <div className="pa-check">
                <span>
                  通过 {c.Model} 检查只读工具<small>列出 README 路径，可能消耗额度</small>
                </span>
                <button
                  disabled={busy || data.Busy}
                  onClick={() => {
                    show(false)
                    void operate(async () => {
                      const run = await host<string>(
                        'AskProjectAssistant',
                        id,
                        c.Revision,
                        '检查项目助手只读工具',
                      )
                      focus('')
                      expect(run)
                    })
                  }}
                >
                  检查工具
                </button>
              </div>
            )}
            {!entries.length && <p>暂无跟进记录</p>}
            {entries.map((a) => (
              <section key={a.ID} data-activity={a.ID}>
                <small>
                  {new Date(a.At).toLocaleDateString()}　{clock(a.At)}　
                  {a.Question ||
                    (a.Level === 'quiet'
                      ? '静默记录'
                      : a.Level === 'advice'
                        ? '改进建议'
                        : a.Level === 'action'
                          ? '待核对'
                          : '助手跟进')}
                  　{a.Model} {a.Usage?.Used ? '· 上下文 ' + a.Usage.Used.toLocaleString() : ''}
                </small>
                {findings(a)}
                {readings(a)}
                {a.Session && <button onClick={() => visit(a.Session!)}>原会话 ↗</button>}
              </section>
            ))}
          </div>
        </Dialog>
      )}
    </main>
  )
}
