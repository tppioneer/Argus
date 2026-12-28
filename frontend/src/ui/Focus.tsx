import { useMemo, useState } from 'react'
import { Bell, Check, Moon, PauseCircle } from 'lucide-react'
import type { Snapshot } from '../contracts/argus.js'
import { backgroundDecisions, blockedDecisions, requestKey } from '../client/attention.js'
import { Dropdown } from './Dropdown.js'
import type { Navigation } from './useNavigation.js'
import './focus.css'

export function useAttention(state: Snapshot, current: string | undefined, continuous: boolean) {
  const [later, snooze] = useState(new Set<string>())
  const [breakKeys, setBreakKeys] = useState(new Set<string>())
  const [reviewed, setReviewed] = useState(new Set<string>())
  const pending = useMemo(() => backgroundDecisions(state, current), [state, current])
  const blocked = useMemo(() => blockedDecisions(state, current), [state, current])
  const candidates = pending.filter((p) => {
    const id = requestKey(p)
    return !later.has(id) && (continuous || breakKeys.has(id) || blocked.has(id))
  })
  const visible = state.desktop?.merge === false ? candidates.slice(0, 1) : candidates
  const completed = state.desktop?.completed
    ? state.sessions.filter(
        (s) => s.id !== current && !s.history && !s.archived && s.status === 'completed',
      ).length
    : 0
  function review(key: string) {
    const next = new Set(reviewed)
    if (next.has(key)) next.delete(key)
    else {
      next.add(key)
      setBreakKeys(new Set(pending.map(requestKey)))
      snooze(new Set())
    }
    setReviewed(next)
  }
  function defer() {
    snooze(new Set([...later, ...visible.map(requestKey)]))
    if (state.desktop?.merge !== false) setBreakKeys(new Set())
  }
  return { completed, visible, reviewed, review, defer, blocked }
}

export function FocusPolicy({
  continuous,
  change,
  busy,
  compact = false,
}: {
  continuous: boolean
  change: (value: boolean) => void
  busy: boolean
  compact?: boolean
}) {
  return (
    <div
      className={compact ? 'focus-policy compact' : 'focus-policy'}
      data-continuous={continuous || undefined}
    >
      <Dropdown
        triggerLabel={compact ? (continuous ? '持续摘要' : '专注中') : undefined}
        label={compact ? '专注提醒' : '摘要提醒时机'}
        heading="通知与专注"
        value={continuous ? 'always' : 'breaks'}
        busy={busy}
        prefix={continuous ? <Bell size={14} /> : <Moon size={14} />}
        options={[
          { value: 'breaks', label: '在工作间隙提示', description: '标记文件已查看时汇总待处理' },
          { value: 'always', label: '持续显示摘要', description: '输入框上方保留待处理摘要' },
        ]}
        select={(v) => change(v === 'always')}
      />
    </div>
  )
}

export function FocusSummary({ nav, restore }: { nav: Navigation; restore: () => void }) {
  const { completed, visible, blocked, defer } = nav.attention
  if (!visible.length) return null
  const early = visible.some((p) => blocked.has(requestKey(p)))
  const counts = { question: 0, proposal: 0, command: 0 }
  for (const p of visible) counts[p.kind]++
  const detail = [
    counts.question && counts.question + ' 个问题',
    counts.proposal && counts.proposal + ' 份方案',
    counts.command && counts.command + ' 项命令许可',
    completed && completed + ' 个会话已完成',
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <section className={'focus-summary' + (early ? ' stalled' : '')} aria-label="后台待处理摘要">
      <div>
        {early ? <PauseCircle size={16} /> : <Bell size={15} />}
        <b>{early ? '有一批任务正在等你' : visible.length + ' 个决定待处理'}</b>
        <span>{detail}</span>
      </div>
      <button
        onClick={() => {
          defer()
          restore()
        }}
      >
        稍后再看
      </button>
      <button
        onClick={() => {
          restore()
          nav.reviewInbox(requestKey(visible[0]!))
        }}
      >
        现在处理
      </button>
    </section>
  )
}

export type FileReview = { key: string; attention: ReturnType<typeof useAttention> }
export function ReviewButton({ file }: { file: FileReview }) {
  const checked = file.attention.reviewed.has(file.key)
  return (
    <div className="file-review">
      <small>仅记录当前窗口的阅读进度</small>
      <button aria-pressed={checked} onClick={() => file.attention.review(file.key)}>
        <Check size={15} />
        {checked ? '已查看' : '标记已查看'}
      </button>
    </div>
  )
}
