import { TopicSwitch, BotBoardLink, type BotControls } from './BotBoard.js'
import { AvailabilityHint } from './AvailabilityHint.js'
import { useLayoutEffect, useRef, useState } from 'react'
import {
  MessagesSquare,
  Search,
  ArrowDownWideNarrow,
  ArrowLeft,
  Archive,
  Unlink,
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
  return {
    anchor: '',
    next: '',
    sort: '',
    filter: '' as Group | '',
    scroll: 0,
    query: '',
    zoom: 1,
    x: -1,
    y: -1,
  }
}
export type Position = ReturnType<typeof initialPosition>
export type ViewProps = {
  bot?: BotControls
  board: Board
  cards: Card[]
  busy: boolean
  position: Position
  edit: (v: 'link' | 'manage') => void
  save: (b: Board) => void
  unlink: (c: Card) => void
  archive: (c: Card) => void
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
function cardTime(c: Card, wait = false) {
  if (c.Source === 'index') return c.Observed ? '同步 · ' + relative(c.Observed) : '仅索引'
  return relative(wait ? c.Since : c.Activity)
}
function Preview({ card: c, mini, worker }: { card: Card; mini: boolean; worker?: boolean }) {
  const agent = names[c.Agent] || c.Agent
  const status = (
    <span className="wb-badge">
      <StatusIcon group={c.Group} />
      <AvailabilityHint reason={c.UnavailableReason}>{c.Phase}</AvailabilityHint>
    </span>
  )
  return (
    <>
      <span className="wb-cap">
        <AgentIcon id={c.Agent} size={18} />
        {mini ? (
          <>
            <strong>
              <AvailabilityHint
                reason={c.Source === 'unavailable' ? c.UnavailableReason || 'record' : undefined}
              >
                {c.Title}
              </AvailabilityHint>
            </strong>
            {status}
          </>
        ) : (
          agent
        )}
        {worker && !mini && <span className="bb-worker">子 Agent</span>}
        <ArrowUpRight size={16} />
      </span>
      {!mini && (
        <strong>
          <AvailabilityHint
            reason={c.Source === 'unavailable' ? c.UnavailableReason || 'record' : undefined}
          >
            {c.Title}
          </AvailabilityHint>
        </strong>
      )}
      {worker && !mini && c.Ticket && <small className="bb-ticket">{c.Ticket}</small>}
      <span className="wb-brief" title={c.Outcome ? (c.Outcome.Waiting || c.Outcome.State) + " · " + c.Outcome.ID.slice(0,8) : undefined}>{c.Outcome?.Waiting || c.Summary || c.ProjectName}</span>
      <span className="wb-foot">
        {mini ? agent : status}
        {c.Queue > 0 && <small>排队 {c.Queue}</small>}
        <time>{cardTime(c)}</time>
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
          <strong>
            <AvailabilityHint
              reason={c.Source === 'unavailable' ? c.UnavailableReason || 'record' : undefined}
            >
              {c.Title}
            </AvailabilityHint>
          </strong>
          <time>
            <AvailabilityHint reason={c.UnavailableReason}>
              {group === 'other' ? c.Phase : cardTime(c)}
            </AvailabilityHint>
          </time>
        </span>
      ))}
      {items.length > 2 && <small>另有 {items.length - 2} 个会话</small>}
    </>
  )
}

export function BoardView({
  board,
  bot,
  unlink,
  archive,
  cards,
  busy,
  edit,
  jump,
  position,
  save,
}: ViewProps) {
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
  const boardData = layout(size.width, size.height, cards, board.View, !!bot)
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
  const link = !bot && (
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
    position.next = ''
    position.sort = ''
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
    drill('')
    save({ ...board, Members: bot ? [] : board.Members, View: view as Layout })
  }
  const topic = bot?.data.Current
  const dim = (group: Group) => (highlight && group !== highlight ? ' dim' : '')
  return (
    <div className={'wb-stage' + (bot ? ' bb-stage' : '')} ref={root}>
      {bot && !filter && <TopicSwitch control={bot} busy={busy} />}
      <div className="wb-tools">
        {bot && !!total && !filter && (
          <Dropdown
            busy={busy}
            label="台面视图"
            heading=""
            value={board.View}
            options={options.map((o) => (o.value === 'auto' ? { ...o, icon: current.icon } : o))}
            placement="below"
            select={change}
            triggerLabel={current.label}
          />
        )}
        {bot && <BotBoardLink control={bot} busy={busy} />}
        <button className="wb-btn" disabled={busy} onClick={() => edit('manage')}>
          <SlidersHorizontal size={16} />
          管理台面
        </button>
        {!!total && link}
      </div>
      {bot && !total ? (
        <div className="wb-empty bb-empty">
          <i>
            <MessagesSquare size={32} />
          </i>
          <h2>当前主对话还没有子会话</h2>
          <p>
            {topic ? '「' + topic.Title + '」还在讨论中。' : ''}主控派发任务后，
            <br />
            对应的子会话会自动出现在这里。
          </p>
          <button className="wb-btn blue" disabled={busy} onClick={() => bot.visit()}>
            前往主对话
            <ArrowUpRight size={16} />
          </button>
        </div>
      ) : !total ? (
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
          {(!bot || filter) && (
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
          )}
          {list ? (
            <BoardList
              key={filter}
              filter={filter}
              position={position}
              cards={filtered}
              all={cards}
              busy={busy}
              jump={jump}
            />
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
                      const start = w / 2 + n.side * (bot ? 111 : 88) * Math.cos(angle),
                        sy = h / 2 + (bot ? 111 : 88) * Math.sin(angle)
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
                    {bot && (
                      <span className="bb-owner">
                        <AgentIcon id="codex" size={16} />
                        主控 · Codex
                      </span>
                    )}
                    <strong title={topic?.Title || board.Name}>{topic?.Title || board.Name}</strong>
                    <div>
                      <b>{split.done.length}</b> / {total}
                    </div>
                    <small>{bot ? '子会话已完成' : '已完成'}</small>
                    {bot && !topic?.Deleted && (
                      <button className="bb-enter" disabled={busy} onClick={() => bot.visit()}>
                        进入主对话 <ArrowUpRight size={13} />
                      </button>
                    )}
                  </div>
                  {nodes.map((n) => {
                    const c = n.card
                    return (
                      <div
                        className="wb-node"
                        key={c?.Key ?? n.group}
                        style={{
                          left: n.side === 1 ? w - inset - cardWidth : inset,
                          top: n.y - cardHeight / 2,
                          width: cardWidth,
                          height: cardHeight,
                        }}
                      >
                        <button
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
                                  cardTime(c),
                                ]
                                  .filter(Boolean)
                                  .join(' · ')
                              : undefined
                          }
                        >
                          {c ? (
                            <Preview card={c} mini={mini} worker={!!bot} />
                          ) : (
                            <Stack items={n.stack!} group={n.group} total={split[n.group].length} />
                          )}
                        </button>
                        {c && !bot && (
                          <div className="wb-card-actions">
                            <button disabled={busy} aria-label="取消关联" onClick={() => unlink(c)}>
                              <Unlink size={15} />
                            </button>
                            <button disabled={busy} aria-label="归档" onClick={() => archive(c)}>
                              <Archive size={15} />
                            </button>
                          </div>
                        )}
                      </div>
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
              {topic?.Title || board.Name}　|　共 {total} 个会话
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

type ListProps = Pick<ViewProps, 'cards' | 'position' | 'busy' | 'jump'> & {
  filter: Group | ''
  all: Card[]
}
function BoardList({ filter, cards, all, position, busy, jump }: ListProps) {
  const [query, search] = useState(position.query)
  const [sort, order] = useState(position.sort || (filter === 'wait' ? 'old' : 'recent'))
  const body = useRef<HTMLDivElement>(null)
  const previous = all.find((c) => c.Key === position.anchor)
  const resumed = filter === 'wait' && previous && previous.Group !== 'wait'
  const [toast, show] = useState(false)
  const rows = cards.filter((c) =>
    [c.Title, c.Summary, c.ProjectName, names[c.Agent], c.Phase]
      .join(' ')
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  )
  if (sort === 'recent') rows.sort((a, b) => b.Activity - a.Activity)
  if (sort === 'name') rows.sort((a, b) => a.Title.localeCompare(b.Title, 'zh-CN'))
  useLayoutEffect(() => {
    body.current!.scrollTop = position.scroll
  }, [position])
  useLayoutEffect(() => {
    if (!resumed || previous?.Group !== 'run') return
    show(true)
    const t = setTimeout(() => show(false), 4200)
    return () => clearTimeout(t)
  }, [resumed, previous?.Group])
  const options = [
    { value: 'recent', label: '最近活动' },
    { value: 'name', label: '会话名称' },
  ]
  if (filter === 'wait') options.unshift({ value: 'old', label: '等待最久优先' })
  return (
    <>
      <div className="wb-list">
        <div className="wb-find">
          <label className="wb-search">
            <Search size={16} />
            <input
              value={query}
              placeholder={filter === 'wait' ? '搜索会话或问题' : '搜索会话、项目或 Agent'}
              onChange={(e) => {
                search((position.query = e.target.value))
                body.current!.scrollTop = 0
              }}
            />
          </label>
          <Dropdown
            label="会话排序"
            heading=""
            placement="below"
            prefix={<ArrowDownWideNarrow size={15} />}
            value={sort}
            options={options}
            busy={false}
            select={(v) => {
              order((position.sort = v))
              body.current!.scrollTop = 0
            }}
          />
        </div>
        <div
          className="wb-rows"
          ref={body}
          onScroll={(e) => (position.scroll = e.currentTarget.scrollTop)}
        >
          {rows.length === 0 && (
            <p>
              {query
                ? '没有匹配的会话'
                : filter === 'wait'
                  ? '当前没有等待回复的会话'
                  : '当前分组已清空'}
            </p>
          )}
          {rows.map((c, i) => (
            <button
              key={c.Key}
              className={
                'wb-' +
                c.Group +
                ((resumed ? position.next : position.anchor) === c.Key ? ' wb-next' : '')
              }
              onClick={() => {
                position.next = rows[i + 1]?.Key || rows[i - 1]?.Key || ''
                jump(c)
              }}
              disabled={busy || c.Source === 'unavailable'}
              title={c.ProjectName + ' · ' + c.Title + ' · ' + c.Phase}
            >
              <i>
                <StatusIcon group={c.Group} />
              </i>
              <span>
                <strong>
                  <AvailabilityHint
                    reason={
                      c.Source === 'unavailable' ? c.UnavailableReason || 'record' : undefined
                    }
                  >
                    {c.Title}
                  </AvailabilityHint>
                </strong>
                <span>{c.Summary || c.ProjectName}</span>
              </span>
              <span>
                <AgentIcon id={c.Agent} size={16} />
                {names[c.Agent] ?? c.Agent}
              </span>
              {(!filter || c.Phase !== '等待回复') && (
                <em>
                  <AvailabilityHint reason={c.UnavailableReason}>{c.Phase}</AvailabilityHint>
                </em>
              )}
              <time>{cardTime(c, filter === 'wait')}</time>
              <ArrowUpRight size={16} />
            </button>
          ))}
        </div>
      </div>
      {toast && previous && (
        <div className="wb-toast" role="status">
          <CheckCircle2 size={16} />
          {previous.Title}已继续执行
        </div>
      )}
    </>
  )
}
