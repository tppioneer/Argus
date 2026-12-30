import { useState, useEffect, useRef, type ComponentProps } from 'react'
import { DraftInput } from './ComposerDraft.js'
import { references, type ToolReference } from '../client/extensions.js'
import { Wrench, X } from 'lucide-react'
import { Dialog } from './Controls.js'
import './references.css'

export function ReferenceInput({
  session,
  selected,
  ...props
}: ComponentProps<typeof DraftInput> & { session: string; selected: ToolReference[] }) {
  const [choices, show] = useState<ToolReference[]>([])
  const [active, select] = useState(0)
  const [hint, report] = useState('')
  const [status, view] = useState<{ Name: string; Count: number; State: string }[]>()
  const [, paint] = useState(0)
  const timer = useRef(0),
    generation = useRef(0)
  const range = useRef({ text: '', start: 0, end: 0 })
  function clear() {
    generation.current++
    clearTimeout(timer.current)
    show([])
    select(0)
    report('')
  }
  useEffect(
    () => () => {
      clearTimeout(timer.current)
      generation.current++
    },
    [],
  )
  function search(el: HTMLTextAreaElement) {
    clear()
    if (!session || el.selectionStart !== el.selectionEnd) return
    const end = el.selectionStart,
      text = el.value
    const m = text.slice(Math.max(0, end - 182), end).match(/(?:^|\s)([$@/])([^\s$@]{0,160})$/u)
    if (!m || (m[1] === '/' && text.slice(0, end - m[2]!.length - 1).trim())) return
    range.current = { text, start: end - m[2]!.length - 1, end }
    const version = generation.current
    timer.current = window.setTimeout(async () => {
      try {
        const rows = await references.list(session, m[1]!, m[2]!)
        if (version !== generation.current) return
        show(rows)
        if (!rows.length) report('当前会话没有可核实的原生候选')
      } catch {
        if (version === generation.current) report('暂时无法核对原端目录')
      }
    }, 200)
  }
  function insert(i: ToolReference) {
    const r = range.current,
      el = props.input?.current
    if (!el || el.value !== r.text || el.selectionStart !== r.end || selected.length >= 12) {
      clear()
      return
    }
    if (!selected.some((v) => v.ID === i.ID)) selected.push(i)
    props.draft.set(r.text.slice(0, r.start) + r.text.slice(r.end))
    clear()
    requestAnimationFrame(() => {
      el.focus()
      el.setSelectionRange(r.start, r.start)
    })
  }
  return (
    <>
      {session && (
        <button
          className="native-status"
          aria-label="会话工具"
          title="会话工具"
          onClick={() =>
            void references
              .status(session)
              .then(view)
              .catch(() => view([]))
          }
        >
          <Wrench size={14} />
        </button>
      )}
      {status && (
        <Dialog title="会话工具" close={() => view(undefined)}>
          {!status.length && <p>当前连接未报告工具状态。可在设置 → 工具与技能中核对原端清单。</p>}
          {status.map((x, i) => (
            <p key={i}>
              {x.Name} · {x.State || '未报告'} · {x.Count} 个工具
            </p>
          ))}
          <small>最近一次连接核对 · 原生技能用 $ 或 / 查找，工作区引用用 @ 查找。</small>
        </Dialog>
      )}
      {!!selected.length && (
        <section className="reference-chips">
          {selected.map((i) => (
            <button
              key={i.ID}
              title={i.Path}
              onClick={() => {
                selected.splice(selected.indexOf(i), 1)
                paint((n) => n + 1)
              }}
            >
              {i.Kind === 'skill' ? '$' : '@'}
              {i.Name}
              <X size={12} />
            </button>
          ))}
        </section>
      )}
      {(choices.length > 0 || hint) && (
        <section className="reference-options" aria-label="原生候选">
          {hint}
          {choices.map((item, n) => (
            <button
              key={item.ID}
              title={item.Path}
              aria-pressed={active === n}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => insert(item)}
            >
              {item.Name}
              <small>{item.Kind === 'skill' ? '技能' : '工作区'}</small>
            </button>
          ))}
        </section>
      )}
      <DraftInput
        {...props}
        onInput={(e) => {
          if (!(e.nativeEvent as InputEvent).isComposing) search(e.currentTarget)
        }}
        onCompositionStart={clear}
        onCompositionEnd={(e) => search(e.currentTarget)}
        onBlur={clear}
        onClick={clear}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing || e.keyCode === 229) return
          if (
            choices.length &&
            ['ArrowUp', 'ArrowDown', 'Enter', 'Escape'].includes(e.key) &&
            !e.shiftKey
          ) {
            e.preventDefault()
            e.stopPropagation()
            if (e.key === 'Escape') clear()
            else if (e.key === 'Enter') {
              if (!e.repeat) insert(choices[active]!)
            } else {
              const n =
                (active + (e.key === 'ArrowDown' ? 1 : -1) + choices.length) % choices.length
              select(n)
              e.currentTarget.parentElement
                ?.querySelectorAll('.reference-options button')
                [n]?.scrollIntoView({ block: 'nearest' })
            }
            return
          }
          if (['Escape', 'ArrowLeft', 'ArrowRight', 'Enter'].includes(e.key)) clear()
          props.onKeyDown?.(e)
        }}
      />
    </>
  )
}
