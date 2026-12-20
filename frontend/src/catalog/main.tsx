import { useLayoutEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArchiveRestore,
  ArrowUpRight,
  Bell,
  CircleHelp,
  History,
  Moon,
  Palette,
  RotateCcw,
  Sun,
} from 'lucide-react'
import codex from '@lobehub/icons-static-svg/icons/openai.svg'
import claude from '@lobehub/icons-static-svg/icons/claude-color.svg'
import gemini from '@lobehub/icons-static-svg/icons/gemini-color.svg'
import brand from '../assets/brand/Argus.svg'
import {
  AgentFilter,
  AgentIcon,
  Button,
  CheckMark,
  ChoiceGroup,
  Dialog,
  ProjectBadge,
  SearchInput,
  StatusTag,
  Toast,
  Toggle,
  type FilterItem,
  type Tone,
} from '../components/ui'
import './catalog.css'

const agents = [
  { id: 'codex', label: 'Codex', icon: codex, monochrome: true },
  { id: 'claude', label: 'Claude Code', icon: claude, monochrome: false },
  { id: 'gemini', label: 'Gemini CLI', icon: gemini, monochrome: false },
]

const sessions = [
  { id: 1, title: '接入 GitHub 登录', agent: agents[0], time: '14:32' },
  { id: 2, title: '优化首页加载性能', agent: agents[1], time: '13:06' },
  { id: 3, title: '重构侧边栏组件', agent: agents[2], time: '10:18' },
  { id: 4, title: '修复 Token 过期问题', agent: agents[0], time: '昨天 17:42' },
  { id: 5, title: '登录页无障碍检查', agent: agents[1], time: '昨天 15:06' },
]

function Sessions() {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const [selected, select] = useState<number[]>([])
  const [restored, restore] = useState<number[]>([])
  const [undo, offerUndo] = useState<number[]>([])
  const matching = sessions.filter(
    (row) =>
      !restored.includes(row.id) && row.title.toLowerCase().includes(query.trim().toLowerCase()),
  )
  const visible = matching.filter((row) => filter === 'all' || row.agent.id === filter)
  const items: FilterItem[] = [
    { id: 'all', label: '全部 Agent', count: matching.length },
    ...agents.map((agent) => ({
      ...agent,
      count: matching.filter((row) => row.agent.id === agent.id).length,
    })),
  ]
  const checked = visible.filter((row) => selected.includes(row.id)).map((row) => row.id)
  const all = checked.length > 0 && checked.length === visible.length
  const mixed = !all && checked.length > 0
  function apply() {
    restore([...restored, ...checked])
    offerUndo(checked)
    select([])
  }
  function revert() {
    restore(restored.filter((id) => !undo.includes(id)))
    offerUndo([])
  }
  return (
    <>
      <div className="lab-toolbar">
        <span className="lab-project">
          <ProjectBadge p={0} />
          Orbit Web
        </span>
        <SearchInput
          label="搜索会话"
          value={query}
          onChange={(value) => {
            setQuery(value)
            select([])
          }}
        />
        <AgentFilter
          items={items}
          value={filter}
          onSelect={(value) => {
            setFilter(value)
            select([])
          }}
        />
      </div>
      <div className="lab-table">
        <button
          type="button"
          className="lab-line lab-label"
          role="checkbox"
          disabled={!visible.length}
          aria-label="全选当前会话"
          aria-checked={mixed ? 'mixed' : all}
          onClick={() => select(all ? [] : visible.map((row) => row.id))}
        >
          <CheckMark checked={mixed ? 'mixed' : all} />
          <span>会话名称</span>
          <span>Agent</span>
          <span>最近更新</span>
        </button>
        {visible.map(({ id, title, agent, time }) => {
          const on = selected.includes(id)
          return (
            <button
              type="button"
              role="checkbox"
              className="lab-line"
              key={id}
              aria-checked={on}
              aria-label={title}
              onClick={() =>
                select(on ? selected.filter((item) => item !== id) : [...selected, id])
              }
            >
              <CheckMark checked={on} />
              <span>{title}</span>
              <span>
                <AgentIcon
                  src={agent.icon}
                  monochrome={agent.monochrome}
                  name={agent.label}
                  decorative
                />
                {agent.label}
              </span>
              <span>{time}</span>
            </button>
          )
        })}
        {!visible.length && (
          <div className="lab-empty">
            {restored.length === sessions.length ? '已将所有会话放回项目' : '没有匹配的会话'}
          </div>
        )}
      </div>
      <div className="lab-row">
        <span role="status">
          共 {visible.length} 条会话　·　已选 {checked.length} 条
        </span>
        <Button variant="secondary" disabled={!selected.length} onClick={() => select([])}>
          取消选择
        </Button>
        <Button disabled={!checked.length} onClick={apply}>
          <ArchiveRestore />
          放回项目
        </Button>
      </div>
      {undo.length > 0 && (
        <div className="lab-feedback">
          <Toast onClose={() => offerUndo([])} onUndo={revert}>
            已放回 {undo.length} 条会话
          </Toast>
        </div>
      )}
    </>
  )
}

const choices = [
  { id: 'repair', label: '按方案修复', hint: '在原会话继续，完成后运行测试' },
  { id: 'review', label: '仅补充分析', hint: '保留当前代码和文件' },
  { id: 'stop', label: '结束任务', hint: '将现有分析交给主控汇总' },
]

function Decisions() {
  const [draft, setDraft] = useState<string>()
  const [submitted, submit] = useState<string>()
  const [open, toggle] = useState(false)
  return (
    <>
      <div className="lab-toolbar">
        <span className="lab-project">
          <ProjectBadge p={1} />
          Nova API
        </span>
        {submitted ? (
          <StatusTag tone="success">已确认</StatusTag>
        ) : (
          <StatusTag tone="warning">等待选择</StatusTag>
        )}
      </div>
      <div className="lab-question">
        <div className="lab-sender">
          <AgentIcon name="Codex" src={codex} monochrome decorative />
          Codex<span>·</span> DTS 202608190132
        </div>
        <h2>登录令牌刷新失败</h2>
        <p>
          多个请求同时刷新令牌时，响应可能覆盖较新的凭据。建议合并并发刷新请求，并为超时场景补充测试。
        </p>
        {submitted ? (
          <p role="status">已提交「{choices.find((option) => option.id === submitted)?.label}」</p>
        ) : (
          <ChoiceGroup
            label="下一步如何处理？"
            value={draft}
            options={choices}
            onSelect={setDraft}
          />
        )}
      </div>
      <div className="lab-row">
        <span>仅影响当前子会话</span>
        {submitted ? (
          <Button
            variant="secondary"
            onClick={() => {
              submit(undefined)
              setDraft(undefined)
            }}
          >
            重新演示
          </Button>
        ) : (
          <Button disabled={!draft} onClick={() => toggle(true)}>
            确认选择
          </Button>
        )}
      </div>
      <Dialog
        title="确认发送给 Codex？"
        open={open}
        confirmLabel="确认发送"
        disabled={!draft}
        dangerous={draft === 'stop'}
        onCancel={() => toggle(false)}
        onConfirm={() => {
          toggle(false)
          submit(draft)
        }}
      >
        <strong>{choices.find((option) => option.id === draft)?.label}</strong>
        <div>此示例只在当前页面记录选择，不会修改本地文件。</div>
      </Dialog>
    </>
  )
}

const notices: { label: string; tone: Tone; message: string }[] = [
  { label: '进行中', tone: 'info', message: '正在分析 3 个问题单' },
  { label: '等待选择', tone: 'warning', message: '有 1 个方案等待确认' },
  { label: '已完成', tone: 'success', message: '本轮任务已完成，汇总已生成' },
  { label: '失败', tone: 'danger', message: '有 1 个任务失败，可在原会话重试' },
]

function Feedback() {
  const [quiet, setQuiet] = useState(true)
  const [current, setCurrent] = useState(1)
  const [shown, show] = useState(false)
  const notice = notices[current]
  return (
    <>
      <div className="lab-toolbar">
        <span className="lab-project">仅在需要处理时提醒</span>
        <Toggle
          label="仅在需要处理时提醒"
          checked={quiet}
          onChange={(value) => {
            setQuiet(value)
            show(false)
          }}
        />
      </div>
      <div className="lab-notices">
        {notices.map(({ label, tone, message }, index) => (
          <div className="lab-notice" key={tone}>
            <StatusTag tone={tone}>{label}</StatusTag>
            <span>{message}</span>
            <Button
              variant="quiet"
              disabled={quiet && ['info', 'success'].includes(tone)}
              onClick={() => {
                setCurrent(index)
                show(true)
              }}
            >
              预览提醒
            </Button>
          </div>
        ))}
      </div>
      <div className="lab-feedback">
        {shown ? (
          <Toast tone={notice.tone} onClose={() => show(false)}>
            {notice.message}
          </Toast>
        ) : (
          <span>选择「预览提醒」查看反馈</span>
        )}
      </div>
    </>
  )
}

/** Read the actual compiled variables in the scope of this sample, including local theme overrides. */
function Tokens({ dark }: { dark: boolean }) {
  const host = useRef<HTMLDivElement>(null)
  const [query, setQuery] = useState('')
  const [variables, setVariables] = useState<[string, string][]>([])
  useLayoutEffect(() => {
    if (!host.current) return
    const css = getComputedStyle(host.current)
    setVariables(
      Array.from(css)
        .filter((key) => key.startsWith('--argus-'))
        .sort()
        .map((key) => [key, css.getPropertyValue(key).trim()]),
    )
  }, [dark])
  const matches = variables.filter(([name, value]) =>
    (name + ' ' + value).toLowerCase().includes(query.trim().toLowerCase()),
  )
  return (
    <div ref={host}>
      <div className="lab-toolbar">
        <span className="lab-project">{matches.length} 个变量</span>
        <SearchInput label="搜索变量名或值" value={query} onChange={setQuery} />
      </div>
      {matches.map(([key, value]) => (
        <div className="lab-token" key={key}>
          <code>{key}</code>
          {CSS.supports('background', value) ? (
            <i style={{ background: value }} aria-hidden="true" />
          ) : (
            <span />
          )}
          <code>{value}</code>
        </div>
      ))}
      {!matches.length && <div className="lab-empty">没有匹配的变量</div>}
    </div>
  )
}

const pages = [
  {
    title: '会话与筛选',
    icon: History,
    note: '按标题或 Agent 筛选历史会话。全选只覆盖当前结果，切换筛选条件后清空选择。',
    parts: [
      'ProjectBadge',
      'AgentIcon',
      'SearchInput',
      'AgentFilter',
      'CheckMark',
      'Button',
      'Toast',
    ],
    sample: Sessions,
  },
  {
    title: '决策与授权',
    icon: CircleHelp,
    note: '确认前保留选择。按 Esc 关闭确认框，其他会话可继续执行。',
    parts: ['ChoiceGroup', 'Dialog', 'StatusTag', 'Button'],
    sample: Decisions,
  },
  {
    title: '状态反馈',
    icon: Bell,
    note: '在列表中保留所有进度。开启精简提醒后，只为待确认和失败的任务展示提示。',
    parts: ['StatusTag', 'Toggle', 'Toast', 'Button'],
    sample: Feedback,
  },
  {
    title: '设计变量',
    icon: Palette,
    note: '查看当前主题实际生效的 CSS 变量。可按名称、颜色或尺寸查找。',
    parts: [],
    sample: Tokens,
  },
]

function Catalog() {
  const [current, select] = useState(0)
  const [dark, setDark] = useState(false)
  const [revision, reset] = useState(0)
  const { title, note, parts, sample: Sample } = pages[current]
  return (
    <div
      className="au-lab"
      data-argus-theme={dark ? 'dark' : 'light'}
      style={{ colorScheme: dark ? 'dark' : 'light' }}
    >
      <aside className="lab-sidebar">
        <div className="lab-brand">
          <img src={brand} alt="" />
          Argus<span>V0.0.1</span>
        </div>
        <nav aria-label="组件分类">
          <div className="lab-hint">组件库</div>
          {pages.map(({ title, icon: Icon }, i) => (
            <button
              type="button"
              key={title}
              aria-current={i === current ? 'page' : undefined}
              onClick={() => select(i)}
            >
              <Icon aria-hidden="true" />
              {title}
            </button>
          ))}
        </nav>
        <a href="./index.html">
          打开原型
          <ArrowUpRight aria-hidden="true" />
        </a>
      </aside>
      <main className="lab-main">
        <div className="lab-head">
          <span>Windows　/　{title}</span>
          <div className="lab-themes" role="group" aria-label="外观">
            <button type="button" aria-pressed={!dark} onClick={() => setDark(false)}>
              <Sun aria-hidden="true" />
              浅色
            </button>
            <button type="button" aria-pressed={dark} onClick={() => setDark(true)}>
              <Moon aria-hidden="true" />
              深色
            </button>
          </div>
        </div>
        <div className="lab-content">
          <h1>{title}</h1>
          <p>{note}</p>
          <section className="lab-sample" aria-label={title + '示例'}>
            <Sample dark={dark} key={revision} />
          </section>
          {parts.length > 0 && (
            <div className="lab-inspector">
              <div className="lab-row">
                <strong>使用的组件</strong>
                <Button variant="quiet" onClick={() => reset((v) => v + 1)}>
                  <RotateCcw />
                  重置示例
                </Button>
              </div>
              <div>
                {parts.map((part) => (
                  <code key={part}>{part}</code>
                ))}
              </div>
              <p>示例使用本地模拟数据，切换页面后重置。</p>
            </div>
          )}
        </div>
      </main>
    </div>
  )
}

createRoot(document.getElementById('root')!).render(<Catalog />)
