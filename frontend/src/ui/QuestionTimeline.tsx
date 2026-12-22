import { useLayoutEffect, useState, useRef, type RefObject } from 'react'
import type { LiveItem } from '../client/live.js'
import { ArrowDown } from 'lucide-react'

export function QuestionTimeline({
  reader,
  follow,
  messages,
}: {
  reader: RefObject<HTMLDivElement | null>
  follow: RefObject<boolean>
  messages: LiveItem[]
}) {
  const [position, setPosition] = useState({ index: 0, count: 0, latest: true })
  const [expanded, expand] = useState(false)
  const list = useRef<HTMLDivElement>(null)
  const questions = messages.filter((m) => m.Role === 'user')
  const find = () =>
    Array.from(reader.current?.querySelectorAll<HTMLElement>('[data-question]') ?? [])
  const count = questions.length
  useLayoutEffect(() => {
    const el = reader.current
    if (!el || !count) return
    let frame = 0
    const measure = () => {
      const nodes = find()
      const line = el.getBoundingClientRect().top + 28
      let index = 0
      for (let n = 1; n < nodes.length; n++) {
        if (nodes[n]!.getBoundingClientRect().top > line) break
        index = n
      }
      const latest = el.scrollHeight - el.clientHeight - el.scrollTop <= 3
      const ticks =
        el.scrollHeight > el.clientHeight + 1
          ? Math.min(nodes.length, Math.max(1, Math.floor((el.clientHeight - 48) / 9)))
          : 0
      if (latest) index = Math.max(0, nodes.length - 1)
      setPosition((p) =>
        p.index === index && p.count === ticks && p.latest === latest
          ? p
          : { index, count: ticks, latest },
      )
    }
    const schedule = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(measure)
    }
    const resize = new ResizeObserver(() => {
      if (follow.current) el.scrollTop = el.scrollHeight
      schedule()
    })
    resize.observe(el)
    if (el.firstElementChild) resize.observe(el.firstElementChild)
    el.addEventListener('scroll', schedule)
    schedule()
    return () => {
      cancelAnimationFrame(frame)
      resize.disconnect()
      el.removeEventListener('scroll', schedule)
    }
  }, [reader, follow, count])
  useLayoutEffect(() => {
    if (!expanded || !list.current) return
    const item = list.current.querySelector<HTMLElement>('[aria-current=true]')
    if (item) list.current.scrollTop = item.offsetTop - list.current.clientHeight / 2
  }, [expanded])
  function jump(id: string) {
    const el = reader.current
    const target = find().find((n) => n.dataset.question === id)
    if (!el || !target) return
    follow.current = false
    el.scrollTop += target.getBoundingClientRect().top - el.getBoundingClientRect().top - 20
    follow.current = el.scrollHeight - el.clientHeight - el.scrollTop <= 3
    target.animate(
      [
        {
          backgroundColor: 'var(--argus-chrome-active)',
          boxShadow: '0 0 0 6px var(--argus-chrome-active)',
        },
        { backgroundColor: 'transparent', boxShadow: '0 0 0 6px transparent' },
      ],
      { duration: 1400 },
    )
    expand(false)
  }
  if (!position.count || !count) return null
  return (
    <>
      <div
        className="questions-rail"
        onMouseEnter={() => expand(true)}
        onMouseLeave={() => expand(false)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) expand(false)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.currentTarget.querySelector('button')?.focus()
            expand(false)
          }
        }}
      >
        <button
          className="question-ticks"
          aria-label="提问时间线"
          aria-expanded={expanded}
          onFocus={() => expand(true)}
          onClick={() => {
            expand(true)
            requestAnimationFrame(() =>
              list.current?.querySelector<HTMLButtonElement>('[aria-current=true]')?.focus(),
            )
          }}
        >
          {Array.from({ length: position.count }, (_, i) => (
            <i
              key={i}
              data-current={
                i === Math.round((position.index * (position.count - 1)) / Math.max(1, count - 1))
              }
            />
          ))}
        </button>
        {expanded && (
          <div className="question-panel" ref={list}>
            {questions.map((m, i) => (
              <button
                key={m.ID}
                aria-current={position.index === i}
                onClick={() => jump(m.ID)}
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
                {m.Text.split(/\r?\n/, 1)[0] || m.Files?.[0]?.Name || '…'}
              </button>
            ))}
          </div>
        )}
      </div>
      {!position.latest && (
        <button
          className="back-latest"
          onClick={() => {
            follow.current = true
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
