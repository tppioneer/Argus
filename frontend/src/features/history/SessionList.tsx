import {
  ArrowDown,
  ArrowUp,
  Boxes,
  Check,
  ChevronDown,
  Ellipsis,
  Filter,
  Folder,
  GitBranch,
  History,
  MessagesSquare,
  Pin,
  Plus,
  Search,
  X,
} from 'lucide-react'
import { ProjectBadge, Button, CheckMark } from '../../components/ui'
import { catalog } from './workspaces'
import { agents, projects, paths } from './model'
import { Logo, MoveLabel, ThreadActions, type RowProps } from './ThreadActions'
import type { HistoryController } from './useHistory'

type Props = { controller: HistoryController }

function AgentFilter({ controller: c }: Props) {
  const { filter } = c.view
  const open = c.menu === 'filter'
  const options = [
    -1,
    ...agents.map((_, i) => i).filter((i) => i < 3 || c.pool.some((t) => t.a === i)),
  ]
  return (
    <div className="picker" onClick={(e) => e.stopPropagation()}>
      <button
        className={'field ' + (open || filter >= 0 ? 'filtered' : '')}
        aria-expanded={open}
        onClick={() => c.setMenu(open ? null : 'filter')}
      >
        {filter >= 0 ? <Logo a={filter} /> : <Filter />}
        {agents[filter] || '全部 Agent'}
        <ChevronDown />
      </button>
      {open && (
        <div className="pop filterMenu">
          {options.map((a) => (
            <button
              key={a}
              className={a === filter ? 'chosen' : ''}
              onClick={() => c.updateView({ filter: a })}
            >
              {a === -1 ? <Boxes /> : <Logo a={a} />}
              {agents[a] || '全部 Agent'}
              <small>{a === -1 ? c.pool.length : c.pool.filter((t) => t.a === a).length}</small>
              {filter === a ? <Check className="tick" /> : <i />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function ThreadRow({ thread: r, controller: c }: RowProps) {
  const checked = c.selection.includes(r.id)
  const open = c.menu && c.menu !== 'filter' && c.menu.id === r.id && c.menu.kind === 'row'
  return (
    <div
      className={'col row ' + (checked ? 'selected ' : '') + (open ? 'hasMenu' : '')}
      onContextMenu={(e) => c.options(r, e, 'row')}
      data-id={r.id}
    >
      <button
        role="checkbox"
        aria-label={'选择 ' + agents[r.a] + ' ' + r.title}
        aria-checked={checked}
        onClick={() => c.pick(r.id)}
      >
        <CheckMark checked={checked} />
      </button>
      <button
        className="summary"
        onClick={() => (c.selection.length ? c.pick(r.id) : c.preview(r))}
      >
        <b>
          {r.title}
          {r.pin && <Pin size={14} />}
        </b>
        <span>{r.line}</span>
      </button>
      <button
        className="source"
        title={'仅查看 ' + agents[r.a]}
        onClick={() => c.updateView({ filter: r.a })}
      >
        <Logo a={r.a} />
        {agents[r.a]}
      </button>
      <time>{r.date}</time>
      <button title="更多操作" className="dots" onClick={(e) => c.options(r, e, 'row')}>
        <Ellipsis />
      </button>
      <ThreadActions thread={r} controller={c} />
    </div>
  )
}

export function SessionList({ controller: c }: Props) {
  const { project, history, query, filter, reverse } = c.view
  const { rows, selection, navigate } = c
  const checked = !selection.length ? false : rows.length === selection.length ? true : 'mixed'
  return (
    <>
      <div className="hero">
        <ProjectBadge p={catalog.slots[project].icon} hero />
        <div>
          <h1>{projects[project]}</h1>
          <span>
            <Folder />
            {paths[project]}
            <i />
            <GitBranch />
            main
          </span>
        </div>
        <Button className="primary" onClick={() => c.newSession()}>
          <Plus />
          新建会话
        </Button>
      </div>
      <div className="controls">
        <div className="segments">
          <button
            className={!history ? 'current' : ''}
            aria-pressed={!history}
            onClick={() => navigate()}
          >
            <MessagesSquare />
            项目会话<em>{c.recentCount}</em>
          </button>
          <button
            className={history ? 'current' : ''}
            aria-pressed={history}
            onClick={() => navigate(project, true)}
          >
            <History />
            历史会话<em>{c.historyCount}</em>
          </button>
        </div>
        <label className="search">
          <Search />
          <input
            value={query}
            placeholder="搜索会话"
            aria-label="搜索会话"
            onChange={(e) => c.updateView({ query: e.target.value })}
          />
          {query && (
            <button aria-label="清空搜索" onClick={() => c.updateView({ query: '' })}>
              <X />
            </button>
          )}
        </label>
        <AgentFilter controller={c} />
      </div>
      <div className="col header">
        <button
          disabled={!rows.length}
          role="checkbox"
          aria-checked={checked}
          aria-label="全选当前列表"
          onClick={c.selectAll}
        >
          <CheckMark checked={checked} />
        </button>
        <span>会话</span>
        <span>Agent</span>
        <button onClick={() => c.updateView({ reverse: !reverse })}>
          最近对话{reverse ? <ArrowUp /> : <ArrowDown />}
        </button>
      </div>
      <div
        className={'list ' + (rows.length >= 7 ? 'dense ' : '') + (selection.length ? 'pad' : '')}
        ref={c.list}
      >
        {rows.map((r) => (
          <ThreadRow key={r.id} thread={r} controller={c} />
        ))}
        {!rows.length && (
          <div className="none">
            <MessagesSquare />
            {query || filter >= 0 ? '未找到匹配的会话' : '这里还没有会话'}
            <button onClick={() => navigate(project, history)}>清除筛选</button>
          </div>
        )}
      </div>
      {!!selection.length && (
        <div className="selection">
          <span className="counter">{selection.length}</span>个会话已选中
          <button className="cancel" onClick={c.clearSelection}>
            取消选择
          </button>
          <Button className="primary apply" onClick={() => c.move(selection, !history)}>
            <MoveLabel toHistory={!history} />
          </Button>
        </div>
      )}
    </>
  )
}
