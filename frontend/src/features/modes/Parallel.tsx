import React, { useState } from 'react'
import {
  Activity,
  ArrowUp,
  ArrowUpRight,
  ArrowRight,
  ArrowLeftRight,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  Clock3,
  CircleCheck,
  CodeXml,
  Columns2,
  Columns3,
  Copy,
  Ellipsis,
  Expand,
  FileCode2,
  FilePenLine,
  Files,
  FlaskConical,
  FolderSearch,
  GitBranch,
  GitMerge,
  ListChecks,
  MousePointer2,
  Plus,
  RotateCcw,
  Square,
  TrendingUp,
  X,
} from 'lucide-react'
import './parallel.css'
import ScopeFocus from './ScopeFocus'
import type { OpenPage } from './types'

type CompareProps = {
  page: string
  setPage: OpenPage
  agents: { name: string; model: string }[]
  Logo: React.ComponentType<{ n?: number; size?: number }>
  selected: number | null
  pick: (index: number) => void
  response: number | null
  finish: (response: number) => void
}

type CardProps = CompareProps & {
  id: number
  zoom: (index: number) => void
  showTests: (index: number) => void
}
type FooterProps = CompareProps & {
  applied: number | null
  apply: () => void
}
const criteria = [
  {
    title: '平滑面积图',
    detail: '蓝色圆点标出最新一天的用量。悬停在曲线上，可查看每天的调用量。',
    elapsed: '38 秒',
    files: 2,
    add: 86,
    del: 6,
    kind: 'Area',
    work: 'codex',
    test: 6,
  },
  {
    title: '按日柱状图',
    detail: '每天的调用量用一根柱子表示。周日用量最高，用深紫色突出显示。',
    elapsed: '46 秒',
    files: 3,
    add: 112,
    del: 8,
    kind: 'Bar',
    work: 'claude',
    test: 8,
  },
  {
    title: '两周趋势对比',
    detail: '实线代表本周，虚线代表上周。两条线按星期对齐，方便逐日比较。',
    elapsed: '42 秒',
    files: 2,
    add: 94,
    del: 4,
    kind: 'Line',
    work: 'gemini',
    test: 7,
  },
]
const trace = [
  ['读取项目规范与图表组件', '查看 3 个文件', '检索 4 个相关文件'],
  ['更新 UsageCard.tsx', '新增 DailyBars.tsx', '更新 UsageCard.tsx'],
  ['更新 overview.tsx', '接入用量统计接口', '加入上周同期数据'],
  ['运行组件测试', '调整窄屏下的柱间距', '检查日期切换逻辑'],
]
const day = [9480, 17520, 13480, 22480, 17380, 20200, 28100]
const prev = [7150, 12490, 18710, 13800, 21390, 16120, 18810]
const total = day.reduce((a, b) => a + b, 0)
const pct = 100 * (total / prev.reduce((a, b) => a + b, 0) - 1)
const sum = total.toLocaleString('en-US')
const prompt = '给项目概览页加一张 API 用量卡片，展示近 7 天的调用量和环比变化。'
export function CompareHeader({
  page,
  setPage,
  unfinished,
}: {
  page: string
  setPage: OpenPage
  unfinished: boolean
}) {
  return (
    <div className="topbar pc-head">
      <strong>API 用量卡片</strong>
      <ChevronDown size={14} />
      <i />
      <label>
        <GitBranch size={15} />
        main
        <ChevronDown size={13} />
      </label>
      <div className="pc-segment">
        {(
          [
            ['parallel', '方案对比', Columns3],
            ['compare-code', '代码差异', CodeXml],
            ['compare-live', '执行记录', ListChecks],
          ] as const
        ).map(([key, label, I]) => (
          <button
            key={key}
            disabled={unfinished && key !== 'compare-live'}
            className={page === key ? 'here' : ''}
            onClick={() => setPage(key)}
          >
            <I size={15} />
            {label}
          </button>
        ))}
      </div>
      <div className="push" />
      <ScopeFocus />
      <button title="重新发起" onClick={() => setPage('compare-new')}>
        <RotateCcw size={17} />
      </button>
      <Ellipsis size={19} />
    </div>
  )
}
const xs = [5, 46, 87, 128, 169, 210, 251]
function Charts({ id, response = 0 }: { id: number; response?: number | null }) {
  const curve =
    'M 5 66 C22 66 33 39 46 39 S73 54 87 54 S113 24 128 24 S152 43 169 43 S193 34 210 34 S237 8 251 8'
  const points = (data: number[]) => data.map((v, i) => [xs[i], 98 - v / 315])
  return (
    <svg className="pc-chart" viewBox="0 0 256 99">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#2386ff" stopOpacity=".37" />
          <stop offset="1" stopColor="#5aa4ff" stopOpacity=".04" />
        </linearGradient>
        <linearGradient id="violet" x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#9573ff" />
          <stop offset="1" stopColor="#c5b7fa" />
        </linearGradient>
        <linearGradient id="turq" x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#02c1a9" stopOpacity=".19" />
          <stop offset="1" stopColor="#02c1a9" stopOpacity="0" />
        </linearGradient>
      </defs>
      {[17, 43, 69, 95].map((y) => (
        <path
          key={y}
          d={'M4 ' + y + 'H252'}
          stroke="#e8edf4"
          strokeWidth=".9"
          strokeDasharray={y === 95 ? '0' : '3 3'}
        />
      ))}
      {id === 0 && (
        <>
          <path d={curve + 'V95H5Z'} fill="url(#sky)" />
          <path d={curve} stroke="#167cff" fill="none" strokeLinecap="round" strokeWidth="2.7" />
          <circle cx="251" cy="8" r="4" stroke="white" strokeWidth="1.5" fill="#167cff" />
        </>
      )}
      {id === 1 &&
        day.map((v, i) => (
          <rect
            key={i}
            x={7 + i * 36.1}
            y={95 - v / 319}
            width="25"
            height={v / 319}
            rx="4.7"
            fill={i === 6 && response === 0 ? '#754bea' : 'url(#violet)'}
          />
        ))}
      {id === 1 && response === 1 && (
        <text x="236" y="4" textAnchor="middle" fontSize="9" fill="#6851c2">
          28,100
        </text>
      )}
      {id === 2 && (
        <>
          <polygon points={[...points(day), [251, 95], [5, 95]].join(' ')} fill="url(#turq)" />
          <polyline
            points={points(prev).join(' ')}
            fill="none"
            stroke="#a8b3bf"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray="4 5"
          />
          <polyline
            points={points(day).join(' ')}
            fill="none"
            stroke="#0bb59f"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          {points(day).map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r="3.4" stroke="#0bb59f" fill="white" strokeWidth="2.2" />
          ))}
        </>
      )}
    </svg>
  )
}
function Widget({ n, response }: { n: number; response: number | null }) {
  return (
    <div className={'pc-scene color' + n}>
      <div className="pc-widget">
        <div className="pc-widget-top">
          {n === 0 && <Activity size={16} />}
          {n === 1 && <span className="pc-violet-dot" />}API 调用量
          <div className="push" />
          {n === 2 ? (
            <span className="pc-legend">
              <i />
              本周
              <i />
              上周
            </span>
          ) : n === 1 ? (
            <span className="pc-small">
              <CalendarDays size={12} />近 7 天
            </span>
          ) : (
            <span className="pc-small">
              近 7 天<ChevronDown size={12} />
            </span>
          )}
        </div>
        <div className="pc-number">
          {sum}
          <em>
            {n === 1 ? <TrendingUp size={13} /> : <ArrowUpRight size={14} />}
            {pct.toFixed(1)}%
          </em>
        </div>
        <Charts id={n} response={response} />
        <div className="pc-axis">
          {(n === 1
            ? ['一', '二', '三', '四', '五', '六', '日']
            : ['6/1', '6/2', '6/3', '6/4', '6/5', '6/6', '6/7']
          ).map((v) => (
            <span key={v}>{v}</span>
          ))}
        </div>
      </div>
    </div>
  )
}
function Radio({ active }: { active: boolean }) {
  return <i className={'pc-radio ' + (active ? 'selected' : '')}>{active && <Check size={13} />}</i>
}
const goals = ['趋势变化', '每日峰值', '两周差异']
const benefits = ['把握一周的用量走势', '一眼看出哪天用量最高', '对照两周同一天的用量']
const limits = ['查看单日数值需要悬停。', '无法直接对比上周同一天。', '上周缺数据时需要标识断点。']
const snippets = [
  '<Area dataKey="calls" type="monotone" />',
  '<Bar dataKey="calls" barSize={24} />',
  '<Line dataKey="previous" strokeDasharray="4 5" />',
]
const coverage = [
  '周总量、环比和悬停读数',
  '按日分组、峰值标记和窄屏布局',
  '星期对齐、跨月日期和缺失日',
]
const missing = ['键盘查看单日数值', '多个日期并列最高', '上周整周数据缺失']
function FocusCard({
  id,
  Logo,
  agents,
  selected,
  pick,
  setPage,
  zoom,
  showTests,
  response,
}: CardProps) {
  const r = criteria[id],
    a = agents[id]
  return (
    <section className={'pc-card ' + (selected === id ? 'is-chosen' : '')}>
      <button className="pc-by" onClick={() => pick(id)} aria-pressed={id === selected}>
        <Logo n={id} size={23} />
        <div>
          <strong>{a.name}</strong>
          <small>{a.model}</small>
        </div>
        <Radio active={selected === id} />
      </button>
      <button className="pc-stage" title={'聚焦' + a.name + '方案'} onClick={() => pick(id)}>
        <Widget n={id} response={response} />
      </button>
      <div className="pc-card-copy">
        <div>
          <h3>{r.title}</h3>
          <button title="放大预览" onClick={() => zoom(id)}>
            <Expand size={15} />
          </button>
        </div>
        <b>{benefits[id]}</b>
        <p>{limits[id]}</p>
      </div>
      <div className="pc-facts">
        <button
          onClick={() => {
            pick(id)
            setPage('compare-code')
          }}
        >
          <Files size={15} />
          {r.files} 个文件 <span className="pc-add">+{r.add}</span>
          <span className="pc-del">−{r.del}</span>
        </button>
        <button onClick={() => showTests(id)}>
          <CircleCheck size={15} />
          {r.test} / {r.test} 通过
        </button>
      </div>
    </section>
  )
}
function Evidence({
  selected: i,
  Logo,
  agents,
  tests,
  tab,
  setPage,
}: CompareProps & { tests: boolean; tab: (tests: boolean) => void }) {
  if (i === null)
    return (
      <div className="pc-no-evidence">
        <div>
          <MousePointer2 size={19} />
          <b>选择一种关注点或点开方案，查看相关依据</b>
        </div>
        <p>查看预览不会应用改动。完成比较后，可打开代码差异核对再采纳。</p>
      </div>
    )
  const r = criteria[i]
  return (
    <div className="pc-evidence">
      <div className="pcev-title">
        <Logo n={i} size={18} />
        <strong>{agents[i].name} 的依据</strong>
        <div className="push" />
        <button aria-pressed={!tests} onClick={() => tab(false)}>
          实现片段
        </button>
        <button aria-pressed={tests} onClick={() => tab(true)}>
          验证记录
        </button>
      </div>
      {tests ? (
        <>
          <p>
            <CircleCheck size={15} />
            通过 {r.test} / {r.test} 项测试 <i /> 已覆盖{coverage[i]}
          </p>
          <div className="pcev-foot">
            建议补测{missing[i]}。各方案的测试范围不同，不能按通过数量排名。
          </div>
        </>
      ) : (
        <>
          <p>
            <FileCode2 size={15} />
            src/components/overview/UsageCard.tsx <i /> 第 24 – 33 行
          </p>
          <div className="pcev-foot">
            <code>{snippets[i]}</code>
            <div className="push" />
            <button onClick={() => setPage('compare-code')}>
              核对完整差异
              <ChevronRight size={14} />
            </button>
          </div>
        </>
      )}
    </div>
  )
}
function ResultFooter({ Logo, agents, selected, apply, applied, page, setPage }: FooterProps) {
  const done = applied != null
  const label = done
    ? '已采用 ' + agents[applied].name + ' 方案'
    : page === 'parallel'
      ? '核对代码差异'
      : '采用 ' + agents[selected ?? 0].name + ' 方案'
  return (
    <div className="pc-footer">
      <div className="pc-promptline">
        <button>
          <Plus size={17} />
        </button>
        <div className="pc-to">
          <div className="pc-pile">
            {[0, 1, 2].map((n) => (
              <i key={n}>
                <Logo n={n} size={14} />
              </i>
            ))}
          </div>
          全部 Agent <ChevronDown size={13} />
        </div>
        <i />
        <input placeholder="向三个 Agent 同步追问…" />
        <button className="pc-ask">
          <ArrowUp size={17} />
        </button>
      </div>
      <button
        className={'primary' + (done ? ' pc-adopted' : '')}
        disabled={done}
        onClick={() => (page === 'parallel' ? setPage('compare-code') : apply())}
      >
        {done ? (
          <Check size={17} />
        ) : page === 'parallel' ? (
          <CodeXml size={18} />
        ) : (
          <GitMerge size={17} />
        )}
        {label}
      </button>
    </div>
  )
}
function Banner({ page, response }: CompareProps) {
  const running = response == null
  return (
    <div className="pc-banner">
      <div>
        <Columns2 size={16} />
        并行对比
      </div>
      <span>
        {page === 'parallel' ? '三个方案都能显示近 7 天的 API 调用量和环比变化。' : prompt}
      </span>
      <span className="push" />
      {running ? (
        <span className="pc-complete">
          <Clock3 size={16} />1 个决定待处理
        </span>
      ) : (
        <span className="pc-complete">
          <CircleCheck size={16} />3 / 3 已完成
        </span>
      )}
    </div>
  )
}
const codeLines = [
  ['export function UsageCard({ data }: Props) {'],
  ['  const total = sumCalls(data)'],
  ['  const change = weekOverWeek(data)'],
  [''],
  ['  return ('],
  ['    <Card title="API 调用量">'],
  ['      <Metric value={total} change={change} />'],
  ['      <ResponsiveContainer height={128}>'],
  [
    '        <AreaChart data={data}>',
    '        <BarChart data={data}>',
    '        <LineChart data={data}>',
  ],
  ['          <XAxis dataKey="day" />'],
  ['          <Area', '          <Bar', '          <Line'],
  ['            dataKey="calls"'],
  ['            type="monotone"', '            barSize={24}', '            type="linear"'],
  [
    '            stroke="#167CFF"',
    '            radius={[5, 5, 0, 0]}',
    '            stroke="#0BB59F"',
  ],
  ['            fill="url(#sky)"', '            fill="url(#violet)"', '            dot={true}'],
  ['          />'],
  ['', '', '          <Line dataKey="previous" strokeDasharray="4 5" />'],
  ['        </AreaChart>', '        </BarChart>', '        </LineChart>'],
  ['      </ResponsiveContainer>'],
  ['    </Card>'],
  ['  )'],
  ['}'],
]
function Highlight({ text }: { text: string }) {
  const split = text.split(
    /("[^"]*"|export|function|const|return|\b\d+\b|\btrue\b|[a-zA-Z]+(?==)|[a-zA-Z]+(?=\()|\b[A-Z]\w+\b)/g,
  )
  return (
    <code>
      {split.map((w, i) =>
        i % 2 === 0 ? (
          w
        ) : (
          <b
            key={i}
            className={
              /^"/.test(w)
                ? 's'
                : /^(export|function|const|return)$/.test(w)
                  ? 'k'
                  : /^\d|true/.test(w)
                    ? 'n'
                    : split[i + 1]?.startsWith('(')
                      ? 'f'
                      : /^[A-Z]/.test(w)
                        ? 'z'
                        : 'a'
            }
          >
            {w}
          </b>
        ),
      )}
    </code>
  )
}
function Diff({ Logo, agents, selected, pick }: CompareProps) {
  const [pair, change] = useState(selected === 2 ? [2, 0] : [0, 1])
  function switchTo(i: number) {
    let next = (pair[i] + 1) % 3
    if (pair.includes(next)) next = (next + 1) % 3
    let updated = [...pair]
    updated[i] = next
    change(updated)
    if (selected === pair[i]) pick(next)
  }
  return (
    <section className="pc-diff">
      <div className="pc-toolbar">
        <FileCode2 size={17} />
        UsageCard.tsx <ChevronDown size={14} />
        <small>src/components/overview</small>
        <div className="push" />
        <button>
          <span className="pc-toggle">
            <i />
          </span>
          同步滚动
        </button>
        <span />
        <button>
          <Copy size={15} />
        </button>
        <button>
          <Expand size={15} />
        </button>
      </div>
      <div className="pc-duo">
        {pair.map((id, i) => {
          const a = agents[id],
            r = criteria[id]
          let line = 16
          return (
            <div key={id} className={'pc-side ' + (i === 0 ? 'minus' : 'plus')}>
              <div className="pc-codehead">
                <button onClick={() => pick(id)}>
                  <Radio active={selected === id} />
                </button>
                <button onClick={() => switchTo(i)}>
                  <Logo n={id} size={21} />
                  {a.name}
                  <ChevronDown size={13} />
                </button>
                <small>{a.model}</small>
                <div className="push" />
                <span>{r.title}</span>
              </div>
              <div className="pc-list">
                {codeLines.map((row, k) => {
                  if (k === 16 && !pair.includes(2)) return null
                  let text = row[id] ?? row[0],
                    altered = row.length > 1,
                    skip = k === 16 && id !== 2
                  return (
                    <div
                      className={'pc-l ' + (altered ? 'adjust ' : '') + (skip ? 'ph' : '')}
                      key={k}
                    >
                      <small>{!skip && line++}</small>
                      <span>{altered && !skip ? (i ? '＋' : '−') : ''}</span>
                      <Highlight text={text} />
                    </div>
                  )
                })}
              </div>
            </div>
          )
        })}
        <button className="pc-swap" onClick={() => change([...pair].reverse())}>
          <ArrowLeftRight size={14} />
        </button>
      </div>
    </section>
  )
}

const questions = ['用深色标出最高的柱子', '在柱顶显示具体数值', '保持所有柱子同色']
const options = [
  '突出显示用量最高的日期，便于快速定位。',
  '直接阅读峰值，需给窄屏预留数字空间。',
  '只通过柱高比较每天的调用量。',
]
function Live({ agents, Logo, setPage, finish, response }: CompareProps) {
  const ready = response !== null
  const [answer, choice] = useState(response ?? 0),
    [logs, expand] = useState(ready)
  const [collapsed, hide] = useState(false)
  React.useEffect(() => {
    const back = () => {
      hide(false)
      expand(false)
    }
    window.addEventListener('show-request', back)
    return () => window.removeEventListener('show-request', back)
  }, [])
  const other = [0, 2]
  return (
    <>
      <div className="pc-live-layout">
        {!ready && logs && (
          <div className="pc-log-question">
            <Logo n={1} size={24} />
            <div>
              <strong>如何标记调用峰值？</strong>
              <p>Claude Code 正等待你的选择。其余两路继续独立执行。</p>
            </div>
            <div className="push" />
            <button
              className="primary"
              onClick={() => {
                hide(false)
                expand(false)
              }}
            >
              回到提问
              <ArrowRight size={15} />
            </button>
          </div>
        )}
        {!ready && !logs && (
          <div className="pc-cycle">
            <section className="pc-reply">
              <div className="pc-reply-title">
                <Logo n={1} size={22} />
                Claude Code<span>·</span>
                <div className="pc-branch">
                  <GitBranch size={14} />
                  compare/claude
                </div>
                <div className="push" />
                <small>
                  <Clock3 size={14} />
                  等待回复
                </small>
              </div>
              {collapsed ? (
                <div className="pc-muted-question">
                  <h2>如何标记调用峰值？</h2>
                  <p>已保留在待处理，其他方案继续执行。</p>
                  <button className="primary" onClick={() => hide(false)}>
                    继续回答
                    <ArrowRight size={15} />
                  </button>
                </div>
              ) : (
                <div className="pc-inline-ask">
                  <h2>如何标记调用峰值？</h2>
                  <p>柱状图已按天分组，周日用量最高。请选择显示方式。</p>
                  <div role="radiogroup">
                    {questions.map((t, i) => (
                      <button
                        key={i}
                        onClick={() => choice(i)}
                        role="radio"
                        aria-checked={answer === i}
                      >
                        <i />
                        <div>
                          {t}
                          <small>{options[i]}</small>
                        </div>
                      </button>
                    ))}
                  </div>
                  <div className="pc-ques-action">
                    <button onClick={() => hide(true)}>稍后处理</button>
                    <div className="push" />
                    <button className="primary" onClick={() => finish(answer)}>
                      确认并继续
                      <ArrowRight size={14} />
                    </button>
                  </div>
                </div>
              )}
            </section>
            <aside className="pc-others">
              <h3>
                其他方案<span>无需你处理</span>
              </h3>
              {other.map((i) => (
                <div key={i}>
                  <div>
                    <Logo n={i} size={21} />
                    {agents[i].name}
                    <span className="push" />
                    <small>
                      {i === 0 ? (
                        <>
                          <CircleCheck size={14} />
                          已完成
                        </>
                      ) : (
                        <>
                          <FlaskConical size={14} />
                          验证中
                        </>
                      )}
                    </small>
                  </div>
                  <h4>{criteria[i].title}</h4>
                  <p>
                    {i === 0
                      ? '近 7 天的趋势已生成，6 项测试全部通过。'
                      : '本周与上周按星期对齐，正在校验缺失日期。'}
                  </p>
                  <div className="pc-branch">
                    <GitBranch size={14} />
                    compare/{criteria[i].work}
                  </div>
                </div>
              ))}
            </aside>
          </div>
        )}
        {!ready && (
          <button className="pc-view-logs" aria-expanded={logs} onClick={() => expand(!logs)}>
            <ListChecks size={17} />
            {logs ? '收起执行记录' : '展开三路执行记录'}
            <div className="push" />
            {'1 项完成 · 1 项待回复 · 1 项验证中'}
            <ChevronDown size={15} />
          </button>
        )}
        {logs && (
          <div className="pc-log-grid">
            {agents.slice(0, 3).map((a, i) => (
              <article key={i} className="pc-card pc-trace">
                <div className="pc-by">
                  <Logo n={i} size={22} />
                  <div>
                    <strong>{a.name}</strong>
                    <small>{a.model}</small>
                  </div>
                  <span className={'pc-stat st' + (ready ? 0 : i)}>
                    {ready ? (
                      <CircleCheck size={14} />
                    ) : i === 1 ? (
                      <Clock3 size={14} />
                    ) : i === 2 ? (
                      <FlaskConical size={14} />
                    ) : (
                      <CircleCheck size={14} />
                    )}
                    {ready ? '已完成' : ['已完成', '等待回复', '验证中'][i]}
                  </span>
                </div>
                <div className="pc-branch">
                  <GitBranch size={14} />
                  compare/{criteria[i].work}
                  <span className="push" />{' '}
                  {ready ? criteria[i].elapsed : i === 0 ? '38 秒' : '40 秒'}
                </div>
                <div className="pc-history">
                  {trace.slice(0, !ready && i === 1 ? 2 : 4).map((row, j) => {
                    const I = [FolderSearch, FilePenLine, FileCode2, FlaskConical][j]
                    return (
                      <div key={j}>
                        <I size={15} />
                        {row[i]}
                      </div>
                    )
                  })}
                </div>
                <div className="pc-log-description">
                  <b>{criteria[i].title}</b>
                  <p>
                    {!ready && i === 1
                      ? '已按日汇总数据，等待确定峰值的展示方式。'
                      : i === 1 && response !== null
                        ? questions[response] + '。'
                        : criteria[i].detail}
                  </p>
                </div>
                {!ready && i === 1 ? (
                  <div className="pc-log-hold">等待确认峰值标记方式。</div>
                ) : (
                  <div className="pc-log-result">
                    <CircleCheck size={14} />
                    {!ready && i === 2 ? '3 / 7 项测试通过' : criteria[i].test + ' 项测试全部通过'}
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
        {ready && (
          <div className="pc-past">
            <CircleCheck size={16} />
            已回复 Claude Code　·　{questions[response]}
            <div className="push" />
            <button className="primary" onClick={() => setPage('parallel')}>
              查看三个方案
              <ArrowRight size={15} />
            </button>
          </div>
        )}
      </div>
      {!ready && (
        <div className="pc-footer">
          <div className="pc-promptline">
            <button>
              <Plus size={17} />
            </button>
            <div className="pc-to">
              全部 Agent <ChevronDown size={13} />
            </div>
            <i />
            <input placeholder="给所有 Agent 补充要求…" />
            <button className="pc-ask">
              <ArrowUp size={17} />
            </button>
          </div>
          <button className="pc-stop">
            <Square size={12} fill="currentColor" />
            停止全部
          </button>
        </div>
      )}
    </>
  )
}
export default function Compare(props: CompareProps) {
  const { page, agents, selected, pick, Logo, response } = props
  const [large, zoom] = useState<number | null>(null),
    [applied, accept] = useState<number | null>(null),
    [tests, tab] = useState(false)
  function select(i: number) {
    pick(i)
    tab(false)
  }
  return (
    <div className={'pc ' + (page === 'parallel' ? 'pc-overview' : '')}>
      <Banner {...props} />
      {page === 'compare-live' ? (
        <Live {...props} />
      ) : (
        <>
          {page === 'compare-code' ? (
            <Diff {...props} />
          ) : (
            <>
              <div className="pc-priority">
                <strong>你更想看清什么？</strong>
                <div className="push" />
                {goals.map((v, i) => (
                  <button key={i} aria-pressed={i === selected} onClick={() => select(i)}>
                    {v}
                  </button>
                ))}
              </div>
              <div className="pc-grid">
                {[0, 1, 2].map((id) => (
                  <FocusCard
                    key={id}
                    {...props}
                    id={id}
                    zoom={zoom}
                    pick={select}
                    showTests={(i) => {
                      pick(i)
                      tab(true)
                    }}
                  />
                ))}
              </div>
              <Evidence {...props} tests={tests} tab={tab} />
            </>
          )}
          <ResultFooter {...props} apply={() => accept(selected)} applied={applied} />
        </>
      )}
      {large !== null && (
        <div className="pc-zoom" onClick={() => zoom(null)}>
          <section>
            <div>
              <Logo n={large} />
              {agents[large].name}
              <span className="push" />
              <X size={19} />
            </div>
            <Widget n={large} response={response} />
          </section>
        </div>
      )}
    </div>
  )
}
