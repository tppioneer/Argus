import { EffortPicker } from './EffortPicker.js'
import { Usage } from './ExecutionStrip.js'
import { ExecutionStrip } from './ExecutionStrip.js'
import { FocusSummary } from './Focus.js'
import { AgentIcon } from './Agent.js'
import { modelName } from '../client/pool.js'
import { agentName } from '../client/agents.js'
import { useLayoutEffect, useRef } from 'react'
import {
  ArrowDown,
  ArrowUp,
  CornerDownLeft,
  ListPlus,
  Monitor,
  ShieldCheck,
  Square,
  X,
  Zap,
} from 'lucide-react'
import type { Session } from '../contracts/argus.js'
import type { Navigation } from './useNavigation.js'

import { enterToSend } from './enterToSend.js'

export function ThreadComposer({
  session,
  nav,
  below,
  jump,
}: {
  session: Session
  nav: Navigation
  below: boolean
  jump: () => void
}) {
  const {
    text,
    edit,
    disabled,
    send,
    canSend,
    blocked,
    stop,
    stopping,
    queueAction,
    submitAddition,
  } = nav
  const running = session.status === 'running'
  const preparing = session.phase === 'repair' || session.preparingReport
  const waiting = session.status === 'waiting'
  const input = useRef<HTMLTextAreaElement>(null)
  const queue = session.queue ?? []
  const canAdd =
    !preparing && !!text.trim() && !disabled && !blocked && session.phase === 'analysis'
  const submit = () => {
    if (running) {
      if (canAdd) submitAddition('enqueue')
    } else if (canSend) send()
  }
  useLayoutEffect(() => {
    const el = input.current!
    el.style.height = '31px'
    el.style.height = Math.min(110, Math.max(31, el.scrollHeight)) + 'px'
  }, [text])
  const { selections } = nav
  useLayoutEffect(() => {
    const el = input.current!
    const saved = selections.get(session.id)
    if (saved && el.value) {
      el.setSelectionRange(saved.start, saved.end, saved.direction)
      el.scrollTop = saved.scrollTop
    }
    selections.delete(session.id)
    return () => {
      if (!el.value) return
      selections.set(session.id, {
        start: el.selectionStart,
        end: el.selectionEnd,
        direction: el.selectionDirection,
        scrollTop: el.scrollTop,
      })
    }
  }, [selections, session.id])
  return (
    <div className="write-space">
      {below && (
        <button className="to-latest" onClick={jump}>
          <ArrowDown size={14} />
          {waiting ? '查看问题' : '回到底部'}
        </button>
      )}
      {running && <ExecutionStrip />}
      {!!queue.length && (
        <section className="queued" aria-label="排队消息">
          <header>
            <ListPlus size={15} />
            {session.queuePaused ? '队列已暂停' : '已排队'} · {queue.length}
            {session.queuePaused && !waiting && !running && (
              <button onClick={() => queueAction('resumeQueue')} disabled={disabled || !!blocked}>
                继续队列
              </button>
            )}
          </header>
          <div>
            {queue.map((item, i) => (
              <div key={item.id}>
                <span title={item.text}>
                  {i + 1}. {item.text}
                </span>
                {running && (
                  <button
                    disabled={disabled || !!blocked}
                    onClick={() => queueAction('steer', item.id)}
                  >
                    <Zap size={13} />
                    立即引导
                  </button>
                )}
                <button
                  disabled={disabled}
                  aria-label={'移除第' + (i + 1) + '条'}
                  onClick={() => queueAction('removeQueued', item.id)}
                >
                  <X size={15} />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
      <FocusSummary nav={nav} restore={() => input.current?.focus({ preventScroll: true })} />
      <section className="composer">
        <textarea
          ref={input}
          aria-label="消息草稿"
          placeholder={
            session.planPausedUntil
              ? '会话已暂停，可先写下草稿…'
              : running && session.phase === 'repair'
                ? '正在模拟修复，可先保留草稿…'
                : session.preparingReport
                  ? '正在生成报告，可先保留草稿…'
                  : waiting
                    ? '可先写下想法，处理上方请求后再发送…'
                    : running
                      ? '补充要求，按 Enter 排队或立即引导当前任务…'
                      : '给 ' + agentName(session.agentId) + ' 发送消息…'
          }
          value={text}
          onChange={(e) => edit(e.target.value)}
          onKeyDown={(e) => enterToSend(e, submit)}
        />
        <div>
          <span className="fixed-agent">
            <AgentIcon id={session.agentId} size={18} />
            {agentName(session.agentId)} <i />
            {modelName(session.modelId)}
          </span>
          <EffortPicker />
          {running ? (
            <>
              {!preparing && (
                <>
                  <button
                    className="add-next"
                    disabled={!canAdd}
                    title="本轮结束后按顺序执行"
                    onClick={submit}
                  >
                    <ListPlus size={15} />
                    排队
                    <CornerDownLeft size={12} />
                  </button>
                  <button
                    className="guide"
                    disabled={!canAdd}
                    title="把补充要求交给当前轮次"
                    onClick={() => submitAddition('steer')}
                  >
                    <Zap size={14} />
                    立即引导
                  </button>
                </>
              )}
              <button
                disabled={disabled}
                className="send stop"
                aria-label={stopping ? '停止中' : '停止'}
                title="停止当前轮次"
                onClick={stop}
              >
                <Square fill="currentColor" size={13} />
              </button>
            </>
          ) : (
            <>
              <small>
                {session.planPausedUntil
                  ? '草稿保留在当前窗口'
                  : waiting
                    ? '等待处理'
                    : 'Enter 发送 · Shift + Enter 换行'}
              </small>
              <button className="send" aria-label="发送" disabled={!canSend} onClick={submit}>
                <ArrowUp size={18} />
              </button>
            </>
          )}
        </div>
      </section>
      <footer>
        <Monitor size={15} />
        本地环境
        <ShieldCheck size={15} />
        默认权限
        <span>
          {blocked || (
            <>
              <i />
              本地演示
            </>
          )}
        </span>
        <Usage />
      </footer>
    </div>
  )
}
