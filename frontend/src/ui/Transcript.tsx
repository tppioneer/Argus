import { useState, type ReactNode, type RefObject } from 'react'
import {
  ChevronDown,
  MessagesSquare,
  PencilLine,
  RotateCcw,
  ThumbsUp,
  ThumbsDown,
} from 'lucide-react'
import { CopyText } from './MessageParts.js'

// Freeze the start of the visible slice while a conversation is open so
// appending a turn can't remove the paragraph someone is reading.
export function useTranscript<T>(
  id: string,
  items: T[],
  user: (m: T) => boolean,
  reader: RefObject<HTMLDivElement | null>,
  follow: RefObject<boolean>,
) {
  const [windows, set] = useState<Record<string, number>>({})
  const turns = items.flatMap((m, i) => (user(m) ? [i] : []))
  const offset = windows[id] ?? (turns.length > 12 ? turns.at(-10)! : 0)
  if (id && turns.length && windows[id] === undefined) set({ ...windows, [id]: offset })
  const count = turns.filter((i) => i < offset).length
  function expand() {
    const node = reader.current
    follow.current = false
    if (node) node.scrollTop = 0
    set({ ...windows, [id]: 0 })
  }
  return {
    turns,
    hidden: count,
    reveal(index: number) {
      if (index < offset)
        set((current) => ({ ...current, [id]: Math.min(current[id] ?? offset, index) }))
    },
    offset,
    visible: offset ? items.slice(offset) : items,
    earlier:
      count > 0 ? (
        <button className="previous-turns" onClick={expand}>
          <MessagesSquare size={16} />
          查看之前的 {count} 轮对话
          <ChevronDown size={16} />
        </button>
      ) : null,
  }
}

export function UserMessage({
  structured = false,
  text,
  children,
  edit,
}: {
  text: string
  children: ReactNode
  structured?: boolean
  edit?: () => void
}) {
  const [full, show] = useState(false)
  const long = !structured && (text.length > 300 || text.split('\n', 7).length > 6)
  return (
    <p className="user-message">
      <span className={long && !full ? 'trim-prompt' : undefined}>{children}</span>
      {long && (
        <button className="expand-prompt" aria-expanded={full} onClick={() => show(!full)}>
          {full ? '收起消息' : '展开完整消息'}
        </button>
      )}
      {text && (
        <span className="prompt-tools">
          <CopyText value={text} label="复制问题" />
          {edit && (
            <button title="放入草稿编辑" aria-label="放入草稿编辑" onClick={edit}>
              <PencilLine size={14} />
            </button>
          )}
        </span>
      )}
    </p>
  )
}

export function ReplyActions({
  text,
  reuse,
  elapsed,
}: {
  text: string
  reuse?: () => void
  elapsed?: number
}) {
  const [rating, rate] = useState('')
  return (
    <span className="reply-tools">
      <CopyText value={text} label="复制回复" />
      {reuse && (
        <button title="重新提问 · 放入草稿" aria-label="重新提问" onClick={reuse}>
          <RotateCcw size={15} />
        </button>
      )}
      {['有帮助', '没有帮助'].map((v, i) => {
        const Icon = i ? ThumbsDown : ThumbsUp
        return (
          <button
            key={v}
            title={v + ' · 仅在当前页面标记'}
            aria-label={v}
            aria-pressed={rating === v}
            onClick={() => rate(rating === v ? '' : v)}
          >
            <Icon size={15} />
          </button>
        )
      })}
      {!!elapsed && elapsed > 0 && <small>用时 {Math.max(1, Math.round(elapsed / 1000))} 秒</small>}
    </span>
  )
}
