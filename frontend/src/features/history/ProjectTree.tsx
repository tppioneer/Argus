import {
  Archive,
  Bot,
  Boxes,
  ChevronDown,
  ChevronRight,
  ChevronsUpDown,
  Ellipsis,
  History,
  Inbox,
  Pin,
  Plus,
  RotateCcw,
  Search,
  Settings,
  SquarePen,
} from 'lucide-react'
import { ProjectBadge } from '../../components/ui'
import { agents, projects, byRecency } from './model'
import { Logo, ThreadActions, type RowProps } from './ThreadActions'
import { go, type HistoryController } from './useHistory'

function SidebarThread({ thread: t, controller: c }: RowProps) {
  return (
    <div
      className={'sub ' + (c.detail === t.id ? 'selected' : '')}
      onContextMenu={(e) => c.options(t, e, 'sidebar')}
    >
      <button
        title={agents[t.a] + ' · ' + t.title + ' · ' + t.branch}
        onClick={() => c.preview(t, true)}
      >
        <Logo a={t.a} />
        <span>{t.title}</span>
        {t.pin && <Pin size={13} />}
      </button>
      <button
        className="submore"
        aria-label={'操作 ' + t.title}
        onClick={(e) => c.options(t, e, 'sidebar')}
      >
        <Ellipsis />
      </button>
      <ThreadActions thread={t} controller={c} sidebar />
    </div>
  )
}

function ProjectSection({
  controller: c,
  index,
}: {
  controller: HistoryController
  index: number
}) {
  const { view, expanded, setExpanded } = c
  const name = projects[index]
  const selected = view.project === index
  const show = selected && c.showPast
  const items = c.visible
    .filter((i) => i.p === index && (!selected || view.filter < 0 || i.a === view.filter))
    .sort(byRecency(selected && view.reverse))
  const past = items.filter((i) => i.hist),
    live = items.filter((i) => !i.hist)
  const render = (thread: RowProps['thread']) => (
    <SidebarThread key={thread.id} thread={thread} controller={c} />
  )
  return (
    <section>
      <div className={'proj ' + (selected ? 'selected' : '')}>
        <button
          className="exp"
          aria-label={'展开或折叠 ' + name}
          aria-expanded={expanded[index]}
          onClick={() => setExpanded(expanded.map((x, j) => (index === j ? !x : x)))}
        >
          {expanded[index] ? <ChevronDown /> : <ChevronRight />}
        </button>
        <button className="name" onClick={() => c.navigate(index)}>
          <ProjectBadge p={index} />
          {name}
        </button>
        <button
          className="write"
          title={'在 ' + name + ' 新建会话'}
          onClick={() => c.newSession(index)}
        >
          <SquarePen />
        </button>
      </div>
      {expanded[index] && (
        <div className="branch">
          {live.map(render)}
          {!!past.length && (
            <div className={'treeHist ' + (selected && view.history ? 'viewing' : '')}>
              <button
                className="exp"
                aria-label={'展开或折叠历史 ' + name}
                aria-expanded={show}
                onClick={() => {
                  if (!selected) c.navigate(index)
                  c.setShowPast(!show)
                }}
              >
                {show ? <ChevronDown /> : <ChevronRight />}
              </button>
              <button className="his" onClick={() => c.navigate(index, true)}>
                <History />
                历史会话<em>{past.length}</em>
              </button>
            </div>
          )}
          {show && (
            <div className="past">
              {past.slice(0, 3).map(render)}
              {past.length > 3 && (
                <button
                  className="more"
                  onClick={() => {
                    c.updateView({ history: true, query: '' })
                    c.closePreview()
                  }}
                >
                  查看全部 {past.length} 个<ChevronRight />
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  )
}

export function ProjectTree({ controller: c }: { controller: HistoryController }) {
  return (
    <aside>
      <div className="nav">
        <button onClick={() => c.newSession()}>
          <SquarePen />
          新建会话<kbd>Ctrl N</kbd>
        </button>
        <button onClick={() => go('thread.html#search')}>
          <Search />
          搜索<kbd>Ctrl K</kbd>
        </button>
        <button onClick={() => go('thread.html#inbox')}>
          <Inbox />
          待处理<em className="queueCount">2</em>
        </button>
        <button onClick={() => go('bot.html')}>
          <Bot />
          我的 Bot
        </button>
        <button onClick={() => go('modes.html#center')}>
          <Boxes />
          Agent 中心
        </button>
      </div>
      <div className="projects">
        <span>项目</span>
        <button className="manage" title="打开项目管理" onClick={() => go('thread.html#projects')}>
          <Plus />
        </button>
        <button
          title="展开或折叠所有项目"
          onClick={() => c.setExpanded(c.expanded.map(() => !c.expanded.some(Boolean)))}
        >
          <ChevronsUpDown />
        </button>
      </div>
      <div className="tree">
        {projects.map((name, index) => (
          <ProjectSection key={name} index={index} controller={c} />
        ))}
      </div>
      <button className="archive" onClick={() => go('space.html#open')}>
        <Archive />
        已归档
      </button>
      <footer>
        <div className="avatar"></div>Alex Chen
        <button title="重置演示" className="reset" onClick={c.reset}>
          <RotateCcw />
        </button>
        <button title="设置" onClick={() => go('thread.html#options')}>
          <Settings />
        </button>
      </footer>
    </aside>
  )
}
