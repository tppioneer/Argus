import { useState, type Dispatch, type SetStateAction } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  CheckCircle2,
  ChevronRight,
  CircleHelp,
  FileCheck2,
  GitBranch,
  GitMerge,
  GitPullRequest,
  Layers,
  LockKeyhole,
  MessagesSquare,
  Network,
  Play,
  ScanSearch,
  ShieldCheck,
  Split,
  Workflow,
  Download,
  RefreshCw,
} from 'lucide-react'
import { enterToSend } from '../../components/chat/enterToSend'
import { avatar, Project } from './RelayFrame'
import {
  advance,
  branch,
  decide,
  delivery,
  directory,
  exportText,
  initialPlan,
  issues,
  jobs,
  mr,
  questions,
  refs,
  remaining,
  revise,
  splitRequest,
  status,
  two,
  type Decision,
  type Job,
  type Plan,
} from './sixPlan'
import './sixIssues.css'

export type Controller = { plan: Plan; update: Dispatch<SetStateAction<Plan>> }
export function Question({
  plan,
  update,
  item,
  after,
}: { item: Decision; after?: () => void } & Controller) {
  const [choice, select] = useState('')
  const done = plan.answers[item.key]
  return (
    <div className="six-question">
      <div className="six-kicker">
        <CircleHelp size={17} />
        {item.ref}　·　任务 {two(item.job)}　/　{done ? '已处理' : '需要你决定'}
      </div>
      <h2>{item.title}</h2>
      <p>{item.reason}</p>
      {item.choices.map((c, i) => (
        <button
          key={c}
          type="button"
          disabled={!!done}
          aria-pressed={(done || choice) === c}
          onClick={() => select(c)}
        >
          <span />
          <div>
            <strong>{c}</strong>
            <small>{item.impacts[i]}</small>
          </div>
        </button>
      ))}
      <footer>
        {done ? (
          <span>已确认 · {done}</span>
        ) : (
          <>
            <span>仅应用于 Orbit Web 的当前任务</span>
            <button
              disabled={!choice}
              className="six-primary"
              onClick={() => {
                update((p) => decide(p, item.key, choice))
                after?.()
              }}
            >
              确认决定 <Check size={15} />
            </button>
          </>
        )}
      </footer>
    </div>
  )
}

// Both the sidebar inbox and the Bot view read the same decisions.
export function sixInbox({
  plan,
  update,
  past,
  selected,
  choose,
  back,
}: Controller & {
  past: boolean
  selected: string
  choose: (id: string) => void
  back: () => void
}) {
  const rows = questions(plan).filter((d) => !!plan.answers[d.key] === past)
  const current = rows.find((q) => q.key === selected)
  return {
    rows: rows.map((d) => (
      <button
        className={'order six-order' + (current === d ? ' ordered' : '')}
        key={d.key}
        onClick={() => choose(d.key)}
      >
        <div>
          {avatar(22)}小汐<time>{d.ref}</time>
        </div>
        <strong>{d.title}</strong>
        <div>
          <span>Orbit Web</span>
          <em>{past ? '已确认' : d.key.startsWith('approve') ? '批准修改' : '业务决策'}</em>
        </div>
      </button>
    )),
    detail: current && (
      <section className="request six-inbox">
        <div className="breadcrumb">
          <Project id="orbit" />
          <ChevronRight size={14} />
          六张问题单
          <div className="push" />
          <button onClick={back}>
            查看批次 <ArrowRight size={14} />
          </button>
        </div>
        <Question
          key={current.key}
          plan={plan}
          update={update}
          item={current}
          after={() => choose(rows.find((q) => q !== current)?.key || '')}
        />
      </section>
    ),
  }
}

const steps = ['提出目标', '核对上下文', '确认拆分', '并行执行', '交付结果']
function JobTitle({ job: j }: { job: Job }) {
  return (
    <div className="six-job">
      <span>{two(j.id)}</span>
      <div>
        <strong>{j.title}</strong>
        <small>{refs(j)}</small>
      </div>
    </div>
  )
}
export function SixIssues({
  plan: p,
  update,
  worker,
  view,
  show,
}: Controller & { worker: string; view: string; show: (v: string) => void }) {
  const [draft, edit] = useState('')
  const [error, warn] = useState('')
  const all = jobs(p.split),
    pending = remaining(p)
  const complete = p.finished.length === all.length
  const live = p.stage === 'run'
  const running = all.filter((j) => status(p, j) === '执行中')
  const question = pending.find((q) => q.key === view) ?? pending[0]
  const detail = all.find((j) => String(j.id) === view)
  const index = complete ? 4 : live ? 3 : p.stage === 'plan' ? 2 : p.stage === 'analysis' ? 1 : 0
  const patch = (fields: Partial<Plan>) => update((old) => ({ ...old, ...fields }))
  function analyze() {
    if (!p.prompt.trim()) return
    if (/Nova|Atlas|跨项目|其他项目/i.test(p.prompt))
      return warn('小汐只处理 Orbit Web 的问题，请移除其他项目的要求。')
    warn('')
    patch({
      stage: 'analysis',
      split: revise({ ...p, stage: 'plan', split: false }, p.prompt).split,
    })
  }
  function adjust() {
    const next = revise(p, draft.trim())
    if (next === p) return warn('这个示例支持拆开或合并 #1053 和 #1054。未更改当前方案。')
    warn('')
    edit('')
    update(next)
  }
  const back = (
    <button className="six-link" onClick={() => show('board')}>
      <ArrowLeft size={15} />
      {complete ? '返回交付清单' : '返回进度'}
    </button>
  )
  const phases = (j: Job) => (
    <span className="six-state" data-phase={status(p, j)}>
      {status(p, j)}
    </span>
  )
  const next = (
    <button className="six-primary" disabled={!running.length} onClick={() => update(advance)}>
      <Play size={14} />
      推进演示
    </button>
  )
  const intention = <div className="six-goal">{p.prompt}</div>
  const headline = (title: string, subtitle: string) => (
    <header>
      {avatar(46)}
      <div>
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>
    </header>
  )
  return (
    <div className="six-scroll" key={index + '-' + view}>
      <div className="six">
        <div className="six-steps">
          <Project id="orbit" />
          <i />
          {steps.map((s, i) => (
            <span key={s} data-active={index === i} data-past={index > i}>
              <b>{index > i ? <Check size={12} /> : i + 1}</b>
              {s}
            </span>
          ))}
          <em>模拟演练</em>
        </div>
        {p.stage === 'input' ? (
          <>
            {headline(
              '这 6 张问题单，想怎么处理？',
              '告诉我优先级和约束，我会先核对问题之间的关系。',
            )}
            <div className="six-panel">
              <div className="six-bar">
                <Layers size={16} />
                已选问题单 <b>6</b>
                <em>Orbit Web · 示例数据</em>
              </div>
              <div className="six-issues">
                {issues.map((i) => (
                  <div key={i.id}>
                    <span>#{i.id}</span>
                    {i.title}
                  </div>
                ))}
              </div>
              <div className="six-input">
                <textarea
                  rows={3}
                  aria-label="批次目标"
                  value={p.prompt}
                  onChange={(e) => {
                    warn('')
                    patch({ prompt: e.target.value })
                  }}
                  onKeyDown={(e) => enterToSend(e, analyze)}
                />
                <footer>
                  <ShieldCheck size={17} />
                  本批授权
                  <select
                    aria-label="本批授权"
                    value={p.manual ? 'manual' : 'auto'}
                    onChange={(e) => patch({ manual: e.target.value === 'manual' })}
                  >
                    <option value="auto">授权范围内自主处理</option>
                    <option value="manual">逐项确认</option>
                  </select>
                  <button className="six-primary" disabled={!p.prompt.trim()} onClick={analyze}>
                    发送目标 <ArrowUp size={16} />
                  </button>
                </footer>
              </div>
            </div>
            <p className="six-note">
              <LockKeyhole size={15} />
              {p.manual ? '每项写入前单独确认。' : '允许常规修复、运行测试和创建 MR。'}{' '}
              业务规则由你决定，不自动合并。
            </p>
          </>
        ) : p.stage === 'analysis' ? (
          <>
            {intention}
            {headline('已核对 6 张原单，发现两组关联', '只读分析完成 · 未新建执行会话或工作区')}
            <div className="six-panel">
              <div className="six-bar">
                <ScanSearch size={17} />
                判断依据<em>主 Agent · 小汐</em>
              </div>
              {[
                [
                  '核对来源',
                  '6 张单都属于 Orbit Web。已有会话 S-1042 处理弱网重试，#1054 关注重复提交后的用户反馈，分开跟进。',
                ],
                [
                  '追踪搜索状态',
                  '#1050 重载列表、#1055 从详情返回，都会进入 useFilters 的初始化逻辑。建议联合修复，保留两个验收点。',
                ],
                [
                  '检查订单依赖',
                  '#1053 取消订单与 #1054 重复提交都读取订单状态。两项业务规则仍需你决定。',
                ],
                [
                  '提取交付要求',
                  '搜索和上传影响客户，优先处理。#1051 需要覆盖新旧版接口。#1052 可独立验证。',
                ],
              ].map(([title, body]) => (
                <div className="six-evidence" key={title}>
                  <CheckCircle2 size={17} />
                  <div>
                    <strong>{title}</strong>
                    <p>{body}</p>
                  </div>
                </div>
              ))}
            </div>
            <footer>
              <button className="six-link" onClick={() => patch({ stage: 'input' })}>
                <ArrowLeft size={15} />
                修改目标
              </button>
              <button className="six-primary" onClick={() => patch({ stage: 'plan' })}>
                查看拆解方案 <ArrowRight size={16} />
              </button>
            </footer>
          </>
        ) : p.stage === 'plan' ? (
          <>
            {p.adjustment ? <div className="six-goal">{p.adjustment}</div> : intention}
            {headline(
              '6 张问题单，建议拆成 ' + all.length + ' 个执行任务',
              p.split
                ? '订单已拆开，任务 05 等任务 04 验证通过后再写入。其他分组不变。'
                : '搜索问题共用一次修复，订单问题共用一套校验。你可以调整分组。',
            )}
            <div className="six-panel">
              <div className="six-bar">
                <Network size={16} />
                拆分方案 <b>v{p.revision}</b>
                <em>确认前不写入代码</em>
              </div>
              {all.map((j) => (
                <div className="six-row" key={j.id}>
                  <JobTitle job={j} />
                  <span className="six-priority" data-high={j.id < 3}>
                    P{j.id < 3 ? 1 : 2}
                  </span>
                  <p>{j.reason}</p>
                </div>
              ))}
            </div>
            <div className="six-adjust">
              <textarea
                rows={1}
                aria-label="调整拆分"
                placeholder="用一句话调整拆分…"
                value={draft}
                onChange={(e) => {
                  edit(e.target.value)
                  warn('')
                }}
                onKeyDown={(e) => enterToSend(e, adjust)}
              />
              <button disabled={!draft.trim()} onClick={adjust} aria-label="发送调整">
                <ArrowUp size={17} />
              </button>
            </div>
            <footer>
              <button
                className="six-link"
                onClick={() => {
                  edit(p.split ? '把两张订单问题合并处理' : splitRequest)
                  warn('')
                }}
              >
                {p.split ? <GitMerge size={15} /> : <Split size={15} />}
                {p.split ? '合并两张订单问题' : '试试将 #1053 和 #1054 拆开'}
              </button>
              <button
                className="six-primary"
                disabled={!!draft.trim()}
                onClick={() => {
                  warn('')
                  patch({ stage: 'run' })
                }}
              >
                确认拆分并派发 <ArrowRight size={16} />
              </button>
            </footer>
            <p className="six-note">
              <ShieldCheck size={15} />
              {p.manual ? '逐项确认后修改' : '授权范围内自主处理'} · 业务决策仍需确认
            </p>
          </>
        ) : detail ? (
          <>
            {headline(
              detail.title,
              refs(detail) + '　·　任务 ' + two(detail.id) + '　·　' + status(p, detail),
            )}
            <div className="six-panel">
              <div className="six-bar">
                <FileCheck2 size={16} />
                执行记录
                <em>
                  {worker} · W-{two(detail.id)}
                </em>
              </div>
              <div className="six-detail">
                <strong>变更范围</strong>
                <p>{detail.reason}</p>
                <code>{detail.file}</code>
                {questions(p)
                  .filter((q) => q.job === detail.id)
                  .map((q) => (
                    <p key={q.key}>
                      {q.title}　{p.answers[q.key] || '等待确认'}
                    </p>
                  ))}
                <strong>验收记录</strong>
                {delivery(p)
                  .filter((i) => i.job.id === detail.id)
                  .map((i) => (
                    <p key={i.id}>
                      #{i.id}　{i.check}　{p.finished.includes(detail.id) ? '通过' : '待验证'}
                    </p>
                  ))}
                {p.finished.includes(detail.id) && (
                  <p>
                    测试通过 {detail.tests}/{detail.tests}　·　MR {mr(detail)} 待检视
                  </p>
                )}
                {['执行中', '已验证'].includes(status(p, detail)) && (
                  <>
                    <strong>独立 Worktree</strong>
                    <code>
                      {branch(detail)}　·　{directory(detail)}
                    </code>
                  </>
                )}
              </div>
            </div>
            <footer>
              {back}
              {pending.some((q) => q.job === detail.id) && (
                <button
                  className="six-primary"
                  onClick={() => show(pending.find((q) => q.job === detail.id)!.key)}
                >
                  去决定 <ArrowRight size={15} />
                </button>
              )}
            </footer>
          </>
        ) : complete ? (
          <>
            {headline(
              '6 张问题单全部验证通过',
              all.length +
                ' 个执行任务 · ' +
                all.reduce((n, j) => n + j.tests, 0) +
                ' 项测试通过 · ' +
                all.length +
                ' 个 MR 待检视，尚未合并',
            )}
            <div className="six-panel">
              <div className="six-bar">
                <FileCheck2 size={17} />
                按原单交付<em>#1050 与 #1055 共用一次修复</em>
              </div>
              {delivery(p).map((i) => (
                <button
                  className="six-row six-result"
                  key={i.id}
                  onClick={() => show(String(i.job.id))}
                >
                  <CheckCircle2 size={17} />
                  <div>
                    <strong>
                      #{i.id}　{i.title}
                    </strong>
                    <small>{i.decision || i.check}</small>
                  </div>
                  <span>任务 {two(i.job.id)}</span>
                  <b>
                    <GitPullRequest size={15} /> {mr(i.job)}
                  </b>
                  <ChevronRight size={15} />
                </button>
              ))}
            </div>
            <footer>
              <button
                className="six-link"
                onClick={() => {
                  update(initialPlan())
                  show('board')
                }}
              >
                <RefreshCw size={15} />
                重新演练
              </button>
              <a
                className="six-primary"
                download="Orbit-Web-results.md"
                href={'data:text/markdown;charset=utf-8,' + encodeURIComponent(exportText(p))}
              >
                <Download size={15} />
                导出本批结果
              </a>
            </footer>
          </>
        ) : view === 'trees' ? (
          <>
            {headline(
              '执行会话与独立工作区',
              '已分配 ' +
                (p.finished.length + running.length) +
                ' 个 Worktree · 开始修改时创建，等待期间不占用工作区。',
            )}
            <div className="six-panel">
              <div className="six-bar">
                <GitBranch size={16} />
                Orbit Web
                <em>
                  {worker} · {all.length} 个执行会话
                </em>
              </div>
              {all.map((j) => (
                <div key={j.id} className="six-row six-tree">
                  <JobTitle job={j} />
                  <div>
                    <strong>
                      W-{two(j.id)}　
                      {['执行中', '已验证'].includes(status(p, j)) ? branch(j) : '未分配'}
                    </strong>
                    <small>
                      {['执行中', '已验证'].includes(status(p, j))
                        ? directory(j)
                        : j.depends
                          ? '等待业务决定及前置验证'
                          : '等待本项确认'}
                    </small>
                  </div>
                  {phases(j)}
                </div>
              ))}
            </div>
            <footer>{back}</footer>
          </>
        ) : view !== 'board' && question ? (
          <>
            {headline(
              '还有 ' + pending.length + ' 项需要你决定',
              '已验证 ' +
                p.finished.length +
                ' 项 · 执行中 ' +
                running.length +
                ' 项。决定同步到「待处理」。',
            )}
            <div className="six-panel">
              <Question
                key={question.key}
                plan={p}
                update={update}
                item={question}
                after={() => show('board')}
              />
            </div>
            <footer>{back}</footer>
          </>
        ) : (
          <>
            {headline(
              p.finished.length + ' / ' + all.length + ' 项已验证，' + running.length + ' 项执行中',
              pending.length
                ? '有 ' +
                    pending.length +
                    ' 个问题需要你决定。' +
                    (running.length ? '其他任务继续执行。' : '等待确认后继续。')
                : '所有决定已确认，按任务依赖继续执行。',
            )}
            {pending.length > 0 && (
              <button className="six-callout" onClick={() => show(pending[0].key)}>
                <CircleHelp size={19} />
                <div>
                  <strong>
                    {pending[0].ref}　{pending[0].title}
                  </strong>
                  <small>也可前往「待处理」集中决定</small>
                </div>
                <b>
                  去决定 <ChevronRight size={15} />
                </b>
              </button>
            )}
            <div className="six-panel">
              <div className="six-bar">
                <Workflow size={16} />
                任务进度 <b>{all.length}</b>
                <button className="six-link" onClick={() => show('trees')}>
                  <GitBranch size={15} />
                  查看工作区
                </button>
              </div>
              {all.map((j) => {
                const q = pending.find((d) => d.job === j.id)
                const done = p.finished.includes(j.id)
                return (
                  <button
                    className="six-row six-task"
                    key={j.id}
                    onClick={() => show(q?.key || String(j.id))}
                  >
                    <JobTitle job={j} />
                    <p>
                      {q
                        ? q.key.startsWith('approve')
                          ? '等待写入授权'
                          : '业务规则需要确认'
                        : done
                          ? j.tests + ' 项测试通过 · MR ' + mr(j)
                          : status(p, j) === '等待 04'
                            ? '等待订单状态校验通过'
                            : j.depends
                              ? '任务 04 已验证 · 独立分支继续'
                              : p.answers[j.id === 4 ? 'refund' : ''] ||
                                '独立 Worktree · ' + branch(j)}
                    </p>
                    {phases(j)}
                    <ChevronRight size={15} />
                  </button>
                )
              })}
            </div>
            <footer>
              <span>
                <MessagesSquare size={15} />
                点击任务查看决定或执行记录
              </span>
              {next}
            </footer>
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </div>
    </div>
  )
}
