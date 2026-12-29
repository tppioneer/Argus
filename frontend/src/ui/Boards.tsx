import { type BotNavigation } from './BotBoard.js'
import type { BotBoardData } from '../client/boards.js'
import { AvailabilityHint } from './AvailabilityHint.js'
import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  Folder,
  Info,
  LayoutDashboard,
  Link2,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react'
import { Dialog } from './Controls.js'
import { AgentIcon } from './Agent.js'
import { names, relative } from '../client/subscriptions.js'
import type { Board, Boards, Candidate, Card } from '../client/boards.js'
import { BoardGallery } from './BoardGallery.js'
import { BoardView, initialPosition } from './BoardView.js'
import './boards.css'

type Edit = 'new' | 'link' | 'manage'
type ArchivePlan = {
  block?: string
  scope: string
  localOption?: boolean
  apply: (local: boolean) => Promise<void>
}
type Options = {
  navigateBot?: (v: BotNavigation) => void
  decisions?: (BotBoardData['Waiting'][number] & { BotID: string })[]
  inbox?: (request?: string) => void
  prepareArchive: (card: Card, board: Board) => Promise<ArchivePlan>
  port: Boards
  enter: () => void
  visit: (c: Card) => Promise<() => void>
  disabled: boolean
}

export function useBoards({
  navigateBot,
  decisions,
  inbox,
  prepareArchive,
  port,
  enter,
  visit,
  disabled,
}: Options) {
  const [review, confirm] = useState<{ plan: ArchivePlan; card: Card; board: Board }>()
  const [boards, setBoards] = useState<Board[]>([])
  // undefined outside 工作台, empty string for the gallery, board ID for detail.
  const [active, show] = useState<string>()
  const gallery = useRef({ scroll: 0, focus: '' })
  const [edit, dialog] = useState<Edit>()
  const [error, warn] = useState('')
  const [cards, setCards] = useState<Card[]>([])
  const [origin, setOrigin] = useState('')
  const [busy, lock] = useState(false)
  const positions = useRef(new Map<string, ReturnType<typeof initialPosition>>())
  const serial = useRef(0)
  const selected = boards.find((b) => b.ID === active)
  const [scope, setScope] = useState<{ id: string; topic: string; data?: BotBoardData }>()
  const forBot = selected?.BotID && scope?.id === selected.ID ? scope : undefined
  const posKey = selected ? selected.ID + (forBot ? '/' + forBot.topic : '') : ''
  if (selected && !positions.current.has(posKey)) positions.current.set(posKey, initialPosition())
  const position = selected ? positions.current.get(posKey) : undefined
  const last = (id: string) => 'argus.board.topic.' + id
  function switchTopic(id: string, topic: string) {
    setCards([])
    setScope({ id, topic })
  }
  useEffect(() => {
    if (active !== '') return
    let disposed = false
    port
      .list()
      .then((list) => {
        if (!disposed) setBoards(list)
      })
      .catch((e) => {
        if (!disposed) warn(String(e))
      })
    return () => {
      disposed = true
      serial.current++
    }
  }, [port, active])
  useEffect(() => {
    if (!selected) return
    let disposed = false,
      timer = 0,
      cursor = ''
    const map = new Map<string, Card>()
    let requested = forBot?.topic || ''
    if (selected.BotID && port.bot) {
      const load = port.bot,
        board = selected
      async function poll() {
        try {
          const data = await load(board.ID, requested)
          if (disposed) return
          requested = data.Current?.ID || ''
          if (requested && localStorage.getItem(last(board.ID)) !== requested)
            localStorage.setItem(last(board.ID), requested)
          setScope({ id: board.ID, topic: requested, data })
          setCards(data.Cards)
          warn('')
        } catch (e) {
          if (!disposed) warn(String(e))
        }
        if (!disposed) timer = window.setTimeout(poll, document.hidden ? 4000 : 850)
      }
      void poll()
      return () => {
        disposed = true
        clearTimeout(timer)
      }
    }
    async function read(b: Board) {
      try {
        const d = await port.read(b, cursor)
        if (disposed) return
        if (d.Revision !== b.Revision) {
          const next = await port.list()
          if (!disposed) setBoards(next)
          return
        }
        if (cursor !== d.Cursor || d.Reset) {
          if (d.Reset) map.clear()
          for (const k of d.Removed ?? []) map.delete(k)
          for (const row of d.Upserts ?? []) map.set(row.Key, row)
          cursor = d.Cursor
          setCards(b.Members.flatMap((k) => map.get(k) ?? []))
        }
      } catch (e) {
        if (!disposed) {
          warn(String(e))
          cursor = ''
          setCards([])
        }
      }
      if (!disposed) timer = window.setTimeout(() => void read(b), document.hidden ? 2500 : 350)
    }
    void read(selected)
    return () => {
      disposed = true
      clearTimeout(timer)
    }
  }, [port, selected, forBot?.topic])
  function leave() {
    serial.current++
    show(undefined)
    setOrigin('')
    dialog(undefined)
    warn('')
    lock(false)
  }
  async function fromBot(bot: string, topic?: string) {
    if (!port.ensure) return
    const ticket = ++serial.current
    const id = await port.ensure(bot)
    const rows = await port.list()
    if (serial.current !== ticket) return
    setBoards(rows)
    open(id, topic)
  }
  function open(id: string, topic?: string) {
    if (id && (id !== active || topic !== undefined))
      switchTopic(id, topic || localStorage.getItem(last(id)) || '')
    if (active !== id) setCards([])
    if (id) {
      gallery.current.focus = id
      if (!positions.current.has(id)) positions.current.set(id, initialPosition())
    }
    serial.current++
    lock(false)
    enter()
    setOrigin('')
    dialog(undefined)
    warn('')
    show(id)
  }
  async function save(b: Board) {
    const next = await port.save(b)
    setBoards((all) =>
      all.some((x) => x.ID === next.ID)
        ? all.map((x) => (x.ID === next.ID ? next : x))
        : [...all, next],
    )
    if (edit === 'link' || edit === 'manage') {
      const pos = positions.current.get(next.ID)
      if (pos && (!next.Members.length || edit === 'link')) Object.assign(pos, initialPosition())
    }
    if (edit === 'new') {
      open(next.ID)
    }
    dialog(undefined)
  }
  async function remove(b: Board) {
    await port.remove(b)
    const rest = boards.filter((x) => x.ID !== b.ID)
    positions.current.delete(b.ID)
    setBoards(rest)
    gallery.current.focus = ''
    open('')
  }
  async function jump(c: Card) {
    if (busy || disabled || !position) return
    const id = ++serial.current
    lock(true)
    warn('')
    try {
      const navigate = await visit(c)
      if (id !== serial.current) return
      position.anchor = c.Key
      navigate()
      setOrigin(c.Key)
    } catch (e) {
      if (serial.current === id) warn(String(e))
    } finally {
      if (serial.current === id) lock(false)
    }
  }
  async function action(fn: () => Promise<void>) {
    if (busy || disabled) return
    lock(true)
    warn('')
    try {
      await fn()
    } catch (e) {
      warn(e instanceof Error ? e.message : String(e))
    } finally {
      lock(false)
    }
  }
  function without(b: Board, c: Card) {
    return { ...b, Members: b.Members.filter((k) => k !== c.Key) }
  }
  function requestArchive(card: Card) {
    if (!selected) return
    void action(async () => {
      if (card.Source === 'unavailable') throw Error('会话暂不可用，仍可单独取消关联')
      const serialAtStart = serial.current
      const plan = await prepareArchive(card, selected)
      if (serialAtStart !== serial.current) return
      confirm({ plan, card, board: selected })
    })
  }
  function finish(local: boolean) {
    if (!review) return
    void action(async () => {
      const { board, plan, card } = review
      confirm(undefined)
      await plan.apply(local)
      setBoards((all) =>
        all.map((b) =>
          b.ID === board.ID ? { ...without(board, card), Revision: board.Revision + 1 } : b,
        ),
      )
    })
  }
  const board = !origin ? selected : undefined
  const page =
    active !== undefined && !origin
      ? { id: active, name: board?.Name, back: () => open('') }
      : undefined
  const rail = (
    <button
      title="工作台"
      aria-label="工作台"
      className={'board-rail' + (page ? ' active' : '')}
      aria-current={page ? 'page' : undefined}
      disabled={disabled || busy}
      onClick={() => open('')}
    >
      <LayoutDashboard size={17} />
      <span>工作台</span>
    </button>
  )
  return {
    rail,
    fromBot,
    receipt: !!origin && cards.some((c) => c.Key === origin && c.Phase === '等待回执'),
    page,
    leave,
    // Preserve the actual board and its viewport across sidebar/search navigation.
    leaveForThread: () => {
      if (!selected) return leave()
      serial.current++
      lock(false)
      setOrigin('sidebar')
    },
    modal:
      edit === 'manage' && selected?.BotID ? (
        <Dialog title="管理台面" busy={busy} close={() => dialog(undefined)}>
          <section className="topic-confirm">
            <strong>
              {selected.Name} · {selected.ProjectName}
            </strong>
            <p>
              主控派发的子会话自动加入。删除台面后停止关联，Bot、任务和原会话均保留。可从「我的
              Bot」重新创建。
            </p>
            <footer>
              <button disabled={busy} onClick={() => dialog(undefined)}>
                取消
              </button>
              <button
                className="danger"
                disabled={busy}
                onClick={() => void action(() => remove(selected))}
              >
                删除台面
              </button>
            </footer>
          </section>
        </Dialog>
      ) : review ? (
        <Dialog title="归档会话" close={() => confirm(undefined)} busy={busy}>
          <div className="board-archive">
            <p>
              {review.plan.scope}「{review.card.Title}」。归档成功后同时解除与「{review.board.Name}
              」的关联，可从「归档与回收」恢复会话。保留历史、文件和工作树。
            </p>
            {boards.some(
              (b) => b.ID !== review.board.ID && b.Members.includes(review.card.Key),
            ) && <p>其他台面仍保留关联，但归档期间无法打开该会话。</p>}
            {review.plan.block && <p role="alert">{review.plan.block}。仍可单独取消关联。</p>}
            <footer className="session-actions">
              <button disabled={busy} onClick={() => confirm(undefined)}>
                取消
              </button>
              {review.plan.localOption && (
                <button disabled={busy || !!review.plan.block} onClick={() => finish(true)}>
                  仅在 Argus 归档
                </button>
              )}
              <button
                className="primary"
                disabled={busy || !!review.plan.block}
                onClick={() => finish(false)}
              >
                {review.plan.localOption ? '同步归档' : '确认归档'}
              </button>
            </footer>
          </div>
        </Dialog>
      ) : (
        edit && (
          <BoardEdit
            mode={edit}
            cards={cards}
            current={selected}
            port={port}
            boards={boards}
            close={() => dialog(undefined)}
            save={save}
            remove={remove}
          />
        )
      ),
    back: origin && selected && (
      <button className="wb-back" disabled={disabled} onClick={() => open(selected.ID)}>
        <ArrowLeft size={15} />
        {position?.filter === 'wait' ? '返回待回复列表' : '返回台面'}
      </button>
    ),
    body:
      active === '' ? (
        <BoardGallery
          boards={boards}
          port={port}
          position={gallery.current}
          disabled={disabled}
          error={error}
          open={open}
          create={() => dialog('new')}
        />
      ) : (
        board &&
        position && (
          <main className="wb-page">
            {error && (
              <button role="alert" className="wb-error" onClick={() => warn('')}>
                {error}
                <X size={15} />
              </button>
            )}
            {(!board.BotID || forBot?.data) && (
              <BoardView
                key={posKey}
                bot={
                  board.BotID && forBot?.data
                    ? {
                        data: {
                          ...forBot.data,
                          Waiting: [
                            ...forBot.data.Waiting,
                            ...(decisions || []).filter((item) => item.BotID === board.BotID),
                          ],
                        },
                        select: (t) => switchTopic(board.ID, t),
                        visit: (history = false) =>
                          navigateBot?.({
                            bot: board.BotID!,
                            topic: forBot.data?.Current?.Deleted ? '' : forBot.topic,
                            history,
                          }),
                        inbox: (request) => inbox?.(request),
                      }
                    : undefined
                }
                board={board.BotID ? { ...board, Members: cards.map((c) => c.Key) } : board}
                cards={cards}
                position={position}
                jump={jump}
                unlink={(c) => void action(() => save(without(board, c)))}
                archive={requestArchive}
                edit={dialog}
                busy={busy || disabled}
                save={(b) => {
                  lock(true)
                  save(b)
                    .catch((e) => warn(String(e)))
                    .finally(() => lock(false))
                }}
              />
            )}
          </main>
        )
      ),
  }
}

type EditProps = {
  cards: Card[]
  mode: Edit
  current?: Board
  port: Boards
  boards: Board[]
  close: () => void
  save: (b: Board) => Promise<void>
  remove: (b: Board) => Promise<void>
}
function BoardEdit({ cards, mode, current, port, boards, close, save, remove }: EditProps) {
  const [b] = useState<Board>(() =>
    mode === 'new' || !current
      ? { ID: '', Name: '', View: 'auto', Members: [], Revision: 0 }
      : current,
  )
  const [name, setName] = useState(b.Name)
  const [busy, lock] = useState(false)
  const [error, warn] = useState('')
  const [query, search] = useState('')
  const [all, more] = useState(false)
  const [deleting, ask] = useState(false)
  const [rows, setRows] = useState<Candidate[]>()
  const [checked, check] = useState(new Set(b.Members))
  const [collapsed, fold] = useState(new Set<string>())
  const link = mode === 'link',
    manage = mode === 'manage'
  useEffect(() => {
    if (mode === 'new') return
    let active = true
    port
      .candidates()
      .then((values) => {
        if (active) setRows(values)
      })
      .catch((e) => {
        if (active) warn(String(e))
      })
    return () => {
      active = false
    }
  }, [port, mode])
  const existing = new Set(b.Members)
  const selected = [...checked].filter((x) => !existing.has(x)).length
  const removed = manage ? b.Members.length - checked.size : 0
  const title = deleting
    ? '删除「' + b.Name + '」？'
    : link
      ? '关联会话'
      : manage
        ? '管理台面'
        : '新建台面'
  const Icon = deleting ? Trash2 : link ? Link2 : manage ? SlidersHorizontal : LayoutDashboard
  const sorted = [...(rows ?? [])].sort((a, b) => b.Activity - a.Activity)
  const groups = new Map<string, Candidate[]>()
  const members = sorted.filter((r) => existing.has(r.Key))
  if (manage && rows) {
    const known = new Set(members.map((c) => c.Key))
    for (const key of b.Members)
      if (!known.has(key))
        members.push({
          Key: key,
          Project: '',
          Title: '会话暂不可用',
          Agent: '',
          ProjectName: '',
          Activity: 0,
          Session: '',
          Index: '',
        })
  }
  if (link)
    for (const c of sorted) {
      if (
        existing.has(c.Key) ||
        ![c.ProjectName, c.Title, names[c.Agent] ?? c.Agent]
          .join(' ')
          .toLowerCase()
          .includes(query.trim().toLowerCase())
      )
        continue
      if (!groups.has(c.Project)) groups.set(c.Project, [])
      groups.get(c.Project)!.push(c)
    }
  function toggle(set: Set<string>, key: string) {
    const result = new Set(set)
    if (set.has(key)) result.delete(key)
    else result.add(key)
    return result
  }
  function row(c: Candidate) {
    const other = boards.find((x) => x.ID !== b.ID && x.Members.includes(c.Key))
    return (
      <label key={c.Key} className="wb-option">
        <input
          type="checkbox"
          aria-label={c.Title}
          checked={checked.has(c.Key)}
          onChange={() => check(toggle(checked, c.Key))}
        />
        <strong title={c.Title}>
          <AvailabilityHint
            reason={
              !c.Project
                ? cards.find((x) => x.Key === c.Key)?.UnavailableReason || 'record'
                : undefined
            }
          >
            {c.Title}
          </AvailabilityHint>
        </strong>
        {other && <small title={other.Name}>已在{other.Name}</small>}
        <span>
          <AgentIcon id={c.Agent} size={16} />
          {names[c.Agent] ?? c.Agent}
        </span>
        <time>{relative(c.Activity)}</time>
      </label>
    )
  }
  async function submit() {
    if (busy) return
    lock(true)
    try {
      if (deleting) await remove(b)
      else await save({ ...b, Name: name.trim(), Members: [...checked] })
    } catch (e) {
      warn(String(e))
      lock(false)
    }
  }
  return (
    <Dialog title={title} custom busy={busy} close={close}>
      <form
        className={'wb-edit ' + (deleting || mode === 'new' ? 'small' : '')}
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <div className="wb-edit-title">
          <i>
            <Icon size={21} />
          </i>
          <div>
            <h2>{title}</h2>
            {link && <p>会话会保留在原项目中，也可以同时关联到多个台面。</p>}
          </div>
          <button type="button" disabled={busy} aria-label="关闭" onClick={close}>
            <X size={17} />
          </button>
        </div>
        {deleting ? (
          <p>仅删除台面及其关联。原会话和其他台面保留，正在执行的任务会继续运行。</p>
        ) : (
          <>
            {!link && (
              <label className="wb-name">
                台面名称
                <input
                  data-initial-focus
                  maxLength={40}
                  placeholder="输入台面名称"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
            )}
            {link && (
              <label className="wb-search">
                <Search size={17} />
                <input
                  data-initial-focus
                  placeholder="搜索会话名称、项目或 Agent"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
              </label>
            )}
            {mode !== 'new' && (
              <div className="wb-options">
                {!rows ? (
                  '读取中…'
                ) : link ? (
                  groups.size ? (
                    [...groups].map(([id, list]) => (
                      <div key={id}>
                        <button
                          className="wb-section"
                          type="button"
                          onClick={() => fold(toggle(collapsed, id))}
                          aria-expanded={!collapsed.has(id)}
                        >
                          {collapsed.has(id) ? (
                            <ChevronRight size={14} />
                          ) : (
                            <ChevronDown size={14} />
                          )}
                          <Folder size={15} />
                          {list[0]?.ProjectName}
                          <span>最近活动</span>
                        </button>
                        {!collapsed.has(id) && list.map(row)}
                      </div>
                    ))
                  ) : (
                    <p>没有可关联的会话</p>
                  )
                ) : (
                  <>
                    <div className="wb-section">
                      关联会话 · {b.Members.length}
                      <span>取消勾选即可解除关联</span>
                    </div>
                    {members.slice(0, all ? undefined : 6).map(row)}
                    {members.length > 6 && (
                      <button className="wb-more" type="button" onClick={() => more(!all)}>
                        {all ? '收起' : '查看其余 ' + (members.length - 6) + ' 个会话'}
                        <ChevronDown size={14} />
                      </button>
                    )}
                  </>
                )}
              </div>
            )}
            {manage && (
              <div className="wb-info">
                <Info size={15} />
                解除关联仅影响当前台面，原会话和其他台面均保留。
              </div>
            )}
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <footer>
          {manage && !deleting && (
            <button type="button" disabled={busy} className="wb-danger" onClick={() => ask(true)}>
              <Trash2 size={15} />
              删除台面
            </button>
          )}
          {link && (
            <span>
              已选 <b>{selected}</b> 个会话
            </span>
          )}
          <button
            type="button"
            className="wb-btn"
            disabled={busy}
            onClick={() => (deleting ? ask(false) : close())}
          >
            取消
          </button>
          <button
            className={deleting ? 'wb-btn red' : 'wb-btn blue'}
            disabled={
              busy || (!deleting && (!name.trim() || (link && !selected) || (manage && !rows)))
            }
          >
            {deleting
              ? '删除'
              : link
                ? '确认关联'
                : manage
                  ? removed
                    ? '确认解除 ' + removed + ' 个关联'
                    : '保存更改'
                  : '创建台面'}
          </button>
        </footer>
      </form>
    </Dialog>
  )
}
