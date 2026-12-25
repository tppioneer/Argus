import { useLayoutEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  ChevronRight,
  CircleDashed,
  LayoutDashboard,
  LayoutGrid,
  Layers,
  List,
  LoaderCircle,
  Maximize,
  MessageCircleMore,
  Minus,
  Plus,
  Rows3,
  SlidersHorizontal,
  WandSparkles,
} from 'lucide-react'
import type { Board, Card, Group, Layout } from '../client/boards.js'
import { names, relative } from '../client/subscriptions.js'
import { AgentIcon } from './Agent.js'
import { Dropdown } from './Dropdown.js'
import { groups, layout, titles } from './boardLayout.js'
import './canvas.css'
export function initialPosition() {
  return { anchor: '', filter: '' as Group | '', scroll: 0, query: '', zoom: 1, x: -1, y: -1 }
}
export type Position = ReturnType<typeof initialPosition>
export type ViewProps = {
  board: Board
  cards: Card[]
  busy: boolean
  position: Position
  edit: (v: 'link' | 'manage') => void
  save: (b: Board) => void
  jump: (c: Card) => void
}
const options = [
  {
    value: 'auto',
    label: '自动适应',
    description: '随窗口大小和会话数量调整',
    icon: <WandSparkles size={16} />,
  },
  { value: 'full', label: '完整视图', icon: <LayoutGrid size={16} /> },
  { value: 'compact', label: '紧凑视图', icon: <Rows3 size={16} /> },
  { value: 'group', label: '聚合视图', icon: <Layers size={16} /> },
  { value: 'list', label: '列表视图', icon: <List size={16} /> },
]
export function StatusIcon({ group }: { group: Group }) {
  const Icon =
    group === 'run'
      ? LoaderCircle
      : group === 'wait'
        ? MessageCircleMore
        : group === 'done'
          ? CheckCircle2
          : CircleDashed
  return <Icon size={14} className={group === 'run' ? 'wb-spin' : ''} />
}
function Preview({ card: c, mini }: { card: Card; mini: boolean }) {
  const agent = names[c.Agent] || c.Agent
  const status = (
    <span className="wb-badge">
      <StatusIcon group={c.Group} />
      {c.Phase}
    </span>
  )
  return (
    <>
      <span className="wb-cap">
        <AgentIcon id={c.Agent} size={18} />
        {mini ? (
          <>
            <strong>{c.Title}</strong>
            {status}
          </>
        ) : (
          agent
        )}
        <ArrowUpRight size={16} />
      </span>
      {!mini && <strong>{c.Title}</strong>}
      <span className="wb-brief">{c.Summary || c.ProjectName}</span>
      <span className="wb-foot">
        {mini ? agent : status}
        {c.Queue > 0 && <small>排队 {c.Queue}</small>}
        <time>{relative(c.Activity)}</time>
      </span>
    </>
  )
}
function Stack({ items, group, total }: { items: Card[]; group: Group; total: number }) {
  const wait = group === 'wait'
  return (
    <>
      <span className="wb-cap">
        <i>
          <StatusIcon group={group} />
        </i>
        <strong>{wait ? '其余待回复' : titles[group]}</strong>
        <b>{items.length}</b>
        <em>
          {wait ? '查看全部 ' + total + ' 条' : '展开'}
          <ChevronRight size={14} />
        </em>
      </span>
      {items.slice(0, 2).map((c) => (
        <span key={c.Key} className="wb-preview">
          <AgentIcon id={c.Agent} size={15} />
          <strong>{c.Title}</strong>
          <time>{group === 'other' ? c.Phase : relative(c.Activity)}</time>
        </span>
      ))}
      {items.length > 2 && <small>另有 {items.length - 2} 个会话</small>}
    </>
  )
}

export function BoardView({ board, cards, busy, edit, jump, position, save }: ViewProps) {
  const root = useRef<HTMLDivElement>(null),
    viewport = useRef<HTMLDivElement>(null)
  const [size, resize] = useState({ width: 0, height: 0 })
  const [filter, setFilter] = useState(position.filter)
  const [highlight, hover] = useState<Group>()
  const [zoom, scale] = useState(position.zoom)
  const [fit, refit] = useState(0)
  useLayoutEffect(() => {
    const el = root.current!
    const ob = new ResizeObserver(([entry]) => {
      if (entry) resize({ width: entry.contentRect.width, height: entry.contentRect.height })
    })
    ob.observe(el)
    return () => ob.disconnect()
  }, [])
  const total = board.Members.length
  const boardData = layout(size.width, size.height, cards, board.View)
  const { split, mode } = boardData
  const filtered = filter ? split[filter] : cards
  const geometry =
    filter && filter !== 'wait' && filter !== 'other'
      ? layout(size.width, size.height, filtered, 'compact')
      : boardData
  const list = filter === 'wait' || filter === 'other' || (!filter && mode === 'list')
  const { nodes, w, h, inset, cardHeight, cardWidth } = geometry
  const mini = geometry.mode === 'compact'
  const current = options.find((o) => mode === o.value)!
  const ready = !!size.width && cards.length === total
  const link = (
    <button className="wb-btn blue" disabled={busy} onClick={() => edit('link')}>
      <Plus size={17} />
      关联会话
    </button>
  )
  function drill(group: Group | '') {
    position.filter = group
    position.query = ''
    position.scroll = 0
    position.anchor = ''
    setFilter(group)
    hover(undefined)
  }
  function magnify(value: number) {
    position.zoom = Math.max(0.5, Math.round(value * 10) / 10)
    position.x = position.y = -1
    scale(position.zoom)
    refit((n) => n + 1)
  }
  useLayoutEffect(() => {
    const el = viewport.current
    if (!el || !ready) return
    el.scrollLeft = filter || position.x < 0 ? (el.scrollWidth - el.clientWidth) / 2 : position.x
    el.scrollTop = filter || position.y < 0 ? (el.scrollHeight - el.clientHeight) / 2 : position.y
  }, [zoom, fit, ready, position, filter, w, h, list])
  function change(view: string) {
    magnify(1)
    save({ ...board, View: view as Layout })
  }
  const dim = (group: Group) => (highlight && group !== highlight ? ' dim' : '')
  return (
    <div className="wb-stage" ref={root}>
      <div className="wb-tools">
        <button className="wb-btn" disabled={busy} onClick={() => edit('manage')}>
          <SlidersHorizontal size={16} />
          管理台面
        </button>
        {!!total && link}
      </div>
      {!total ? (
        <div className="wb-empty">
          <i>
            <LayoutDashboard size={34} />
          </i>
          <h2>{board.Name}</h2>
          <p>关联已有会话，在这里查看任务进展。</p>
          {link}
        </div>
      ) : !ready ? null : (
        <>
          <div className="wb-switch">
            {filter ? (
              <>
                <button className="wb-btn" onClick={() => drill('')}>
                  <ArrowLeft size={16} />
                  返回总览
                </button>
                <strong>
                  {filter === 'wait' ? '等待回复' : titles[filter]} · {filtered.length} 个会话
                </strong>
              </>
            ) : (
              <>
                <Dropdown
                  busy={busy}
                  label="台面视图"
                  heading=""
                  value={board.View}
                  options={options.map((o) =>
                    o.value === 'auto' ? { ...o, icon: current.icon } : o,
                  )}
                  placement="below"
                  select={change}
                  triggerLabel={current.label}
                />
                {board.View === 'auto' && <span>自动</span>}
                {total} 个会话
              </>
            )}
          </div>
          {list ? (
            <div className="wb-list">
              {filtered.map((c) => (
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
          ) : (
            <div
              className="wb-viewport"
              ref={viewport}
              onScroll={(e) => {
                if (!filter) {
                  position.x = e.currentTarget.scrollLeft
                  position.y = e.currentTarget.scrollTop
                }
              }}
            >
              <div className="wb-plane" style={{ width: w * zoom, height: h * zoom }}>
                <div
                  className="wb-map"
                  style={{ width: w, height: h, transform: 'scale(' + zoom + ')' }}
                >
                  <svg width={w} height={h} className="wb-wires" aria-hidden>
                    {nodes.map((n) => {
                      const x = n.side === 1 ? w - inset - cardWidth : inset + cardWidth
                      const angle = Math.atan2(n.y - h / 2, Math.abs(x - w / 2) * 1.15)
                      const start = w / 2 + n.side * 88 * Math.cos(angle),
                        sy = h / 2 + 88 * Math.sin(angle)
                      const dx = (x - start) * 0.53
                      return (
                        <g key={n.card?.Key ?? n.group} className={'wb-' + n.group + dim(n.group)}>
                          <path
                            d={`M ${start} ${sy} C ${start + dx} ${sy}, ${x - dx} ${n.y}, ${x} ${n.y}`}
                          />
                          <circle cx={x} cy={n.y} r="3.5" />
                        </g>
                      )
                    })}
                  </svg>
                  <div className="wb-hub">
                    <svg viewBox="0 0 184 184" aria-hidden>
                      <circle cx="92" cy="92" r="81" />
                      <circle
                        cx="92"
                        cy="92"
                        r="81"
                        pathLength={100}
                        strokeDasharray={(100 * split.done.length) / total + ' 100'}
                      />
                    </svg>
                    <strong title={board.Name}>{board.Name}</strong>
                    <div>
                      <b>{split.done.length}</b> / {total}
                    </div>
                    <small>已完成</small>
                  </div>
                  {nodes.map((n) => {
                    const c = n.card
                    return (
                      <button
                        key={c?.Key ?? n.group}
                        style={{
                          left: n.side === 1 ? w - inset - cardWidth : inset,
                          top: n.y - cardHeight / 2,
                          width: cardWidth,
                          height: cardHeight,
                        }}
                        className={
                          'wb-card wb-' +
                          n.group +
                          (mini ? ' mini' : '') +
                          (n.stack ? ' stack' : '') +
                          dim(n.group) +
                          (c?.Key === position.anchor ? ' returned' : '')
                        }
                        disabled={busy || c?.Source === 'unavailable'}
                        onClick={() => (c ? jump(c) : drill(n.group))}
                        title={
                          c
                            ? [
                                c.ProjectName,
                                c.Title,
                                c.Source === 'index'
                                  ? '仅同步会话'
                                  : c.Source === 'local'
                                    ? 'Argus 本端'
                                    : '',
                                c.Phase,
                                relative(c.Activity),
                              ]
                                .filter(Boolean)
                                .join(' · ')
                            : undefined
                        }
                      >
                        {c ? (
                          <Preview card={c} mini={mini} />
                        ) : (
                          <Stack items={n.stack!} group={n.group} total={split[n.group].length} />
                        )}
                      </button>
                    )
                  })}
                  {filter && !nodes.length && <span className="wb-no-group">当前分组已清空</span>}
                </div>
              </div>
            </div>
          )}
          <div className="wb-legend">
            {groups
              .filter((g) => g !== 'other' || split.other.length)
              .map((g) => (
                <button
                  key={g}
                  className={'wb-' + g + (g === filter ? ' selected' : '')}
                  onMouseEnter={() => hover(g)}
                  onMouseLeave={() => hover(undefined)}
                  onClick={() => drill(filter === g ? '' : g)}
                >
                  {list ? <StatusIcon group={g} /> : <i />}
                  {titles[g]} <b>{split[g].length}</b>
                </button>
              ))}
          </div>
          {list ? (
            <div className="wb-total">
              {board.Name}　|　共 {total} 个会话
            </div>
          ) : (
            <div className="wb-zoom">
              <button
                title="缩小"
                aria-label="缩小"
                disabled={zoom <= 0.6}
                onClick={() => magnify(zoom - 0.1)}
              >
                <Minus size={16} />
              </button>
              {Math.round(zoom * 100)}%
              <button
                title="放大"
                aria-label="放大"
                disabled={zoom >= 1.6}
                onClick={() => magnify(zoom + 0.1)}
              >
                <Plus size={16} />
              </button>
              <button
                title="适应窗口"
                aria-label="适应窗口"
                onClick={() => magnify(Math.min(1, size.width / w, (size.height - 144) / h))}
              >
                <Maximize size={16} />
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
