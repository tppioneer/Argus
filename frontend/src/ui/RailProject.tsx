import { useLayoutEffect, useRef, useState, type ReactNode, type ComponentProps } from 'react'
import { ChevronDown, ChevronUp, SquarePen } from 'lucide-react'
import { ProjectRow } from './WorkbenchRail.js'

const limit = 10
const rowHeight = 33
const overscan = 6

// Each group lives in the same scrollport. A preceding group changing height
// also moves this list, even when the scroll position does not change.
function ThreadWindow<T>({ items, render }: { items: T[]; render: (item: T) => ReactNode }) {
  const list = useRef<HTMLDivElement>(null)
  const [range, setRange] = useState({ first: 0, last: 32 })
  const [focused, focus] = useState<number>()
  const virtual = items.length > 80
  useLayoutEffect(() => {
    const el = list.current,
      tree = el?.closest<HTMLElement>('.tree')
    if (!virtual || !tree || !el) return
    const measure = () => {
      if (!tree.clientHeight) return
      const offset = tree.getBoundingClientRect().top - el.getBoundingClientRect().top
      const first = Math.max(0, Math.floor(offset / rowHeight) - overscan)
      const last = Math.min(
        items.length,
        Math.ceil((offset + tree.clientHeight) / rowHeight) + overscan,
      )
      setRange((old) => (old.first === first && old.last === last ? old : { first, last }))
    }
    measure()
    const resize = new ResizeObserver(measure)
    resize.observe(tree)
    if (tree.firstElementChild) resize.observe(tree.firstElementChild)
    tree.addEventListener('scroll', measure, { passive: true })
    return () => {
      resize.disconnect()
      tree.removeEventListener('scroll', measure)
    }
  }, [virtual, items.length])
  if (!virtual) return <>{items.map(render)}</>
  const indices = Array.from(
    { length: Math.max(0, range.last - range.first) },
    (_, i) => i + range.first,
  )
  // Keep a keyboard focus target or its open menu alive while scrolling.
  if (focused !== undefined && !indices.includes(focused)) indices.push(focused)
  return (
    <div ref={list} className="rail-window" style={{ height: items.length * rowHeight }}>
      {indices.map(
        (i) =>
          items[i] !== undefined && (
            <div
              key={i}
              style={{ top: i * rowHeight }}
              onFocus={() => focus(i)}
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget)) focus(undefined)
              }}
            >
              {render(items[i]!)}
            </div>
          ),
      )}
    </div>
  )
}

type Props<T> = ComponentProps<typeof ProjectRow> & {
  items: T[]
  render: (item: T) => ReactNode
  context: boolean
  assistant?: ReactNode
  drafting: boolean
  children?: ReactNode
}
export function RailProject<T>({
  items,
  render,
  context,
  assistant,
  drafting,
  children,
  ...project
}: Props<T>) {
  const [all, show] = useState(false)
  const group = useRef<HTMLDivElement>(null)
  const anchor = useRef(0)
  const restore = useRef(false)
  const more = items.length > limit
  const full = all && more && project.expanded
  function toggle() {
    const parent = group.current?.closest('.tree')
    if (!parent) return
    if (!full) anchor.current = parent.scrollTop
    restore.current = full
    show(!full)
  }
  useLayoutEffect(() => {
    if (!restore.current) return
    restore.current = false
    const tree = group.current?.closest('.tree')
    if (tree) tree.scrollTop = anchor.current
  }, [all])
  const visible = full ? items : items.slice(0, limit)
  return (
    <div ref={group} data-context={context} className={'rail-group' + (full ? ' showing-all' : '')}>
      <ProjectRow {...project} compactList={full ? toggle : undefined} count={items.length} />
      {project.expanded && (
        <>
          <div className="rail-sessions live-history">
            {assistant}
            {drafting && (
              <div className="rail-draft">
                <span className="thread-agent">
                  <SquarePen size={16} />
                </span>
                <span>新建会话</span>
              </div>
            )}
            <ThreadWindow items={visible} render={render} />
            {more && (
              <button className="rail-more" aria-expanded={full} onClick={toggle}>
                {full ? (
                  <>
                    收起
                    <ChevronUp size={14} />
                  </>
                ) : (
                  <>
                    查看全部 {items.length} 个会话
                    <ChevronDown size={14} />
                  </>
                )}
              </button>
            )}
          </div>
          {children}
        </>
      )}
    </div>
  )
}
