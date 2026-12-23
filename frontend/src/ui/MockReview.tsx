import { MockBot } from './MockBot.js'
import { useRef, useState, useLayoutEffect } from 'react'
import { Archive, ArrowUp, Bot, Inbox, MessageSquare, Settings, RotateCcw } from 'lucide-react'
import type { Preferences } from '../contracts/local.js'
import type { LiveDecision } from '../client/live.js'
import { DesktopFrame, Dialog, type Controls } from './Controls.js'
import { ProjectIcon } from './Workspace.js'
import { AgentIcon } from './Agent.js'
import { Dropdown } from './Dropdown.js'
import { LiveDecisionCard, DecisionInbox, type Choice } from './LiveDecision.js'
import { enterToSend } from './enterToSend.js'
import { TaskSample } from './TaskSample.js'
import './mock-review.css'

const title = '解决重复登录问题'
const question: LiveDecision = {
  ID: 'sample-login',
  SessionID: 'example',
  ExecutionID: 'analysis',
  Turn: '1',
  Revision: 1,
  Kind: 'question',
  State: 'pending',
  Scope: 'example',
  Blocking: true,
  Answers: null,
  Questions: [
    {
      ID: 'login',
      Header: '同邮箱账号',
      Question: '同一邮箱已有账号时，怎么处理？',
      IsOther: true,
      Options: [
        { Label: '验证邮箱后关联已有账号（推荐）', Description: '保留原账号的历史与设置。' },
        { Label: '提示使用原方式登录', Description: '不自动合并账号。' },
      ],
    },
  ],
}
const findings = [
  ['复现路径', '先用邮箱登录，退出后再通过第三方账号登录。两次返回相同的邮箱，却出现了两个用户。'],
  ['登录回调', '回调只按外部身份查询，尚未检查已有邮箱账号。'],
  ['账号关联', '邮箱一致可以作为提示，需要先确认用户确实拥有该邮箱。'],
  ['已有数据', '关联已有账号可以保留项目、会话和个人设置。'],
  ['登录状态', '关联完成后沿用原账号，刷新当前会话，避免再次创建用户。'],
  ['待确认', '需要你决定同邮箱的处理方式。其他会话可以继续执行。'],
]
type Props = {
  controls: Controls
  theme: Preferences['theme']
  setTheme: (t: Preferences['theme']) => void
  exit: () => void
}
export function MockReview({ controls, theme, setTheme, exit }: Props) {
  const [page, go] = useState<'chat' | 'archive' | 'tasks' | 'v5'>('chat')
  const [dialog, open] = useState<'settings' | 'inbox' | ''>('')
  const [collapsed, collapse] = useState(false)
  const [archived, archive] = useState(false)
  const [choice, select] = useState<Choice>({})
  const [answers, answer] = useState<string[]>([])
  const [pending, ask] = useState(true)
  const [draft, edit] = useState('')
  const [sent, send] = useState<string[]>([])
  const [round, advance] = useState(1)
  const [taskPending, setTaskPending] = useState(0)
  const [inboxVisit, visit] = useState(0)
  const input = useRef<HTMLTextAreaElement>(null)
  const reader = useRef<HTMLDivElement>(null)
  const restore = useRef<{ top: number; start: number; end: number } | undefined>(undefined)
  const request = { ...question, ID: question.ID + round }
  function remember() {
    const el = input.current
    restore.current = {
      top: reader.current?.scrollTop ?? 0,
      start: el?.selectionStart ?? 0,
      end: el?.selectionEnd ?? 0,
    }
  }
  useLayoutEffect(() => {
    const r = restore.current
    if (!dialog && page === 'chat' && r && input.current) {
      restore.current = undefined
      input.current.focus({ preventScroll: true })
      input.current.setSelectionRange(r.start, r.end)
      if (reader.current) reader.current.scrollTop = r.top
    }
  }, [dialog, pending, page])
  function card(later?: () => void) {
    return (
      <LiveDecisionCard
        key={request.ID}
        d={request}
        value={{ login: choice }}
        edit={(_, c) => select(c)}
        busy={false}
        later={later}
        submit={(_, a) => {
          if (!restore.current) remember()
          answer([...answers, a.login!.replace('（推荐）', '')])
          ask(false)
          open('')
          go('chat')
        }}
      />
    )
  }
  function post() {
    if (!draft.trim() || pending) return
    send([...sent, draft])
    edit('')
    requestAnimationFrame(() => reader.current?.scrollTo({ top: reader.current.scrollHeight }))
  }
  function inbox() {
    if (taskPending && (page === 'tasks' || !pending)) {
      go('tasks')
      visit((n) => n + 1)
      return
    }
    if (page === 'chat') remember()
    open('inbox')
  }
  return (
    <DesktopFrame
      controls={controls}
      page={
        page === 'v5'
          ? '我的 Bot'
          : page === 'tasks'
            ? '我的 Bot · 小汐'
            : page === 'archive'
              ? '已归档'
              : title
      }
      project="Orbit Web"
      pick={() => go(archived ? 'archive' : 'chat')}
      overview={() => go(archived ? 'archive' : 'chat')}
      collapsed={collapsed}
      toggle={() => collapse(!collapsed)}
      setup={false}
      busy={false}
      minimize={false}
      reminder={false}
      setReminder={() => {}}
      rehearsal={exit}
      rehearsing
    >
      <div className="body rehearsal">
        {!collapsed && (
          <aside>
            <nav>
              <button onClick={inbox}>
                <Inbox size={17} />
                待处理{(pending || taskPending > 0) && <b>{Number(pending) + taskPending}</b>}
              </button>
              <button className={page === 'v5' ? 'active' : ''} onClick={() => go('v5')}>
                <Bot size={17} />
                我的 Bot
              </button>
            </nav>
            <div className="sample-project">
              <small>项目</small>
              <div>
                <ProjectIcon id="orbit" />
                Orbit Web
              </div>
              {!archived && (
                <button className={page === 'chat' ? 'active' : ''} onClick={() => go('chat')}>
                  <AgentIcon id="codex" size={15} />
                  {title}
                  {pending && <i />}
                </button>
              )}
              <button onClick={() => go('tasks')}>
                <MessageSquare size={15} />
                六张问题单
              </button>
            </div>
            <nav className="review-nav">
              <button className={page === 'archive' ? 'active' : ''} onClick={() => go('archive')}>
                <Archive size={16} />
                已归档<b>{archived ? 1 : 0}</b>
              </button>
              <button onClick={() => open('settings')}>
                <Settings size={16} />
                设置
              </button>
            </nav>
          </aside>
        )}
        <main className="review-main live" hidden={page === 'tasks' || page === 'v5'}>
          <div className="review-bar">
            <AgentIcon id="codex" />
            <b>{page === 'archive' ? '已归档' : title}</b>
            {page === 'chat' && (
              <button
                disabled={pending}
                title={pending ? '回答问题后可归档' : '仅归档体验会话'}
                onClick={() => {
                  archive(true)
                  go('archive')
                }}
              >
                <Archive size={15} />
                归档会话
              </button>
            )}
          </div>
          {page === 'archive' && (
            <div className="sample-center">
              <h2>Orbit Web</h2>
              {archived ? (
                <div className="review-card">
                  <div className="review-row">
                    <b>{title}</b>
                    <button
                      onClick={() => {
                        archive(false)
                        go('chat')
                      }}
                    >
                      <RotateCcw size={15} />
                      恢复会话
                    </button>
                  </div>
                  <p>{question.Questions[0]?.Question}</p>
                  <p>{answers.at(-1)}</p>
                </div>
              ) : (
                <p>暂无已归档会话</p>
              )}
              <button className="primary" onClick={() => go('tasks')}>
                体验六单拆解
              </button>
            </div>
          )}
          <div className="sample-reader" ref={reader} hidden={page !== 'chat'}>
            <div className="sample-center">
              <div className="sample-user">帮我检查一下，为什么用不同方式登录会重复创建账号？</div>
              <h3>
                <AgentIcon id="codex" />
                Codex
              </h3>
              {findings.map(([label, text]) => (
                <div className="sample-note" key={label}>
                  <b>{label}</b>
                  <p>{text}</p>
                </div>
              ))}
              {answers.map((a, i) => (
                <div key={i} className="review-row review-card">
                  <b>{a}</b>
                  <small>已确认</small>
                  {i === answers.length - 1 && !pending && (
                    <button
                      onClick={() => {
                        advance(round + 1)
                        ask(true)
                      }}
                    >
                      重新选择
                    </button>
                  )}
                </div>
              ))}
              {sent.map((text, i) => (
                <div key={i}>
                  <p className="sample-user">{text}</p>
                  <p>已记入示例。当前方案为{answers.at(-1)}。</p>
                </div>
              ))}
            </div>
          </div>
          {page === 'chat' && (
            <div className="sample-compose">
              {pending ? (
                card()
              ) : (
                <div className="review-row">
                  <small>已确认 · {answers.at(-1)}</small>
                  <button
                    onClick={() => reader.current?.scrollTo({ top: reader.current.scrollHeight })}
                  >
                    查看答复
                  </button>
                </div>
              )}
              <div className="review-input">
                <textarea
                  ref={input}
                  rows={2}
                  placeholder="输入任务，Enter 发送，Shift + Enter 换行…"
                  aria-label="会话草稿"
                  value={draft}
                  onChange={(e) => edit(e.target.value)}
                  onKeyDown={(e) => enterToSend(e, post)}
                />
                <div className="review-row">
                  <AgentIcon id="codex" size={15} />
                  Codex <small>{pending ? '等待答复 · 可先写草稿' : '模拟会话'}</small>
                  <button
                    className="primary"
                    aria-label="发送"
                    disabled={!draft.trim() || pending}
                    onClick={post}
                  >
                    <ArrowUp size={17} />
                  </button>
                </div>
              </div>
            </div>
          )}
        </main>
        {page === 'v5' && <MockBot />}
        <main className="review-main" hidden={page !== 'tasks'}>
          <TaskSample inboxVisit={inboxVisit} notify={setTaskPending} />
        </main>
        {dialog === 'settings' && (
          <Dialog title="设置" close={() => open('')}>
            <div className="review-settings">
              <h3>外观</h3>
              <div className="review-row">
                颜色模式
                <Dropdown
                  label="颜色模式"
                  heading="外观"
                  value={theme}
                  busy={false}
                  options={[
                    { label: '跟随系统', value: 'system' },
                    { label: '浅色', value: 'light' },
                    { label: '深色', value: 'dark' },
                  ]}
                  select={(t) => setTheme(t as Preferences['theme'])}
                />
              </div>
              <p>本次体验使用模拟数据。退出体验会恢复原外观和工作区。</p>
              <p>Agent　Codex · 模拟连接</p>
              <p>项目　Orbit Web</p>
            </div>
          </Dialog>
        )}
        {dialog === 'inbox' && (
          <div className="live">
            <DecisionInbox
              list={pending ? [{ Title: title, Directory: 'Orbit Web', Decisions: [request] }] : []}
              render={(_, later) => card(later)}
              close={() => open('')}
              error=""
              busy={false}
            />
          </div>
        )}
      </div>
    </DesktopFrame>
  )
}
