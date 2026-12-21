import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  ArrowUp,
  FolderOpen,
  ListPlus,
  MessageSquare,
  Monitor,
  Plug,
  ShieldCheck,
  Square,
  SquarePen,
  X,
  Zap,
} from 'lucide-react'
import { livePort, type LiveSession, type Intent } from '../client/live.js'
import { Titlebar, type Controls } from './Controls.js'
import { AgentIcon } from './Agent.js'
import { InstallationPanel, FeatureList } from './AgentCapabilities.js'
import { useInstallation } from '../client/capabilities.js'
import { Dialog } from './Controls.js'
import { enterToSend } from './enterToSend.js'
import './live.css'

const label: Record<string, string> = {
  connecting: '正在连接',
  offline: '本地历史',
  ready: '已连接',
  starting: '正在发送',
  running: '运行中',
  stopping: '正在停止',
  recorded: '已记录',
  sending: '发送中',
  accepted: '已受理',
  streaming: '正在回复',
  partial: '部分输出',
  unknown: '待核实',
  reviewed: '已人工核对',
  prepared: '待发送',
  unsent: '未发送',
  rejected: '未受理',
}
function busyItem(s?: LiveSession) {
  return !!s?.Messages?.some((m) => ['unknown', 'sending', 'accepted'].includes(m.State))
}
type Props = { controls: Controls; drafts: Map<string, string>; leave: () => void }
export function LiveWorkspace({ controls, drafts, leave }: Props) {
  const [data, update] = useState<Awaited<ReturnType<typeof livePort.snapshot>>>()
  const [id, select] = useState('')
  const [dir, change] = useState('')
  const [showCapabilities, show] = useState(false)
  const [busy, lock] = useState(false)
  const [error, report] = useState('')
  const [failure, fail] = useState(false)
  const [text, edit] = useState(drafts.get('') ?? '')
  const input = useRef<HTMLTextAreaElement>(null)
  const reader = useRef<HTMLDivElement>(null)
  const follow = useRef(true)
  const sending = useRef(false)
  useEffect(() => livePort.subscribe(update, () => fail(true)), [])
  const sessions = data?.Sessions ?? []
  const session = sessions.find((s) => s.ID === id)
  const offline = session?.State === 'offline'
  const probe = useInstallation('codex', session?.Program, !session || offline)
  const installation = session && !offline ? session.Installation : probe.info
  const program = session?.Program || installation?.Path || ''
  const features = installation?.Features
  const canResume = !!features?.Resume && !probe.loading && !!installation?.Version
  const unavailable =
    offline && !probe.loading && !canResume
      ? probe.error || installation?.Reason || '当前安装无法恢复原线程，本地历史仍可查看。'
      : ''
  const directory = session?.Directory || dir || data?.Directory || ''
  const state = session?.State ?? ''
  const queue = session?.Queue ?? []
  const active = state === 'running'
  const queueing = active || state === 'starting' || queue.length > 0
  const unconfirmed = busyItem(session)
  const ready = state === 'ready'
  const canSend =
    !busy &&
    !failure &&
    !!text.trim() &&
    (id
      ? !!session && (queueing || (ready && !unconfirmed))
      : !!program && !!directory && !probe.loading && !!features?.Text && !!features.ReadOnly)
  const canGuide = !!features?.Steer && !busy && active && !unconfirmed && !failure
  const messages = session?.Messages ?? []
  useLayoutEffect(() => {
    const node = reader.current
    if (node && follow.current) node.scrollTop = node.scrollHeight
  }, [data, id])
  useLayoutEffect(() => {
    const el = input.current
    if (el) {
      el.style.height = '38px'
      el.style.height = Math.min(105, Math.max(38, el.scrollHeight)) + 'px'
    }
  }, [text, id])
  function pick(key: string) {
    if (sending.current) return
    follow.current = true
    select(key)
    edit(drafts.get(key) ?? '')
    report('')
    requestAnimationFrame(() => input.current?.focus())
  }
  async function submit(action: Intent, target = '') {
    if (sending.current || failure) return
    const include = ['new', 'send', 'enqueue', 'steer'].includes(action)
    if (include && (!text.trim() || (action !== 'steer' && !canSend))) return
    sending.current = true
    lock(true)
    report('')
    try {
      const next = await livePort.dispatch({
        Action: action,
        Session: id,
        Text: include ? text : '',
        Target: target,
        Turn: session?.Turn ?? '',
        Program: program,
        Directory: directory,
      })
      if (include) {
        drafts.delete(id)
        edit('')
        follow.current = true
      }
      if (action === 'new') select(next)
    } catch (e) {
      report(e instanceof Error ? e.message : '操作未确认，请先核对会话状态')
    } finally {
      lock(false)
      sending.current = false
      requestAnimationFrame(() => input.current?.focus())
    }
  }
  const send = () => void submit(!id ? 'new' : queueing ? 'enqueue' : 'send')
  async function folder() {
    lock(true)
    try {
      const chosen = await livePort.choose()
      if (chosen) {
        change(chosen)
        report('')
      }
    } catch {
      report('未能打开目录，请重新选择本地可信项目')
    } finally {
      lock(false)
    }
  }
  return (
    <div className="window live" data-host="windows" aria-busy={busy}>
      <Titlebar
        minimize={false}
        reminder={false}
        setReminder={() => {}}
        controls={controls}
        collapsed={false}
        busy={busy}
        page=""
        toggle={() => {}}
        pick={() => {}}
        overview={() => {}}
        setup
        switchMode={leave}
        live
      />
      <div className="body">
        <aside>
          <nav>
            <button disabled={busy} onClick={() => pick('')} className={!id ? 'active' : ''}>
              <SquarePen size={17} />
              新建会话
            </button>
          </nav>
          <h3>
            Codex 会话 <span>{sessions.length}</span>
          </h3>
          <div className="live-history">
            {sessions.map((s) => (
              <button
                disabled={busy}
                className={s.ID === id ? 'active' : ''}
                key={s.ID}
                onClick={() => pick(s.ID)}
                title={s.Directory}
              >
                <MessageSquare size={15} />
                <span>
                  {s.Title}
                  <small>
                    {label[s.State]}
                    {s.Queue?.length ? ' · 排队 ' + s.Queue.length : ''}
                  </small>
                </span>
              </button>
            ))}
          </div>
          <div className="live-foot">
            <ShieldCheck size={16} />
            只读对话 · 本机存储
          </div>
        </aside>
        <main className="conversation">
          <div className="live-bar">
            <b>{session?.Title ?? '新建会话'}</b>
            <small title={directory}>{directory.split(/[\\/]/).pop()}</small>
            {session && <span>{label[state]}</span>}
            {offline && (
              <button
                className="live-recheck"
                disabled={probe.loading || busy}
                onClick={() => void probe.scan(true)}
              >
                {probe.loading ? '检测中…' : '重新检测'}
              </button>
            )}
            {(ready || (offline && canResume)) && (
              <button
                className="guide"
                disabled={busy || failure}
                onClick={() => submit(offline ? 'resume' : 'close')}
              >
                <Plug size={14} />
                {offline ? '恢复连接' : '断开连接'}
              </button>
            )}
          </div>
          <div
            className="live-reader"
            ref={reader}
            onScroll={(e) => {
              const el = e.currentTarget
              follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 70
            }}
          >
            {!id ? (
              <section className="live-intro">
                <AgentIcon id="codex" size={34} />
                <h1>开始 Codex 对话</h1>
                <p>
                  发送后使用本机 Codex 账号与默认模型，可能消耗额度。
                  <br />
                  仅使用可信安装和项目。只读对话禁用 MCP，不改本机配置。
                </p>
                <div className="live-config">
                  <InstallationPanel name="Codex" probe={probe} busy={busy} />
                  <div className="live-folder">
                    <span>只读目录</span>
                    <button className="guide" disabled={busy} onClick={folder}>
                      <FolderOpen size={15} />
                      选择目录
                    </button>
                  </div>
                  <code>{directory}</code>
                </div>
                <p className="agent-hint">
                  使用前请在本机终端执行 codex login。连接时会再次核对权限。
                </p>
              </section>
            ) : (
              <div className="live-stream">
                {messages.map((m) => (
                  <section key={m.ID} data-role={m.Role}>
                    <div>
                      {m.Role === 'assistant' ? (
                        <>
                          <AgentIcon id="codex" />
                          Codex
                        </>
                      ) : m.Role === 'tool' ? (
                        '工具活动'
                      ) : m.Role === 'guide' ? (
                        '你 · 引导'
                      ) : (
                        '你'
                      )}
                      <small>{label[m.State]}</small>
                    </div>
                    <p>{m.Text}</p>
                    {m.State === 'unknown' && ready && (
                      <button
                        className="guide"
                        disabled={busy}
                        onClick={() => submit('review', m.ID)}
                      >
                        已核对，不重发
                      </button>
                    )}
                  </section>
                ))}
              </div>
            )}
          </div>
          <div className="write-space">
            {(error || failure || session?.Notice || unavailable) && (
              <div role="status" className="live-alert">
                {failure
                  ? '无法读取真实会话，请重启 Argus。'
                  : error || unavailable || session?.Notice}
              </div>
            )}
            {queue.length > 0 && (
              <section className="queued">
                <header>
                  <ListPlus size={15} />
                  {session?.Paused ? '队列已暂停' : '已排队'} · {queue.length}
                  {ready && (
                    <button disabled={busy || unconfirmed} onClick={() => submit('continue')}>
                      继续队列
                    </button>
                  )}
                </header>
                <div>
                  {queue.map((q) => (
                    <div key={q.ID}>
                      <span>{q.Text}</span>
                      {active && features?.Steer && (
                        <button
                          disabled={!canGuide || q.State !== 'queued'}
                          onClick={() => submit('promote', q.ID)}
                        >
                          立即引导
                        </button>
                      )}
                      <button
                        aria-label="移除排队消息"
                        disabled={busy || q.State !== 'queued'}
                        onClick={() => submit('remove', q.ID)}
                      >
                        <X size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}
            <section className="composer">
              <textarea
                aria-label="Codex 消息"
                ref={input}
                readOnly={busy}
                value={text}
                placeholder={
                  offline
                    ? '可先写草稿，恢复连接后发送'
                    : active
                      ? '输入后续任务，或立即引导当前轮次…'
                      : '输入消息…'
                }
                onChange={(e) => {
                  edit(e.target.value)
                  drafts.set(id, e.target.value)
                }}
                onKeyDown={(e) => enterToSend(e, send)}
              />
              <div>
                <span className="fixed-agent">
                  <AgentIcon id="codex" />
                  Codex
                  <i />
                  {session?.Model || '本机默认模型'}
                </span>
                {queueing ? (
                  <>
                    <button disabled={!canSend} className="add-next" onClick={send}>
                      <ListPlus size={14} />
                      排队
                    </button>
                    {active && features?.Steer && (
                      <button
                        className="guide"
                        disabled={!canGuide || !text.trim()}
                        onClick={() => submit('steer')}
                      >
                        <Zap size={14} />
                        立即引导
                      </button>
                    )}
                  </>
                ) : (
                  <>
                    <small>Enter 发送 · Shift + Enter 换行</small>
                    <button aria-label="发送" className="send" disabled={!canSend} onClick={send}>
                      <ArrowUp size={18} />
                    </button>
                  </>
                )}
                {active && features?.Interrupt && (
                  <button
                    className="send stop"
                    disabled={busy}
                    aria-label="停止"
                    onClick={() => submit('stop')}
                  >
                    <Square size={12} fill="currentColor" />
                  </button>
                )}
              </div>
            </section>
            <footer>
              <Monitor size={14} />
              {installation?.Version ? (
                <button className="live-protocol" onClick={() => show(true)} title="查看当前能力">
                  Codex {installation.Version} · 查看能力
                </button>
              ) : (
                '本机环境'
              )}
              <ShieldCheck size={14} />
              只读
              <span title={program}>
                {session?.Provider || '独立进程'} · {id ? label[state] : '发送后连接'}
              </span>
            </footer>
          </div>
        </main>
      </div>
      {showCapabilities && installation && (
        <Dialog title="Codex 对话能力" close={() => show(false)}>
          <div className="agent-device">
            <b>
              {installation.Version} · {installation.Source} · {installation.Transport}
            </b>
            <code>{installation.Path}</code>
            <FeatureList info={installation} />
            <p className="agent-hint">
              {session && !offline
                ? '当前连接使用的能力。更换安装后，请断开并恢复连接。'
                : '当前检测到的协议能力。实际权限将在连接时核对。'}
            </p>
          </div>
        </Dialog>
      )}
    </div>
  )
}
