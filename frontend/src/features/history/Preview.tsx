import { Fragment, useEffect, useRef, useState } from 'react'
import { ArrowUp, GitBranch, History, MessagesSquare, X } from 'lucide-react'
import { initial, agents, projects, replies } from './model'
import { Logo, MoveLabel } from './ThreadActions'
import type { HistoryController } from './useHistory'

export function Preview({ controller: c }: { controller: HistoryController }) {
  const {
    active,
    detail,
    view: { project },
  } = c
  const original = initial.find((t) => t.id === detail)
  const [draft, edit] = useState('')
  const [agent, choose] = useState(0)
  const blocked = !c.canSend(agent)
  const compose = useRef<HTMLTextAreaElement>(null)
  const conversation = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const feed = conversation.current
    if (feed && active?.msg) feed.scrollTop = feed.scrollHeight
  }, [active?.rank, active?.msg])
  useEffect(() => {
    if (detail === -2) compose.current?.focus()
  }, [detail])
  function send() {
    if (blocked || !draft.trim()) return
    c.send(draft, agent)
    edit('')
  }
  return (
    <div className="veil" onClick={c.closePreview}>
      <div
        className="drawer"
        role="dialog"
        aria-label="会话预览"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="drawerTitle">
          {active?.hist ? <History /> : <MessagesSquare />}
          {active?.hist ? '历史会话预览' : active ? '项目会话' : '新建会话'}
          <button title="关闭" onClick={c.closePreview}>
            <X />
          </button>
        </div>
        <h2>{active?.title || '在 ' + projects[project] + ' 开始对话'}</h2>
        {active ? (
          <>
            <div className="metadata">
              <Logo a={active.a} />
              {agents[active.a]}
              <i />
              <GitBranch />
              {active.branch}
              <time>{active.date}</time>
            </div>
            <div className="conversation" ref={conversation}>
              {original && (
                <>
                  <div className="user">
                    {'请帮我处理「' + active.title + '」，先给出分析结果。'}
                  </div>
                  <strong>
                    <Logo a={active.a} />
                    {agents[active.a]}
                  </strong>
                  <p>{original.line}</p>
                  {active.id === 3 && (
                    <p>
                      多个请求同时返回 401
                      时，每个请求都会触发一次刷新。建议复用进行中的刷新请求，成功后再重试原请求。
                    </p>
                  )}
                  {active.id === 4 && (
                    <p>
                      可以在服务器返回 401
                      后统一刷新，也可以在令牌到期前提前续期。建议先验证多标签页下的行为。
                    </p>
                  )}
                </>
              )}
              {replies(active).map((msg, k) => (
                <Fragment key={k}>
                  <div className="user">{msg}</div>
                  <strong>
                    <Logo a={active.a} />
                    {agents[active.a]}
                  </strong>
                  <p>{active.line}</p>
                </Fragment>
              ))}
            </div>
            <button className="drawerMove" onClick={() => c.move([active.id], !active.hist)}>
              <MoveLabel toHistory={!active.hist} />
            </button>
          </>
        ) : (
          <div className="newOpts">
            {agents.map((a, k) => (
              <button key={k} onClick={() => choose(k)} className={k === agent ? 'chosen' : ''}>
                <Logo a={k} />
                {a}
              </button>
            ))}
          </div>
        )}
        {blocked && (
          <div className="history-guard" role="status">
            该项目仅允许内部模型，原会话可以继续查看。
            <button onClick={() => c.newSession(active?.p ?? project)}>新建内部模型会话</button>
          </div>
        )}
        <div className="composer">
          <textarea
            ref={compose}
            aria-label="输入消息"
            readOnly={blocked}
            placeholder={
              blocked ? '原会话的外部模型已被限制' : active ? '继续这条会话…' : '输入消息…'
            }
            value={draft}
            onChange={(e) => edit(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault()
                send()
              }
            }}
          />
          <div>
            <Logo a={active?.a ?? agent} />
            {agents[active?.a ?? agent]}
            <button disabled={blocked || !draft.trim()} aria-label="发送" onClick={send}>
              <ArrowUp />
            </button>
          </div>
        </div>
        <div className="hint">
          {active?.hist && !blocked ? '发送成功后自动移到项目列表。' : ''} 本地演示
        </div>
      </div>
    </div>
  )
}
