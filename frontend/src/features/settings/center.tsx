import { useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  SlidersHorizontal,
  Bell,
  Boxes,
  FolderClosed,
  ShieldCheck,
  UserRound,
  Info,
  Search,
  X,
  Pencil,
  RotateCcw,
  type LucideIcon,
} from 'lucide-react'
import { defaults, getValues, managedPreview, saveValues, type Values } from './preferences'
import { General, Alerts, Projects, Policy, About, Identity } from './panes'
import { AgentSettings, loadAgentDraft, commitAgentDraft, type AgentTab } from './AgentSettings'
import './center.css'
import './sections.css'

type Category = 'general' | 'alerts' | 'agents' | 'projects' | 'security' | 'about' | 'identity'
type Nav = {
  id: Category
  title: string
  icon: LucideIcon
  search: string
  reset: (keyof Values)[]
}
const items: Nav[] = [
  {
    id: 'general',
    title: '常规',
    icon: SlidersHorizontal,
    search:
      '外观 主题 浅色 深色 跟随系统 窗口 启动 托盘 关闭 退出 默认打开方式 打开工具 网址 网页链接 浏览器 谷歌 http https Markdown 文档 文件 .md 编辑器 chrome vscode vs code visual studio code',
    reset: ['theme', 'startup', 'close', 'webTool', 'mdTool'],
  },
  {
    id: 'alerts',
    title: '通知与专注',
    icon: Bell,
    search: '提醒 消息 打扰 专注 工作间隙 摘要 后台 并发 批量 受阻',
    reset: ['focus', 'finish', 'fold'],
  },
  {
    id: 'agents',
    title: 'Agent 与模型',
    icon: Boxes,
    search:
      '自动轮询 轮询池 模型池 限流 429 分配 调度 接入 默认 智能体 codex deepseek zcode claude 模型目录 添加模型 服务商 重新检测 断开 历史会话 同步 索引',
    reset: ['agent', 'route'],
  },
  {
    id: 'projects',
    title: '项目与会话',
    icon: FolderClosed,
    search: '历史 折叠 分支 worktree 隔离 工作区 模式 并行对比 团队协作 导入',
    reset: ['mode', 'history', 'worktree'],
  },
  {
    id: 'security',
    title: '安全护栏',
    icon: ShieldCheck,
    search: '企业 安全 组织管理 隐私 仓库 白名单 内部模型 外部模型 权限',
    reset: [],
  },
  { id: 'about', title: '关于 Argus', icon: Info, search: '版本 信息 本地 演示', reset: [] },
  {
    id: 'identity',
    title: '个人资料',
    icon: UserRound,
    search: '显示名称 昵称 用户名 账户',
    reset: [],
  },
]

export function Center({ close, entry }: { close: () => void; entry?: AgentTab }) {
  const [first] = useState(loadAgentDraft)
  const [draft, update] = useState(first)
  const [tab, setTab] = useState<AgentTab>(entry ?? 'access')
  const [selected, setSelected] = useState('')
  const [error, fail] = useState('')
  const changed = draft !== first
  function inspect(id: string) {
    setSelected(id)
    body.current?.scrollTo(0, 0)
  }
  function switchTab(id: AgentTab) {
    setTab(id)
    inspect('')
  }
  const [initial] = useState(getValues)
  const [v, set] = useState(initial)
  const [active, select] = useState<Category>(entry ? 'agents' : 'general')
  const [query, search] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const filter = useRef<HTMLInputElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const [system, isDark] = useState(() => matchMedia('(prefers-color-scheme: dark)').matches)
  const dark = v.theme === 'dark' || (v.theme === 'auto' && system)
  const needle = query.trim().toLowerCase()
  const visible = items.filter(
    (item) =>
      (item.id !== 'security' || managedPreview()) &&
      (item.title + ' ' + item.search).toLowerCase().includes(needle),
  )
  const page = items.find((item) => item.id === active)!
  const change = (patch: Partial<Values>) => set((prev) => ({ ...prev, ...patch }))
  function navigate(to: Category) {
    if (to === 'agents') {
      const target = /轮询池|模型池|限流|429/.test(needle)
        ? 'pool'
        : /添加模型|服务商|模型目录/.test(needle)
          ? 'models'
          : 'access'
      switchTab(target)
      if (/历史|同步|索引/.test(needle) && draft.profile.connected.includes('codex'))
        inspect('codex')
    }
    select(to)
    search('')
    body.current?.scrollTo(0, 0)
  }
  function reset() {
    const d = { ...defaults, agent: draft.profile.connected[0] ?? '' }
    if (active === 'agents')
      update({ ...draft, profile: { ...draft.profile, defaultId: d.agent || null } })
    change(Object.fromEntries(page.reset.map((k) => [k, d[k]])))
  }
  useLayoutEffect(() => {
    const popup = dialog.current!
    popup.showModal()
    popup.focus({ preventScroll: true })
    const media = matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => isDark(media.matches)
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])
  function dismissLayer(e: KeyboardEvent) {
    e.stopPropagation()
    if (e.nativeEvent.isComposing || e.key !== 'Escape') return
    if (query) {
      e.preventDefault()
      search('')
      return
    }
    if (active === 'agents' && selected && !dialog.current?.querySelector('dialog[open]')) {
      e.preventDefault()
      inspect('')
    }
  }
  const shared = { v, change }
  const panes: Record<Category, ReactNode> = {
    general: <General {...shared} />,
    alerts: <Alerts {...shared} />,
    agents: (
      <AgentSettings
        {...shared}
        value={draft}
        update={update}
        {...{ tab, switchTab, selected, inspect }}
      />
    ),
    projects: <Projects {...shared} />,
    security: <Policy />,
    about: <About />,
    identity: <Identity {...shared} />,
  }
  return (
    <dialog
      className="ag-prefs"
      data-argus-theme={dark ? 'dark' : 'light'}
      ref={dialog}
      aria-label="设置"
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onKeyDown={dismissLayer}
      onClick={(e) => {
        if (e.target === dialog.current) close()
      }}
    >
      <div className="ap-layout">
        <div className="ap-side">
          <div className="ap-heading">设置</div>
          <label className="ap-filter">
            <Search size={16} />
            <input
              ref={filter}
              value={query}
              onChange={(e) => search(e.target.value)}
              placeholder="搜索设置"
              aria-label="搜索设置"
              type="search"
            />
            {query && (
              <button
                aria-label="清空搜索"
                onClick={() => {
                  search('')
                  filter.current?.focus()
                }}
              >
                <X size={15} />
              </button>
            )}
          </label>
          <nav aria-label="设置分类">
            {visible.map(({ id, icon: Icon, title }) =>
              id === 'identity' && !needle ? null : (
                <div key={id}>
                  {id === 'about' && !needle && <div className="ap-rule" />}
                  <button
                    className="ap-nav"
                    aria-current={id === active ? 'page' : undefined}
                    onClick={() => navigate(id)}
                  >
                    <Icon size={18} />
                    {title}
                  </button>
                </div>
              ),
            )}
            {visible.length === 0 && <p className="ap-nomatch">未找到相关设置</p>}
          </nav>
          <button
            className="ap-person"
            onClick={() => navigate('identity')}
            aria-label="编辑个人资料"
            aria-current={active === 'identity' ? 'page' : undefined}
          >
            <span className="ap-avatar" />
            <span>
              <b>{v.name.trim() || initial.name}</b>
              <small>本地用户</small>
            </span>
            <Pencil size={15} />
          </button>
        </div>
        <div className="ap-main">
          <div className="ap-header sheetHead">
            <h2>{page.title}</h2>
            <button aria-label="关闭设置" onClick={close}>
              <X size={19} />
            </button>
          </div>
          <div className="ap-body" ref={body} key={active}>
            {panes[active]}
          </div>
          <div className="ap-actions">
            {error ? (
              <span role="alert" className="as-error">
                {error}
              </span>
            ) : (
              page.reset.length > 0 &&
              (active !== 'agents' || (tab === 'access' && !selected)) && (
                <button className="ap-reset" onClick={reset}>
                  <RotateCcw size={15} />
                  {active === 'agents' ? '重置新会话默认值' : '恢复本页默认值'}
                </button>
              )
            )}
            <span />
            <button className="ap-btn" onClick={close}>
              取消
            </button>
            <button
              className="ap-btn ap-primary"
              onClick={() => {
                try {
                  if (changed) commitAgentDraft(first, draft)
                  saveValues(v, initial)
                  if (changed || initial.route !== v.route)
                    window.dispatchEvent(new Event('argus:agents'))
                  close()
                } catch {
                  fail('无法保存到本机，请检查可用空间。')
                }
              }}
            >
              完成
            </button>
          </div>
        </div>
      </div>
    </dialog>
  )
}

export function openSettings() {
  mountSettings()
}
export function openAgentSettings(entry: AgentTab = 'access') {
  mountSettings(entry)
}
function mountSettings(entry?: AgentTab) {
  if (document.querySelector('.ap-container')) return
  const host = document.createElement('div')
  host.className = 'ap-container'
  document.body.appendChild(host)
  const trigger = document.activeElement
  const root = createRoot(host)
  const dismiss = () => {
    host.querySelector('dialog')?.close()
    root.unmount()
    host.remove()
    if (trigger instanceof HTMLElement && trigger.isConnected)
      trigger.focus({ preventScroll: true })
  }
  root.render(<Center close={dismiss} entry={entry} />)
}
