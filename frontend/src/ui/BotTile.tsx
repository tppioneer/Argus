import { useEffect, useRef, useState } from 'react'
import { LayoutDashboard, Bot, Ellipsis, Folder, Gauge, Trash2 } from 'lucide-react'
import type { ProjectBot } from '../client/projectBots.js'
import { Dropdown } from './Dropdown.js'
import { useMenuPosition } from './useMenuPosition.js'

export type Counts = {
  Work?: string
  Conversations: number
  Used: number
  Active: boolean
  Done: number
  Running: number
  Pending: number
  Queued: number
  Failed: number
}
const states = [
  ['Done', 'done', '已完成'],
  ['Running', 'run', '执行中'],
  ['Pending', 'wait', '待处理'],
  ['Queued', 'other', '排队中'],
  ['Failed', 'failed', '异常'],
] as const
export const limits = Array.from({ length: 8 }, (_, i) => ({
  label: String(i + 1),
  value: String(i + 1),
}))

export function BotTile({
  bot,
  board,
  project,
  stats,
  busy,
  restore,
  enter,
  change,
  remove,
}: {
  board?: () => void
  bot: ProjectBot
  project: string
  stats?: Counts
  busy: boolean
  restore: (node: HTMLButtonElement | null) => void
  enter: () => void
  change: (limit: number) => void
  remove: () => void
}) {
  const [open, toggle] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  useMenuPosition(open, trigger, panel)
  useEffect(() => {
    if (!open) return
    function outside(e: Event) {
      if (
        e.target instanceof Node &&
        !panel.current?.contains(e.target) &&
        !trigger.current?.contains(e.target)
      )
        toggle(false)
    }
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        toggle(false)
        trigger.current?.focus()
      }
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])
  const total = stats && states.reduce((n, [k]) => n + stats[k], 0)
  return (
    <div className="bot-tile">
      <button
        className="wb-tile"
        disabled={busy}
        aria-label={'打开 ' + bot.Name}
        ref={restore}
        onClick={enter}
      >
        <span className="wb-tile-heading">
          <i>
            <Bot size={19} />
          </i>
          <strong>{bot.Name}</strong>
        </span>
        <span className="wb-tile-body">
          <span className="bot-owner">
            <Folder size={15} />
            <span>{project}</span>并发 {stats?.Used ?? '…'}/{bot.Limit || 3}
          </span>
          {stats ? (
            <>
              <span>
                <small className="work-badge" data-active={stats.Work === 'active'}>
                  {stats.Work === 'active'
                    ? '主动工作中'
                    : stats.Work === 'paused'
                      ? '已暂停'
                      : stats.Work === 'review'
                        ? '待核对'
                        : '按需响应'}
                </small>
                　{stats.Conversations} 段对话 · {total} 个任务
              </span>
              <span className="wb-track" aria-hidden>
                {states.map(
                  ([k, color]) =>
                    stats[k] > 0 && (
                      <i key={k} className={'wb-' + color} style={{ flex: stats[k] }} />
                    ),
                )}
              </span>
              <span className="wb-stats">
                {states.map(
                  ([k, color, label]) =>
                    (k !== 'Failed' || stats[k] > 0) && (
                      <span
                        key={k}
                        className={'wb-' + color}
                        data-attention={stats[k] > 0 && (k === 'Pending' || k === 'Failed')}
                      >
                        <i />
                        {label}
                        <b>{stats[k]}</b>
                      </span>
                    ),
                )}
              </span>
            </>
          ) : (
            '正在读取任务状态…'
          )}
        </span>
      </button>
      <button
        ref={trigger}
        className="bot-more"
        aria-label={bot.Name + ' 更多'}
        aria-expanded={open}
        disabled={busy}
        onClick={() => toggle(!open)}
      >
        <Ellipsis size={18} />
      </button>
      {open && (
        <div className="bot-options" ref={panel} popover="manual">
          <Dropdown
            label="任务并发数"
            heading=""
            placement="floating"
            prefix={<Gauge size={16} />}
            triggerLabel={'任务并发数 ' + bot.Limit}
            value={String(bot.Limit || 3)}
            options={limits}
            busy={!stats || stats.Active || busy}
            select={(v) => change(Number(v))}
          />
          {stats?.Active && <small>当前有活动批次，结束后可调整并发数</small>}
          {board && (
            <button
              disabled={busy}
              onClick={() => {
                toggle(false)
                board()
              }}
            >
              <LayoutDashboard size={15} />
              {bot.BoardID ? '查看台面' : '创建台面'}
            </button>
          )}
          <hr />
          <button
            className="delete-tile"
            disabled={busy}
            onClick={() => {
              toggle(false)
              remove()
            }}
          >
            <Trash2 size={16} /> 删除 Bot
          </button>
        </div>
      )}
    </div>
  )
}
