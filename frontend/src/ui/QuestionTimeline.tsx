import { useLayoutEffect, useState, useRef, type RefObject } from 'react'
import { codexReply } from '../client/codexReply.js'
import type { LiveItem } from '../client/live.js'
import { ArrowDown, ChevronDown, ChevronUp } from 'lucide-react'

const inset = 20

// DOM rectangles are scaled by UI zoom, scrollTop uses the reader's local pixels.
function distance(el: HTMLElement, target: HTMLElement) {
  const rect = el.getBoundingClientRect()
  return ((target.getBoundingClientRect().top - rect.top) * el.offsetHeight) / rect.height - inset
}

export function QuestionTimeline({
  agent,
  reader,
  follow,
  messages,
  turns,
  hidden,
  reveal,
}: {
  reader: RefObject<HTMLDivElement | null>
  follow: RefObject<boolean>
  agent: string
  messages: LiveItem[]
  turns: number[]
  hidden: number
  reveal: (index: number) => void
}) {
  const count = turns.length
  const [position, setPosition] = useState({ index: 0, previous: -1, ticks: 0, latest: true })
  const [expanded, expand] = useState(false)
  const list = useRef<HTMLDivElement>(null)
  const anchor = useRef<{ id: string; top: number } | null>(null)
  const [pending, select] = useState<string>()
  const pulse = useRef<Animation | null>(null)

  useLayoutEffect(() => {
    const el = reader.current
    if (!el) return
    let frame = 0
    const measure = () => {
      if (!count) return
      const nodes = Array.from(el.querySelectorAll<HTMLElement>('[data-question]'))
      const ticks = Math.min(count, Math.max(1, Math.floor((el.clientHeight * 0.94 - 68) / 9)))
      const latest = follow.current
      let index = count - 1
      let previous = index
      if (!latest) {
        // Short replies can leave several distinct questions at the same scroll limit.
        const selected =
          anchor.current && nodes.findIndex((n) => n.dataset.question === anchor.current?.id)
        if (selected != null && selected >= 0) {
          index = hidden + selected
          previous = index - 1
        } else {
          index = hidden
          previous = hidden - 1
          for (const [i, node] of nodes.entries()) {
            const delta = distance(el, node)
            if (delta > 4) break
            index = hidden + i
            previous = delta < -4 ? index : index - 1
          }
        }
      }
      setPosition((p) =>
        p.index === index && p.previous === previous && p.ticks === ticks && p.latest === latest
          ? p
          : { index, previous, ticks, latest },
      )
    }
    const schedule = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(measure)
    }
    const scroll = () => {
      if (!anchor.current || Math.abs(el.scrollTop - anchor.current.top) > 1) {
        anchor.current = null
        follow.current = el.scrollHeight - el.scrollTop - el.clientHeight <= 3
      }
      schedule()
    }
    const resize = new ResizeObserver(() => {
      if (follow.current) el.scrollTop = el.scrollHeight
      schedule()
    })
    resize.observe(el)
    if (el.firstElementChild) resize.observe(el.firstElementChild)
    el.addEventListener('scroll', scroll)
    schedule()
    return () => {
      cancelAnimationFrame(frame)
      resize.disconnect()
      el.removeEventListener('scroll', scroll)
    }
  }, [reader, follow, count, hidden])

  useLayoutEffect(() => {
    const el = reader.current
    if (!el || !pending) return
    const index = turns.findIndex((i) => messages[i]!.ID === pending)
    const target = Array.from(el.querySelectorAll<HTMLElement>('[data-question]')).find(
      (n) => n.dataset.question === pending,
    )
    select(undefined)
    if (!target || index < 0) return
    follow.current = false
    el.scrollTop += distance(el, target)
    anchor.current = { id: pending, top: el.scrollTop }
    setPosition((p) => ({ ...p, index, previous: index - 1, latest: false }))
    pulse.current?.cancel()
    pulse.current = target.animate(
      [
        {
          backgroundColor: 'var(--argus-chrome-active)',
          boxShadow: '0 0 0 6px var(--argus-chrome-active)',
        },
        { backgroundColor: 'transparent', boxShadow: '0 0 0 6px transparent' },
      ],
      { duration: 1400 },
    )
  }, [pending, reader, follow, turns, messages])

  useLayoutEffect(() => {
    if (!expanded || !list.current) return
    const item = list.current.querySelector<HTMLElement>('[aria-current=true]')
    if (item) list.current.scrollTop = item.offsetTop - list.current.clientHeight / 2
  }, [expanded])
  function jump(index: number) {
    const item = turns[index]
    if (item === undefined) return
    expand(false)
    reveal(item)
    select(messages[item]!.ID)
  }
  if (!position.ticks || !count) return null
  return (
    <>
      <div
        className="questions-rail"
        onMouseLeave={() => expand(false)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) expand(false)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && expanded) {
            e.currentTarget.querySelector<HTMLButtonElement>('.question-ticks')?.focus()
            expand(false)
          }
        }}
      >
        <button
          className="question-step"
          title="上一条提问"
          aria-label="上一条提问"
          disabled={position.previous < 0}
          onMouseEnter={() => expand(false)}
          onClick={() => jump(position.previous)}
        >
          <ChevronUp size={16} />
        </button>
        <button
          className="question-ticks"
          aria-label="提问时间线"
          onMouseEnter={() => expand(true)}
          aria-expanded={expanded}
          onFocus={() => expand(true)}
          onClick={() => {
            expand(true)
            requestAnimationFrame(() =>
              list.current?.querySelector<HTMLButtonElement>('[aria-current=true]')?.focus(),
            )
          }}
        >
          {Array.from({ length: position.ticks }, (_, i) => (
            <i
              key={i}
              data-current={
                i === Math.round((position.index * (position.ticks - 1)) / Math.max(1, count - 1))
              }
            />
          ))}
        </button>
        <button
          className="question-step"
          title="下一条提问"
          aria-label="下一条提问"
          disabled={position.index >= count - 1}
          onMouseEnter={() => expand(false)}
          onClick={() => jump(position.index + 1)}
        >
          <ChevronDown size={16} />
        </button>
        {expanded && (
          <div className="question-panel" ref={list}>
            {turns.map((item, i) => {
              const m = messages[item]!
              return (
                <button
                  key={m.ID}
                  aria-current={position.index === i}
                  onClick={() => jump(i)}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                      e.preventDefault()
                      const target =
                        e.key === 'ArrowDown'
                          ? e.currentTarget.nextElementSibling
                          : e.currentTarget.previousElementSibling
                      if (target instanceof HTMLElement) target.focus()
                    }
                  }}
                >
                  {(codexReply(agent, m)?.[0]?.question ?? m.Text).split(/\r?\n/, 1)[0] ||
                    m.Files?.[0]?.Name ||
                    '…'}
                </button>
              )
            })}
          </div>
        )}
      </div>
      {!position.latest && (
        <button
          className="back-latest"
          onClick={() => {
            anchor.current = null
            follow.current = true
            setPosition((p) => ({ ...p, index: count - 1, previous: count - 1, latest: true }))
            if (reader.current) reader.current.scrollTop = reader.current.scrollHeight
          }}
        >
          <ArrowDown size={14} />
          回到最新
        </button>
      )}
    </>
  )
}
