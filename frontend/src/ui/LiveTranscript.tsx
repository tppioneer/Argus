import { useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import type { LiveItem } from '../client/live.js'

// Keep whole turns together. Overlap leaves a real DOM anchor when paging through
// variable-height Markdown, tool groups and images. No guessed row heights.
const batch = 6
const capacity = 16

function selecting(el: HTMLElement) {
  const selection = window.getSelection()
  return selection && !selection.isCollapsed &&
    (el.contains(selection.anchorNode) || el.contains(selection.focusNode))
}

export function useLiveTranscript(
  id: string,
  messages: LiveItem[],
  reader: RefObject<HTMLDivElement | null>,
  follow: RefObject<boolean>,
) {
  const turns = useMemo(
    () => {
      const indexes: number[] = []
      for (let i = 0; i < messages.length; i++)
        if (messages[i]!.Role === 'user') indexes.push(i)
      return indexes
    },
    [messages, messages.length],
  )
  const count = turns.length
  const [ranges, setRanges] = useState<Record<string, number>>({})
  const saved = ranges[id]
  const initial = count > 12 ? count - 10 : 0
  const start = Math.min(saved ?? initial, Math.max(0, count - 1))
  const anchor = useRef<{ node: HTMLElement; top: number } | null>(null)
  const tail = useRef(false)
  const previousSession = useRef('')
  const offset = start ? turns[start]! : 0
  const end = turns[start + capacity] ?? messages.length
  const newer = Math.max(0, count - start - capacity)
  const visible = useMemo(() => messages.slice(offset, end), [messages, offset, end])

  function move(next: number) {
    setRanges((old) => old[id] === next ? old : { ...old, [id]: next })
  }
  function latest() {
    follow.current = true
    tail.current = true
    move(Math.max(0, count - 10))
    if (reader.current) reader.current.scrollTop = reader.current.scrollHeight
  }
  function page(direction: number, explicit = false) {
    const el = reader.current
    if (!el || el.querySelector('dialog[open]')) return
    const next = Math.max(0, Math.min(start + direction * batch, Math.max(0, count - 10)))
    if (next === start) return
    if (!explicit && selecting(el)) return
    const nodes = el.querySelectorAll<HTMLElement>('[data-question]')
    const node = direction < 0 ? nodes[0] : nodes[nodes.length - 1]
    if (!node) return
    follow.current = false
    anchor.current = { node, top: node.getBoundingClientRect().top }
    move(next)
  }
  function reveal(index: number) {
    const turn = turns.indexOf(index)
    if (turn >= 0 && (index < offset || index >= end)) move(Math.max(0, turn - 3))
  }

  useLayoutEffect(() => {
    const el = reader.current
    if (!el || !count) return
    const changed = previousSession.current !== id
    previousSession.current = id
    const pos = anchor.current
    anchor.current = null
    if (pos?.node.isConnected) {
      const scale = el.offsetHeight / el.getBoundingClientRect().height
      if (Number.isFinite(scale)) el.scrollTop += (pos.node.getBoundingClientRect().top - pos.top) * scale
    }
    if (tail.current) {
      tail.current = false
      el.scrollTop = el.scrollHeight
    }
    if (saved === undefined || saved !== start) move(start)
    if (newer && follow.current && !changed) {
      // Keep the selected nodes mounted until the reader chooses to move on.
      if (selecting(el)) follow.current = false
      else latest()
    }
    let previous = el.scrollTop
    function scroll() {
      if (!el) return
      const delta = el.scrollTop - previous
      previous = el.scrollTop
      if (delta < 0 && start > 0 && previous < 100) page(-1)
      if (delta > 0 && newer && el.scrollHeight - previous - el.clientHeight < 100) page(1)
    }
    el.addEventListener('scroll', scroll, { passive: true })
    return () => el.removeEventListener('scroll', scroll)
  })

  return {
    offset, turns, visible, hidden: start, reveal, latest, newer,
    earlier: start > 0 && (
      <button className="previous-turns" onClick={() => page(-1, true)}>
        查看之前的 {Math.min(start, batch)} 轮对话
      </button>
    ),
    later: newer > 0 && (
      <button className="previous-turns" onClick={() => page(1, true)}>
        查看后续对话（还有 {newer} 轮）
      </button>
    ),
  }
}
