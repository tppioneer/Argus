import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowUpRight, LayoutDashboard, Plus, Radio } from 'lucide-react'
import type { Board, Boards, Counts } from '../client/boards.js'
import { groups, titles } from './boardLayout.js'

import { ObservationDialog } from './ObservationDialog.js'
type Props = {
  boards: Board[]
  port: Boards
  position: { scroll: number; focus: string }
  disabled: boolean
  error: string
  open: (id: string) => void
  create: () => void
}

export function BoardGallery({ boards, port, position, disabled, error, open, create }: Props) {
  const [observe, show] = useState(false)
  const [counts, setCounts] = useState<Counts>({})
  const [notice, warn] = useState('')
  const list = useRef<HTMLDivElement>(null)
  const anchor = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => {
    if (list.current) list.current.scrollTop = position.scroll
    anchor.current?.focus({ preventScroll: true })
    anchor.current?.scrollIntoView({ block: 'nearest' })
  }, [position])
  useEffect(() => {
    if (!boards.length) return
    let disposed = false
    let timer = 0
    async function refresh() {
      try {
        const next = await port.counts(boards)
        if (disposed) return
        setCounts(next)
        warn('')
      } catch {
        if (disposed) return
        setCounts({})
        warn('暂时无法读取台面状态，正在重试。')
      }
      timer = window.setTimeout(() => void refresh(), document.hidden ? 10000 : 2000)
    }
    void refresh()
    return () => {
      disposed = true
      clearTimeout(timer)
    }
  }, [boards, port])
  return (
    <main className="wb-gallery">
      <header>
        <h1>全部台面</h1>
        <span>{boards.length}</span>
        {port.observation && (
          <button className="wb-btn" disabled={disabled} onClick={() => show(true)}>
            <Radio size={16} />
            原端观测
          </button>
        )}
        <button className="wb-btn blue" disabled={disabled} onClick={create}>
          <Plus size={17} /> 新建台面
        </button>
      </header>
      {observe && port.observation && (
        <ObservationDialog port={port.observation} close={() => show(false)} />
      )}
      {(error || notice) && <p role="alert">{error || notice}</p>}
      {!boards.length && !error && (
        <div className="wb-empty">
          <i>
            <LayoutDashboard size={34} />
          </i>
          <h2>创建第一个台面</h2>
          <p>关联不同项目的会话，集中查看进度和待回复事项。</p>
        </div>
      )}
      {boards.length > 0 && (
        <div
          className="wb-tiles"
          ref={list}
          onScroll={(e) => {
            position.scroll = e.currentTarget.scrollTop
          }}
        >
          {boards.map((b) => {
            const total = b.Members.length
            const stats = counts[b.ID]
            return (
              <button
                className="wb-tile"
                key={b.ID}
                ref={position.focus === b.ID ? anchor : undefined}
                title={b.Name}
                aria-label={b.Name}
                aria-describedby={'wb-stats-' + b.ID}
                disabled={disabled}
                onClick={() => open(b.ID)}
              >
                <span className="wb-tile-heading">
                  <i>
                    <LayoutDashboard size={19} />
                  </i>
                  <strong>{b.Name}</strong>
                  <ArrowUpRight size={17} />
                </span>
                <span className="wb-tile-body" id={'wb-stats-' + b.ID}>
                  <span>{total} 个会话</span>
                  <span className="wb-track" aria-hidden>
                    {stats &&
                      groups.map(
                        (g) =>
                          stats[g] > 0 && (
                            <i key={g} className={'wb-' + g} style={{ flex: stats[g] }} />
                          ),
                      )}
                  </span>
                  <span className="wb-stats">
                    {!total
                      ? '进入台面关联会话'
                      : !stats
                        ? '正在更新状态…'
                        : groups.map(
                            (g) =>
                              (g !== 'other' || stats[g] > 0) && (
                                <span key={g} className={'wb-' + g}>
                                  <i />
                                  {titles[g]} <b>{stats[g]}</b>
                                </span>
                              ),
                          )}
                  </span>
                </span>
              </button>
            )
          })}
        </div>
      )}
    </main>
  )
}
