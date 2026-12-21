import { type ReactNode, useState, useRef, useEffect } from 'react'
import {
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  GitBranch,
  GitPullRequest,
  MessagesSquare,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  ArrowLeft,
  FileCode2,
  CheckCircle2,
} from 'lucide-react'
import { enterToSend } from '../../components/chat/enterToSend'
import { avatar } from './RelayFrame'
import type { Controller } from './SixIssues'
import {
  batch,
  status,
  delivery,
  initialPlan,
  message,
  advance,
  retryTask,
  refs,
  two,
  remaining,
  branch,
  receipt,
  progress,
  publish,
  gitState,
  mr,
  type Job,
  type Plan,
} from './sixPlan'

type Props = Controller & { view: string; show: (v: string) => void }
const append = '再帮我处理 #1056 和 #1057。'
export function ChatDock({
  plan: p,
  update,
  view,
  show,
  children,
}: Props & { children?: ReactNode }) {
  const [draft, edit] = useState('')
  const input = useRef<HTMLTextAreaElement>(null)
  const live = p.stage === 'run'
  const done = live && batch(p).length === p.finished.length
  const last = p.notice ?? p.log.at(-1)?.reply
  const history = view === 'chat'
  const send = (s: string) => {
    if (!s.trim()) return
    update((prev) =>
      live
        ? message(prev, s)
        : {
            ...prev,
            log: [
              ...prev.log,
              {
                request: s,
                reply: /进度|状态/.test(s)
                  ? '6 张原单已核对，尚未派发。查看方案后可以调整分组。'
                  : '本轮仅核对来源和依赖。查看拆解方案后可调整分组，派发后可追加问题单。',
              },
            ],
          },
    )
    edit('')
    if (live && !history) show('board')
    input.current?.focus()
  }
  return (
    <div className="six-dock">
      {children}
      {!children && last && !history && (
        <div className="six-last" role="status">
          {avatar(24)}
          <span>{last}</span>
        </div>
      )}
      <div className="six-chatbox">
        <textarea
          ref={input}
          rows={1}
          placeholder={live ? '继续对话、追加问题单或查询进度…' : '询问接下来的安排…'}
          aria-label="继续对话"
          value={draft}
          onChange={(e) => edit(e.target.value)}
          onKeyDown={(e) => enterToSend(e, () => send(draft))}
        />
        <div>
          {live && (
            <button className="six-link" onClick={() => show(history ? 'board' : 'chat')}>
              <MessagesSquare size={15} />
              {history ? '任务面板' : '对话记录'}
              {p.log.length ? ' · ' + p.log.length : ''}
            </button>
          )}
          {live && p.added.length < 2 && <button onClick={() => send(append)}>追加两单</button>}
          {live && (
            <button onClick={() => send(done ? '#1056 的结果呢？' : '整体进度怎么样？')}>
              {done ? '查上传结果' : '问进度'}
            </button>
          )}
          <button
            className="six-send"
            aria-label="发送对话"
            disabled={!draft.trim()}
            onClick={() => send(draft)}
          >
            <ArrowUp size={16} />
          </button>
        </div>
      </div>
    </div>
  )
}

export function Board({ plan: p, update, view, show }: Props) {
  const all = batch(p),
    pending = remaining(p)
  const running = all.filter((j) => status(p, j) === '执行中')
  const collapsed = view === 'chat' || view === 'decision'
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (view === 'chat') end.current?.scrollIntoView({ block: 'nearest' })
  }, [view, p.log.length])
  const info = (j: Job) => {
    const state = status(p, j)
    const history = p.interruptions[j.id]
    if (state === '已终止') return history.at(-1)?.reason
    if (history?.length && (state === '执行中' || state === '排队中')) {
      const attempt = '第 ' + (history.length + 1) + ' 次执行'
      return state === '执行中'
        ? attempt + ' · ' + branch(j)
        : '等待' + attempt + ' · 保留 W-' + two(j.id)
    }
    if (state === '已验证') return j.tests + ' 项测试通过 · ' + receipt(p, j)
    if (state === '执行中') return j.depends ? '任务 04 已验证 · 独立分支继续' : branch(j)
    if (state === '排队中') return '有空位时自动开始'
    if (state === '等待 04') return '等待订单状态校验通过'
    if (state === '已暂停') return '发消息恢复 #' + j.tickets[0]
    if (state === '待批准') return '仅此项写入授权'
    return pending.find((q) => q.job === j.id)?.title
  }
  return (
    <>
      <header>
        {avatar(42)}
        <div>
          <h1>
            {delivery(p).length} 张问题单 · {all.length} 个执行任务
          </h1>
          <p>{progress(p)}</p>
        </div>
        <button
          className="six-link"
          aria-expanded={!collapsed}
          onClick={() => show(collapsed ? 'board' : 'chat')}
        >
          {collapsed ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
          {collapsed ? '展开任务' : '折叠任务'}
        </button>
      </header>
      {collapsed ? (
        <div className="six-history">
          <div className="six-goal">{p.prompt}</div>
          <p>
            {avatar(26)}已按确认的分组派发 {p.split ? 5 : 4} 个任务，业务规则由你决定。
          </p>
          {p.log.map((m, i) => (
            <section key={i}>
              {m.request && <div className="six-goal">{m.request}</div>}
              <p>
                {avatar(26)}
                {m.reply}
              </p>
            </section>
          ))}
          <div ref={end} />
        </div>
      ) : (
        <div className="six-panel">
          <div className="six-bar">
            <GitBranch size={16} />
            Orbit Web{' '}
            <b>
              Bot 并发 {running.length + p.otherRunning} / {p.limit}
              {p.otherRunning > 0 ? ' · 其他对话 ' + p.otherRunning + ' 项' : ''}
            </b>
            <button className="six-link" onClick={() => show('trees')}>
              查看工作区 <ChevronRight size={14} />
            </button>
          </div>
          {all.map((j) => {
            const q = pending.find((d) => d.job === j.id)
            const stopped = status(p, j) === '已终止'
            const row = (
              <button
                key={j.id}
                className={stopped ? 'six-task' : 'six-row six-task'}
                onClick={() => show(q?.key || String(j.id))}
              >
                <span className="six-no">{two(j.id)}</span>
                <div>
                  <strong>{j.title}</strong>
                  <small>
                    {refs(j)} {j.id === 2 && j.tickets.length === 2 && <em>已关联</em>}
                  </small>
                </div>
                <p>{info(j)}</p>
                <span className="six-state" data-phase={status(p, j)}>
                  {status(p, j)}
                </span>
                {!stopped && <ChevronRight size={14} />}
              </button>
            )
            return stopped ? (
              <div className="six-row six-stopped" key={j.id}>
                {row}
                <button
                  className="six-link six-retry"
                  aria-label={'重试 ' + refs(j)}
                  onClick={() => update((prev) => retryTask(prev, j.id))}
                >
                  <RotateCcw size={14} />
                  重试
                </button>
              </div>
            ) : (
              row
            )
          })}
        </div>
      )}
      {!collapsed && (
        <footer>
          {pending.length ? (
            <button className="six-link six-ask" onClick={() => show(pending[0].key)}>
              处理 {pending.length} 项决定 <ChevronRight size={14} />
            </button>
          ) : (
            <span>已确认全部决定</span>
          )}
          <button
            className="six-primary"
            disabled={!running.length}
            onClick={() => update(advance)}
          >
            <Play size={14} />
            推进演示
          </button>
        </footer>
      )}
    </>
  )
}
const changes = [
  {
    plus: 32,
    minus: 12,
    files: 3,
    before: 'const state = defaults',
    after: 'const state = restoreFilters() ?? defaults',
  },
  {
    plus: 86,
    minus: 24,
    files: 5,
    before: 'return response.data.url',
    after: 'return response.data?.url ?? response.url',
  },
  {
    plus: 18,
    minus: 6,
    files: 2,
    before: 'setPage(current)',
    after: 'setPage(Math.min(current, lastPage))',
  },
  { plus: 52, minus: 15, files: 4, before: 'cancel(order)', after: 'cancel(order, refundPolicy)' },
  {
    plus: 38,
    minus: 10,
    files: 3,
    before: 'submit(order)',
    after: 'submitOnce(order, duplicatePolicy)',
  },
  { plus: 12, minus: 4, files: 1, before: 'return csv', after: "return '\\uFEFF' + csv" },
]
function diff(j: Job) {
  const d = changes[j.id - 1]
  return j.tickets.includes(1053) && j.tickets.includes(1054)
    ? {
        ...d,
        plus: 90,
        minus: 25,
        files: 7,
        before: 'updateOrder(order)',
        after: 'updateOrder(order, refundPolicy, duplicatePolicy)',
      }
    : d
}
const commits = ['c414bf1', 'b30f79e', 'e1e78a3', 'd92c57f', '776fd43', '831cd48']
const target = 'main'
const verbs = ['', '', '仅提交', '提交并推送', '提交并创建 MR']
const steps = ['', '', '提交', '推送', '创建 MR']
function needed(p: Plan, j: Job, level: number) {
  return steps.slice(gitState(p, j) + 1, level + 1).join(' → ')
}
function reviewLabel(p: Plan, j: Job) {
  return gitState(p, j) > 1 ? commits[j.id - 1] + ' · ' + receipt(p, j) : '尚未提交'
}
export function GitDelivery({ plan: p, update, show }: Props) {
  const [level, setLevel] = useState(4)
  const [review, inspect] = useState<Job>()
  const [confirm, ask] = useState(false)
  const all = batch(p)
  const published = all.every((j) => gitState(p, j) === 4)
  const eligible = all.filter((j) => gitState(p, j) < level)
  const picked = eligible.filter((j) => !p.selected || p.selected.includes(j.id))
  const select = (list: Job[]) => update((prev) => ({ ...prev, selected: list.map((j) => j.id) }))
  const totalFiles = picked.reduce((sum, j) => sum + diff(j).files, 0)
  const testCount = all.reduce((sum, j) => sum + j.tests, 0)
  const action = steps
    .slice(Math.min(...picked.map((j) => gitState(p, j))) + 1, level + 1)
    .join('、')
  if (review) {
    const d = diff(review)
    return (
      <>
        <header>
          <FileCode2 size={26} />
          <div>
            <h1>{review.title}</h1>
            <p>
              {branch(review)}　·　{reviewLabel(p, review)}
            </p>
          </div>
        </header>
        <div className="six-panel">
          <div className="six-bar">
            关键变更 · {review.file}
            <em>
              {d.files} 文件　+{d.plus}　−{d.minus}
            </em>
          </div>
          <div className="six-diff">
            <code>−　{d.before}</code>
            <code>+　{d.after}</code>
          </div>
          <div className="six-bar">
            <CheckCircle2 size={16} />
            测试通过 {review.tests}/{review.tests}
            <em>原单验收</em>
          </div>
          {delivery(p)
            .filter((i) => i.job.id === review.id)
            .map((i) => (
              <div key={i.id} className="six-row six-check">
                <Check size={15} />
                <strong>#{i.id}</strong>
                <div>
                  {i.check}
                  {i.decision && <small>{i.decision}</small>}
                </div>
              </div>
            ))}
        </div>
        <footer>
          <button className="six-link" onClick={() => inspect(undefined)}>
            <ArrowLeft size={15} />
            返回交付清单
          </button>
          <button className="six-link" onClick={() => show(String(review.id))}>
            执行记录 <ChevronRight size={15} />
          </button>
        </footer>
      </>
    )
  }
  if (confirm) {
    return (
      <>
        <header>
          <ShieldCheck size={30} />
          <div>
            <h1>确认{action}</h1>
            <p>
              已选 {picked.length} 条独立分支 · {totalFiles} 个文件 · 仅模拟执行
            </p>
          </div>
        </header>
        <div className="six-panel">
          <div className="six-bar">
            <GitBranch size={16} />
            Orbit Web {level >= 3 ? ' · origin' : ''}
            <em>
              {level === 4
                ? 'MR 目标分支 · ' + target
                : level === 3
                  ? '推送至同名远程分支'
                  : '仅在本地提交'}
            </em>
          </div>
          {picked.map((j) => (
            <div className="six-row six-confirm" key={j.id}>
              <strong>{branch(j)}</strong>
              <span>{j.title}</span>
              <small>{needed(p, j, level)}</small>
            </div>
          ))}
        </div>
        <p className="six-note">
          <ShieldCheck size={15} />
          每个任务独立提交，已完成的步骤会跳过。{level === 4 ? 'MR 等待人工检视，不自动合并。' : ''}
        </p>
        <footer>
          <button className="six-link" onClick={() => ask(false)}>
            取消
          </button>
          <button
            className="six-primary"
            onClick={() => {
              update((prev) =>
                publish(
                  prev,
                  picked.map((j) => j.id),
                  level,
                ),
              )
              ask(false)
              setLevel(4)
            }}
          >
            确认{action}
          </button>
        </footer>
      </>
    )
  }
  return (
    <>
      <header>
        {avatar(44)}
        <div>
          <h1>
            {delivery(p).length} 张问题单
            {published ? '已交付，等待人工检视' : '已验证，核对 Git 交付'}
          </h1>
          <p>
            {all.length} 个独立分支 · {testCount} 项测试通过 ·{' '}
            {published ? all.length + ' 个 MR，均未合并' : '按执行任务分别提交'}
          </p>
        </div>
        {published && (
          <button
            className="six-link"
            onClick={() => {
              update(initialPlan())
              show('board')
            }}
          >
            <RefreshCw size={14} />
            重新演练
          </button>
        )}
      </header>
      <div className="six-panel six-git">
        <div className="six-bar">
          {published ? (
            <>
              <GitPullRequest size={17} />
              MR 回执
            </>
          ) : (
            <label>
              <input
                type="checkbox"
                aria-label="全选分支"
                checked={!!eligible.length && eligible.length === picked.length}
                disabled={!eligible.length}
                onChange={(e) => select(e.target.checked ? eligible : [])}
              />
              全选可交付分支
            </label>
          )}
          <em>{published ? '目标分支 · ' + target : '点击任务查看变更与测试'}</em>
        </div>
        {all.map((j) => {
          const d = diff(j),
            sent = gitState(p, j) > 1
          return (
            <div className="six-row six-branch" key={j.id}>
              {!published && (
                <input
                  type="checkbox"
                  aria-label={'选择 ' + branch(j)}
                  disabled={!eligible.includes(j)}
                  checked={picked.includes(j)}
                  onChange={(e) =>
                    select(e.target.checked ? [...picked, j] : picked.filter((r) => r !== j))
                  }
                />
              )}
              <button onClick={() => inspect(j)}>
                <div>
                  <strong>{j.title}</strong>
                  <small>{refs(j)}</small>
                </div>
                <div className="six-git-ref">
                  {branch(j)}
                  {sent && <small>{commits[j.id - 1]}</small>}
                </div>
                {gitState(p, j) === 4 ? (
                  <b>
                    <GitPullRequest size={14} />
                    {mr(j)} 待检视
                  </b>
                ) : sent ? (
                  <b>{receipt(p, j)}</b>
                ) : (
                  <span className="six-delta">
                    <i>+{d.plus}</i>
                    <i>−{d.minus}</i>
                    {d.files} 文件
                  </span>
                )}
                <ChevronRight size={14} />
              </button>
            </div>
          )
        })}
      </div>
      <footer>
        {published ? (
          <span>
            <CheckCircle2 size={15} />
            分支与原单一一可查，MR 尚未合并。
          </span>
        ) : (
          <>
            <span>
              已选 {picked.length} 条分支 · {totalFiles} 个文件
            </span>
            <select
              value={level}
              aria-label="交付方式"
              onChange={(e) => {
                setLevel(Number(e.target.value))
              }}
            >
              {[2, 3, 4].map((n) => (
                <option key={n} value={n} disabled={all.every((j) => gitState(p, j) >= n)}>
                  {verbs[n]}
                </option>
              ))}
            </select>
            <button className="six-primary" disabled={!picked.length} onClick={() => ask(true)}>
              {!picked.length || action.startsWith('提交')
                ? verbs[level]
                : action.replace('、', '并')}
            </button>
          </>
        )}
      </footer>
    </>
  )
}
