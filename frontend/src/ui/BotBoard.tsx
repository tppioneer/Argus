import {
  ArrowUpRight,
  Bot,
  Clock3,
  MessagesSquare,
  MessageCircleMore,
  CircleCheck,
  LoaderCircle,
  ChevronRight,
} from 'lucide-react'
import { useState, useRef, useEffect } from 'react'
import { Dropdown, type Option } from './Dropdown.js'
import type { BotBoardData, BoardTopic } from '../client/boards.js'
import { relative } from '../client/subscriptions.js'
import './bot-board.css'

export type BotNavigation = { bot: string; topic: string; batch?:string; task?:string; history?: boolean }
export type BotControls = {
  data: BotBoardData
  select: (topic: string) => void
  visit: (history?: boolean) => void
  inbox: (request?: string) => void
}
function topicOption(t: BoardTopic): Option {
  const [icon, text, tone] = t.Waiting
    ? ([MessageCircleMore, t.Waiting + ' 项待回复', 'warning'] as const)
    : t.Running
      ? ([LoaderCircle, '进行中', 'accent'] as const)
      : t.Total && t.Done === t.Total
        ? ([CircleCheck, '已完成', 'success'] as const)
        : ([Clock3, t.Total ? '其他' : '未派发', 'muted'] as const)
  const Icon = icon
  return {
    value: t.ID,
    label: t.Title,
    content: (
      <>
        <span className="bb-line">
          <b>{t.Title}</b>
          <span className={'bb-' + tone}>
            <Icon size={14} />
            {text}
          </span>
        </span>
        <span className="bb-line bb-sub">
          <span>{t.Total ? t.Done + ' / ' + t.Total + ' 已完成' : '暂无子会话'}</span>
          {t.Activity ? relative(t.Activity) : ''}
        </span>
      </>
    ),
  }
}
export function TopicSwitch({ control, busy }: { control: BotControls; busy: boolean }) {
  const { data, visit, select, inbox } = control
  const { Recent, Current, Waiting } = data
  const [notice, tell] = useState('')
  const prior = useRef(Recent)
  useEffect(() => {
    const previous = prior.current
    prior.current = Recent
    const incoming = Recent.find((t) => !previous.some((row) => row.ID === t.ID))
    if (incoming && previous.length === 5)
      tell('「' + incoming.Title + '」有新进展，已进入最近 5 段')
  }, [Recent])
  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => tell(''), 4000)
    return () => window.clearTimeout(timer)
  }, [notice])
  const externalOnly = Waiting.some((w) => w.Decision)
  const recent = (id: string) => Recent.some((t) => t.ID === id)
  return (
    <>
      {notice && (
        <div role="status" className="bb-notice">
          <CircleCheck size={16} />
          {notice}
        </div>
      )}
      <div className="wb-switch bb-switch">
        <Dropdown
          busy={busy}
          label="切换主对话"
          heading={'切换主对话 · 最近活跃的 ' + Recent.length + ' 段'}
          prefix={
            <>
              <MessagesSquare size={16} />
              主对话
            </>
          }
          placement="below"
          triggerLabel={Current?.Title || '暂无主对话'}
          value={Current?.ID || ''}
          options={[
            ...Recent.map(topicOption),
            {
              value: '@history',
              label: '查看全部对话',
              content: (
                <span className="bb-foot">
                  <Clock3 size={16} />
                  查看全部对话
                  <ArrowUpRight size={15} />
                </span>
              ),
            },
          ]}
          select={(id) => (id === '@history' ? visit(true) : select(id))}
        />
        {Current && !recent(Current.ID) && (
          <span className="bb-out">
            <Clock3 size={14} />
            最近 5 段之外
          </span>
        )}
        {!!Waiting.length && (
          <div className="bb-alert">
            <Dropdown
              busy={busy}
              label="其他主对话的待回复事项"
              heading={'主对话待回复事项 · ' + Waiting.length + ' 项'}
              value=""
              placement="below"
              triggerLabel={
                <>
                  <MessageCircleMore size={15} />
                  {externalOnly ? '本 Bot' : '其他对话'}有 {Waiting.length} 项待回复
                </>
              }
              options={[
                ...Waiting.map((w) => ({
                  value: w.Key,
                  label: w.Title,
                  content: (
                    <span className="bb-question">
                      <MessageCircleMore size={15} />
                      <span>
                        <b>{w.Title}</b>
                        {!recent(w.Topic) && <em>最近 5 段之外</em>}
                        <small>{w.Summary || '等待确认'}</small>
                      </span>
                      <ChevronRight size={16} />
                    </span>
                  ),
                })),
                {
                  value: '@inbox',
                  label: '前往待处理中心',
                  content: (
                    <span className="bb-foot">
                      前往待处理中心
                      <ArrowUpRight size={15} />
                    </span>
                  ),
                },
              ]}
              select={(id) => {
                if (id === '@inbox') return inbox()
                const w = Waiting.find((item) => item.Key === id)
                if (w?.Decision) return inbox(w.Decision)
                if (w) select(w.Topic)
              }}
            />
          </div>
        )}
      </div>
    </>
  )
}
export function BotBoardLink({ control, busy }: { control: BotControls; busy: boolean }) {
  return (
    <button className="wb-btn" disabled={busy} onClick={() => control.visit()}>
      <Bot size={16} />
      查看 Bot
    </button>
  )
}
