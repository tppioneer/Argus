import { useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Bot,
  Boxes,
  CircleCheck,
  FolderOpen,
  FolderPlus,
  GitBranch,
  Inbox,
  Plus,
  Search,
  Settings,
  SlidersHorizontal,
  SquarePen,
} from 'lucide-react'
import openai from '@lobehub/icons-static-svg/icons/openai.svg'
import zai from '@lobehub/icons-static-svg/icons/zai.svg'
import deepseek from '@lobehub/icons-static-svg/icons/deepseek-color.svg'
import '../../styles/multi.css'
import { WinBar, link } from '../../components/shell/Windows'
import './firstRun.css'

// Screen 06 is a stable snapshot of onboarding with three connected agents.
const connected = [
  { name: 'Codex', icon: openai },
  { name: 'ZCode', icon: zai },
  { name: 'DeepSeek Harness', icon: deepseek },
]
const [preferred, left, right] = connected
const manageAgents = () => link('modes.html#center')
const openProjects = () => link('thread.html#projects')
const navigation = [
  { icon: SquarePen, label: '新建会话', route: 'modes.html#select', shortcut: 'N' },
  { icon: Search, label: '搜索', route: 'thread.html#search', shortcut: 'K' },
  { icon: Inbox, label: '待处理', route: 'thread.html#inbox' },
  { icon: Bot, label: '我的 Bot', route: 'bot.html' },
  { icon: Boxes, label: 'Agent 中心', route: 'modes.html#center' },
]

function HomeSidebar() {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (!event.ctrlKey || event.altKey || event.shiftKey || event.repeat || event.isComposing)
        return
      const item = navigation.find((entry) => entry.shortcut === event.key.toUpperCase())
      if (!item) return
      event.preventDefault()
      link(item.route)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  return (
    <aside>
      <div className="navlist">
        {navigation.map(({ icon: Icon, label, route, shortcut }, i) => (
          <button key={route} className={i === 0 ? 'active' : ''} onClick={() => link(route)}>
            <Icon />
            {label}
            {shortcut && <kbd>Ctrl {shortcut}</kbd>}
          </button>
        ))}
      </div>
      <div className="tree">
        <div className="label">
          项目
          <span />
          <button aria-label="添加项目" onClick={openProjects}>
            <Plus size={16} />
          </button>
        </div>
        <button className="fr-folder-entry" onClick={openProjects}>
          <FolderPlus size={16} />
          添加项目
        </button>
        <div className="label fr-agent-label">
          已接入的 Agent
          <span />
          <button aria-label="管理 Agent" onClick={manageAgents}>
            <SlidersHorizontal size={15} />
          </button>
        </div>
        {connected.map((agent) => (
          <button key={agent.name} className="fr-sidebar-agent" onClick={manageAgents}>
            <img alt="" src={agent.icon} width={18} height={18} />
            {agent.name}
            {agent === preferred && <em>默认</em>}
            <i />
          </button>
        ))}
      </div>
      <div className="profile">
        <div className="userpic">
          <i />
        </div>
        <strong>Alex Chen</strong>
        <button aria-label="设置" onClick={() => link('thread.html#options')}>
          <Settings size={18} />
        </button>
      </div>
    </aside>
  )
}

export function Home() {
  return (
    <div className="desk fr-desk">
      <div className="app fr-home">
        <WinBar page="打开项目" />
        <HomeSidebar />
        <div className="workspace">
          <div className="topbar">
            <strong>新建会话</strong>
            <div className="push" />
            <button onClick={manageAgents}>
              <Boxes size={16} />
              管理 Agent
            </button>
          </div>
          <div className="fr-start">
            <div className="fr-welcome">
              <CircleCheck size={18} />
              初始化完成，已{connected.length ? '接入' : '检测到'} {connected.length} 个 Agent
            </div>
            <div className="fr-open">
              <div className="fr-illustration" aria-hidden="true">
                <div className="fr-ripple" />
                <div className="fr-backfolder" />
                {[left, preferred, right].map((agent, i) => (
                  <div key={agent.name} className={'fr-sheet s' + i + ' n3'}>
                    <img alt="" src={agent.icon} width={32} height={32} />
                  </div>
                ))}
                <div className="fr-frontfolder">
                  <GitBranch size={32} />
                </div>
              </div>
              <h1>打开第一个项目</h1>
              <p>选择本地项目文件夹，开始你的第一个会话。</p>
              <button className="primary fr-cta" onClick={openProjects}>
                <FolderOpen size={18} />
                打开本地项目
              </button>
              <div className="fr-choice">
                默认使用 <img alt="" src={preferred.icon} width={17} height={17} />
                {preferred.name}
                <button onClick={manageAgents}>更改</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

createRoot(document.getElementById('root')!).render(<Home />)
