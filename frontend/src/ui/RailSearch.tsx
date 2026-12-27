import { useRef, useState } from 'react'
import { ChevronDown, ChevronUp, CornerDownLeft, Search, X } from 'lucide-react'
import { Dialog } from './Controls.js'
import { AgentIcon } from './Agent.js'
import { ProjectIcon } from './Workspace.js'
import { relative } from '../client/subscriptions.js'

export type RailHit = {
  id: string
  title: string
  subtitle: string
  path?: string
  agent?: string
  icon?: string
  group: string
  excerpt?: string
  date?: number
  open: () => void
}
function match(value: string, term: string) {
  const i = value.toLowerCase().indexOf(term.toLowerCase())
  return i < 0 || !term ? (
    value
  ) : (
    <>
      {value.slice(0, i)}
      <mark>{value.slice(i, i + term.length)}</mark>
      {value.slice(i + term.length)}
    </>
  )
}
export function RailSearch({
  query,
  search,
  close,
  results,
  notice,
  disabled,
}: {
  query: string
  search: (s: string) => void
  close: () => void
  results: RailHit[]
  notice?: string
  disabled?: boolean
}) {
  const term = query.trim()
  const [active, select] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const groups = new Map<string, RailHit[]>()
  for (const hit of results) {
    const group = groups.get(hit.group)
    if (group) group.push(hit)
    else groups.set(hit.group, [hit])
  }
  const rows = [...groups.values()].flat()
  const current = rows[active] ?? rows[0]
  function change(text: string) {
    select(0)
    search(text)
    if (list.current) list.current.scrollTop = 0
  }
  function move(index: number) {
    select(index)
    list.current?.querySelectorAll('button')[index]?.scrollIntoView({ block: 'nearest' })
  }
  return (
    <Dialog title="搜索会话" close={close} custom>
      <div className="rail-finder">
        <div className="rail-field">
          <Search size={19} />
          <input
            ref={input}
            type="search"
            aria-label="跨项目搜索"
            placeholder="搜索项目、会话、消息或单号"
            value={query}
            autoFocus
            onChange={(e) => change(e.target.value)}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return
              if (e.key === 'Escape') {
                e.preventDefault()
                close()
                return
              }
              if (!rows.length || disabled) return
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault()
                move((active + rows.length + (e.key === 'ArrowDown' ? 1 : -1)) % rows.length)
              } else if (e.key === 'Enter' && !e.repeat) {
                e.preventDefault()
                current?.open()
              }
            }}
          />
          {query && (
            <button
              aria-label="清除搜索"
              onClick={() => {
                change('')
                input.current?.focus()
              }}
            >
              <X size={16} />
            </button>
          )}
          <button aria-label="关闭" onClick={close}>
            Esc
          </button>
        </div>
        <div className="catalog-results" ref={list}>
          {[...groups].map(([label, hits]) => (
            <section key={label}>
              <h3>
                {label}
                {term && <small>{hits.length}</small>}
              </h3>
              {hits.map((hit) => (
                <button
                  key={hit.id}
                  data-record={hit.id}
                  title={hit.path || hit.title}
                  disabled={disabled}
                  onClick={hit.open}
                  className={hit === current ? 'rail-highlight' : ''}
                >
                  {hit.agent ? (
                    <AgentIcon id={hit.agent} size={18} />
                  ) : (
                    <ProjectIcon id={hit.icon || 'orbit'} />
                  )}
                  <span>
                    <span>
                      <strong>{match(hit.title, term)}</strong>
                      <small>{hit.subtitle}</small>
                    </span>
                    {hit.excerpt && <small className="excerpt">{match(hit.excerpt, term)}</small>}
                  </span>
                  {hit === current ? (
                    <CornerDownLeft size={15} />
                  ) : (
                    !!hit.date && <time>{relative(hit.date)}</time>
                  )}
                </button>
              ))}
            </section>
          ))}
          {notice ? <p role="status">{notice}</p> : !rows.length && <p>未找到相关会话</p>}
        </div>
        <footer>
          <span>全部项目</span>
          <ChevronUp size={14} />
          <ChevronDown size={14} />
          选择
          <CornerDownLeft size={13} />
          打开
        </footer>
      </div>
    </Dialog>
  )
}
