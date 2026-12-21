import { enterToSend } from '../../components/chat/enterToSend'
import {
  Activity,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Eye,
  Folder,
  FolderGit2,
  GitPullRequest,
  Layers,
  LockKeyhole,
  Paperclip,
  Pause,
  ShieldCheck,
  X,
} from 'lucide-react'
import { useState } from 'react'
import { robot, mcp, opencode, projects } from './fixtures'
import { logo, pad, proj } from './marks'
import { busy, complete, labels, type Task, type Decision } from './queue'
type OverviewProps = {
  tasks: Task[]
  decisions: number
  routeCount: number
  open: (which?: Decision) => void
  hold: boolean
  setHold: (value: boolean) => void
  queued: boolean
  run: () => void
  events: string[]
  waiting: number
  alert: boolean
}
export function Overview({
  tasks,
  decisions,
  routeCount,
  open,
  hold,
  setHold,
  queued,
  run,
  events,
  waiting,
  alert,
}: OverviewProps) {
  const [full, show] = useState(false),
    [log, logOpen] = useState(false)
  const completeCount = tasks.filter(complete).length

  return (
    <div className="bot-page">
      <div className={'bot-sheet' + (full ? ' is-full' : '')}>
        <div className="bot-summary">
          {logo(robot, 46)}
          <div>
            <h1>后台任务</h1>
            <p>8 项任务　·　子会话独立执行　·　模型自动轮询</p>
          </div>
          {pad}
          <button className="mini view-events" aria-expanded={log} onClick={() => logOpen(!log)}>
            <Activity size={16} />
            活动记录
            <ChevronDown size={13} />
          </button>
        </div>
        {log && (
          <div className="event-log">
            <h4>
              最近的活动{pad}
              <button onClick={() => logOpen(false)}>
                <X size={15} />
              </button>
            </h4>
            {events.map((e, i) => (
              <p key={i}>
                <CheckCircle2 size={14} />
                {e}
              </p>
            ))}
          </div>
        )}
        <div className="overview-title">
          <div>
            <strong>{decisions ? '有 ' + decisions + ' 个决定待处理' : '目前无需你处理'}</strong>
            <p>
              {alert
                ? '所有未完成任务都在等待你的决定。'
                : routeCount > 1
                  ? '先确认项目，' + routeCount + ' 项分析可以一起继续。'
                  : routeCount
                    ? '还有 1 项分析需要确认所属项目。'
                    : decisions
                      ? '需修改的任务分别等待审批。'
                      : '后台结果会统一收集，随时可以回来查看。'}
            </p>
          </div>
          {pad}
          {!!decisions && (
            <button className="primary ov-open" onClick={() => open()}>
              查看待处理
              <ArrowRight size={15} />
            </button>
          )}
        </div>
        <div className="segments">
          {(
            [
              [waiting, '等待决定', '#eeac46'],
              [tasks.filter(busy).length, '执行中', '#5397f5'],
              [Number(queued), '待派发', '#d5ddeb'],
              [completeCount, '已结束', '#49b596'],
            ] as const
          ).map(([n, l, c]) => (n ? <span key={l} style={{ flex: n, background: c }} /> : null))}
        </div>
        <div className="key">
          <span>等待决定 {waiting}</span>
          <span>执行中 {tasks.filter(busy).length}</span>
          <span>待派发 {Number(queued)}</span>
          <span>已结束 {completeCount}</span>
        </div>
        <div className="blocklist">
          <div className="blocktitle">
            <span>优先处理</span>
            {pad}
            <span>按影响范围排序</span>
          </div>
          {routeCount > 0 && (
            <button className="decision-link" onClick={() => open('route')}>
              <span className="dicon">
                <FolderGit2 size={19} />
              </span>
              <div>
                <b>确认“客户门户”属于 Orbit Web</b>
                <small>影响 {routeCount} 个会话　·　只读分析</small>
              </div>
              {pad}
              <b className="smalllink">
                确认项目
                <ChevronRight size={14} />
              </b>
            </button>
          )}
          {tasks.some((t) => t.phase === 'plan') && (
            <button className="decision-link" onClick={() => open('plan')}>
              <span className="dicon amber">
                <LockKeyhole size={18} />
              </span>
              <div>
                <b>弱网下重复提交订单</b>
                <small>Orbit Web　·　S-1042　·　需单独授权</small>
              </div>
              {pad}
              <b className="smalllink">
                核对方案
                <ChevronRight size={14} />
              </b>
            </button>
          )}
          {!decisions && (
            <div className="empty-info">
              <CheckCircle2 size={16} />
              暂时没有待处理事项
            </div>
          )}
          <button className="all-eight" onClick={() => show(!full)}>
            {full ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            {full ? '收起任务清单' : '展开全部 8 项任务'}
          </button>
          {full && (
            <div className="everything">
              {tasks.map((t) => (
                <div key={t.n} className={'act-' + t.phase}>
                  {logo(t.icon, 14)}
                  <small>S-{t.n}</small>
                  <span>{t.title}</span>
                  {pad}
                  <small>{t.project}</small>
                  <b>{labels[t.phase]}</b>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="throttle">
          <div className="control">
            <Layers size={18} color="#5483c9" />
            <b>待处理积压时，放慢新任务派发</b>
            <span className="try-mode">试用</span>
            {pad}
            <button
              className="switch"
              role="switch"
              aria-label="调节派发速度"
              aria-checked={hold}
              onClick={() => setHold(!hold)}
            >
              <i />
            </button>
          </div>
          <p>
            {hold
              ? '有 2 个决定待处理时，优先派发无需确认的任务。执行中的任务继续，空闲时恢复派发。'
              : '按可用并发名额正常派发，不根据待处理数量减速。'}
          </p>
          {queued && (
            <div className="holding">
              <Pause size={14} />
              暂缓 1 项可能需要确认的分析{pad}
              <button onClick={run}>
                仍然派发
                <ArrowUpRight size={14} />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
export function MergeReview() {
  const [done, finish] = useState(false),
    [view, show] = useState(-1),
    [draft, edit] = useState(''),
    [query, ask] = useState('')
  function send() {
    if (!draft.trim()) return
    ask(draft)
    edit('')
  }
  const items = [
    [
      1186,
      '统一登录令牌刷新逻辑',
      0,
      '查看令牌失效后的重试条件',
      '并发刷新缺少互斥保护，两个请求可能使用同一旧令牌。',
      'src/auth/refresh.ts',
      '86',
      '先复用进行中的刷新请求，再允许下一次尝试。',
    ],
    [
      1187,
      '为退款回调增加幂等校验',
      1,
      '核对重复回调的处理路径',
      '相同退款编号重复回调时已有幂等保护。',
      'src/refund/webhook.ts',
      '118',
      '保留重复回调的回归测试。',
    ],
    [
      1188,
      '重构订单筛选与分页逻辑',
      0,
      '读取表格筛选参数的传递方式',
      '翻页操作只传递页码，未保留状态筛选。',
      'src/orders/useOrderList.ts',
      '42',
      '在分页请求中保留筛选条件，并验证返回上一页的结果。',
    ],
    [
      1189,
      '将报表导出改为异步任务',
      1,
      '检查任务取消和异常路径',
      '取消时会终止轮询，未发现资源泄漏。',
      'src/reports/export.ts',
      '75',
      '建议保留取消分支的集成测试。',
    ],
  ] as const
  return (
    <div className="bot-page mr-page">
      <div className="bot-sheet">
        <div className="mr-chat">
          <div>帮我检视 Orbit Web 待审的 MR，先别发评论。</div>
        </div>
        <div className="mr-author">
          {logo(robot, 32)}
          <b>小汐</b>
          {pad}
          <span className="scope">
            <Eye size={13} />
            只读检视
          </span>
        </div>
        <div className="mr-trace">
          <CheckCircle2 size={14} />
          {logo(mcp, 15)}GitLab MCP <ChevronRight size={13} />
          <code>list_merge_requests</code> · 4 项
        </div>
        <p className="mr-answer">
          {done
            ? '4 项检视已结束。Orbit Web 有两处需要关注，其余两项未发现阻塞问题。未发布评论。'
            : '找到 4 个待审的 MR，已交给 4 个独立会话检视。你可以继续其他工作，结果会在这里汇总。'}
        </p>
        <div className="mr-list">
          <div className="mr-head">
            <GitPullRequest size={17} />
            <b>待审 MR</b>
            <span>{done ? '4 项已完成' : '4 项检视中'}</span>
            {pad}
            <small>{logo(opencode, 15)}OpenCode　·　自动轮询</small>
          </div>
          {items.map(([id, title, k, inspect, issue, path, ln, change], i) => (
            <div className="mr-item" key={id}>
              <button
                className="mr-row"
                aria-expanded={view === i}
                onClick={() => show(view === i ? -1 : i)}
              >
                <span className="mr-id">!{id}</span>
                <b>{title}</b>
                {pad}
                {proj(projects[0])}
                <span className={done && !k ? 'mr-warn' : done ? 'mr-checked' : 'mr-doing'}>
                  {done ? (k ? '未发现阻塞' : '需关注') : '查看进度'}
                </span>
                {view === i ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
              </button>
              {view === i && (
                <div className="mr-issue">
                  <div>
                    独立会话 S-{1300 + i}
                    {done ? '　·　' + path + '　·　第 ' + ln + ' 行' : ''}
                  </div>
                  <p>{done ? issue : inspect + '。'}</p>
                  {done && <p>{change}</p>}
                </div>
              )}
            </div>
          ))}
          <div className="mr-tail">
            <ShieldCheck size={15} />
            仅收集检视意见，不会修改分支或发布评论。{pad}
            {!done ? (
              <button
                className="mr-sim"
                onClick={() => {
                  finish(true)
                  show(0)
                }}
              >
                模拟检视完成
                <ArrowRight size={15} />
              </button>
            ) : (
              <span>
                <CheckCircle2 size={15} />
                已汇总
              </span>
            )}
          </div>
        </div>
        {query && (
          <div className="mr-feedback">
            <Check size={14} />
            已记录补充要求　·　{query}
          </div>
        )}
        <div className="composer-a mr-composer">
          <textarea
            onKeyDown={(event) => enterToSend(event, send)}
            value={draft}
            onChange={(e) => edit(e.target.value)}
            rows={2}
            placeholder="询问进度，或补充检视要求…"
          />
          <div>
            <Paperclip size={16} />
            <Folder size={15} />
            项目　Orbit Web　{logo(opencode, 14)}子 Agent　OpenCode{pad}
            <button className="send" disabled={!draft.trim()} onClick={send}>
              <ArrowUp size={16} />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
