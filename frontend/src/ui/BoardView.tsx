import { Plus, SlidersHorizontal, LayoutDashboard, ArrowUpRight } from 'lucide-react'
import type { Board, Card, Group } from '../client/boards.js'
import { names, relative } from '../client/subscriptions.js'
import { AgentIcon } from './Agent.js'
export function initialPosition() {
  return { anchor: '', filter: '' as Group | '', scroll: 0, query: '', zoom: 1 }
}
export type ViewProps = {
  board: Board
  cards: Card[]
  busy: boolean
  position: ReturnType<typeof initialPosition>
  edit: (v: 'link' | 'manage') => void
  save: (b: Board) => void
  jump: (c: Card) => void
}
export function BoardView({ board, cards, busy, edit, jump }: ViewProps) {
  const link = (
    <button className="wb-btn blue" disabled={busy} onClick={() => edit('link')}>
      <Plus size={17} />
      关联会话
    </button>
  )
  return (
    <>
      <div className="wb-tools">
        <button className="wb-btn" disabled={busy} onClick={() => edit('manage')}>
          <SlidersHorizontal size={16} />
          管理台面
        </button>
        {!!board.Members.length && link}
      </div>
      {!board.Members.length ? (
        <div className="wb-empty">
          <i>
            <LayoutDashboard size={34} />
          </i>
          <h2>{board.Name}</h2>
          <p>关联已有会话，在这里查看任务进展。</p>
          {link}
        </div>
      ) : (
        <div className="wb-list">
          {cards.map((c) => (
            <button
              key={c.Key}
              onClick={() => jump(c)}
              disabled={busy || c.Source === 'unavailable'}
            >
              <AgentIcon id={c.Agent} />
              {names[c.Agent]}
              <b>{c.Title}</b>
              {c.Phase}
              <time>{relative(c.Activity)}</time>
              <ArrowUpRight size={16} />
            </button>
          ))}
        </div>
      )}
    </>
  )
}
