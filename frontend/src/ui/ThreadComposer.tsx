import { ModelControl } from './ModelControl.js'
import { QueueTray } from './QueueTray.js'
import { mockLevels } from './mockLevels.js'
import { Usage } from './ExecutionStrip.js'
import { ExecutionStrip } from './ExecutionStrip.js'
import { FocusSummary } from './Focus.js'
import { modelName } from '../client/pool.js'
import { agentName, isAutomatic } from '../client/agents.js'
import { useLayoutEffect, useRef } from 'react'
import { ArrowDown, ArrowUp, Monitor, ShieldCheck, Square } from 'lucide-react'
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
  const automatic = !!session.automatic || isAutomatic(session.modelId)
  const running = session.status === 'running'
  const preparing = session.phase === 'repair' || session.preparingReport
  const waiting = session.status === 'waiting'
  const input = useRef<HTMLTextAreaElement>(null)
  const queue = session.queue ?? []
  const canAdd =
    !preparing && !!text.trim() && !disabled && !blocked && session.phase === 'analysis'
  const submit = () => {
    if (running) {
      if (canAdd) submitAddition(session.steerOnEnter ? 'steer' : 'enqueue')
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
      <FocusSummary nav={nav} restore={() => input.current?.focus({ preventScroll: true })} />
      <QueueTray
        key={session.id}
        busy={disabled}
        paused={session.queuePaused}
        items={queue.map((q) => ({ ...q, canGuide: !blocked }))}
        resume={
          session.queuePaused && !waiting && !running && !blocked
            ? () => queueAction('resumeQueue')
            : undefined
        }
        promote={running && !preparing ? (id) => queueAction('steer', id) : undefined}
        remove={(id) => queueAction('removeQueued', id)}
        edit={(id, text) => nav.updateQueue(id, { type: 'editQueued', text })}
        move={(id, destination) => void nav.updateQueue(id, { type: 'moveQueued', destination })}
      />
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
                      ? session.steerOnEnter
                        ? '补充要求，按 Enter 立即引导当前任务…'
                        : '输入后续任务，按 Enter 排队…'
                      : '给 ' + agentName(session.agentId) + ' 发送消息…'
          }
          value={text}
          onChange={(e) => edit(e.target.value)}
          onKeyDown={(e) => enterToSend(e, submit)}
        />
        <div>
          <span className="mock-permission">
            <ShieldCheck size={15} />
            默认权限
          </span>
          <ModelControl
            label="当前模型"
            agent={session.agentId}
            model={session.modelId}
            models={[{ value: session.modelId, label: modelName(session.modelId) }]}
            automatic={automatic}
            levels={mockLevels(session.modelId)}
            busy={disabled}
            override={nav.effort}
            change={nav.setEffort}
            preference={nav.state.desktop?.composer?.[session.agentId]?.Efforts?.[session.modelId]}
          />
          {running ? (
            <button
              disabled={disabled}
              className="send stop"
              aria-label={stopping ? '停止中' : '停止'}
              title="停止当前轮次"
              onClick={stop}
            >
              <Square fill="currentColor" size={13} />
            </button>
          ) : (
            <button className="send" aria-label="发送" disabled={!canSend} onClick={submit}>
              <ArrowUp size={18} />
            </button>
          )}
        </div>
      </section>
      <footer>
        <Monitor size={15} />
        本地环境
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
