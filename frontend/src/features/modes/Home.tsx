import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Bot,
  CircleCheck,
  FolderOpen,
  FolderPlus,
  GitBranch,
  Inbox,
  Plus,
  Search,
  SquarePen,
} from 'lucide-react'
import { ProfileName, SettingsGear } from '../../components/shell/SettingsGear'
import { openAgentSettings } from '../settings/center'
import { connections, getValues } from '../settings/preferences'
import '../../styles/multi.css'
import { WinBar, link } from '../../components/shell/Windows'
import './firstRun.css'

function readConnections() {
  const connected = connections()
  const defaultId = getValues().agent
  const preferred = connected.find((a) => a.id === defaultId) ?? connected[0]
  return { connected, preferred }
}

const openProjects = () => link('thread.html#projects')
const navigation = [
  { icon: SquarePen, label: '新建会话', route: 'modes.html#select' },
  { icon: Search, label: '搜索', route: 'thread.html#search' },
  { icon: Inbox, label: '待处理', route: 'thread.html#inbox' },
  { icon: Bot, label: '我的 Bot', route: 'bot.html' },
]

function HomeSidebar({ connected, preferred }: ReturnType<typeof readConnections>) {
  return (
    <aside>
      <div className="navlist">
        {navigation.map(({ icon: Icon, label, route }, i) => (
          <button key={route} className={i === 0 ? 'active' : ''} onClick={() => link(route)}>
            <Icon />
            {label}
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
        {!!connected.length && <div className="label fr-agent-label">已接入的 Agent</div>}
        {connected.map((agent) => (
          <div key={agent.id} className="fr-sidebar-agent">
            <img alt="" src={agent.icon} width={18} height={18} />
            {agent.name}
            {agent === preferred && <em>默认</em>}
            <i />
          </div>
        ))}
      </div>
      <div className="profile">
        <div className="userpic">
          <i />
        </div>
        <ProfileName />
        <SettingsGear />
      </div>
    </aside>
  )
}

export function Home() {
  const [profile, setProfile] = useState(readConnections)
  useEffect(() => {
    const sync = () => setProfile(readConnections())
    window.addEventListener('argus:agents', sync)
    return () => window.removeEventListener('argus:agents', sync)
  }, [])
  const { connected, preferred } = profile
  const others = connected.filter((a) => a !== preferred)
  const badges = preferred ? [...others.slice(0, 1), preferred, ...others.slice(1, 2)] : []
  return (
    <div className="desk fr-desk">
      <div className="app fr-home">
        <WinBar page="打开项目" />
        <HomeSidebar {...profile} />
        <div className="workspace">
          <div className="topbar">
            <strong>新建会话</strong>
          </div>
          <div className="fr-start">
            <div className="fr-welcome">
              <CircleCheck size={18} />
              {connected.length
                ? '初始化完成，已接入 ' + connected.length + ' 个 Agent'
                : '初始化完成，尚未接入 Agent'}
            </div>
            <div className="fr-open">
              <div className="fr-illustration" aria-hidden="true">
                <div className="fr-ripple" />
                <div className="fr-backfolder" />
                {badges.map((agent, i) => (
                  <div
                    key={agent.id}
                    className={'fr-sheet s' + (3 - badges.length + i) + ' n' + badges.length}
                  >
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
                {preferred && (
                  <>
                    默认使用 <img alt="" src={preferred.icon} width={17} height={17} />
                    {preferred.name}
                  </>
                )}
                <button onClick={() => openAgentSettings()}>
                  {preferred ? '更改' : '接入 Agent'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

createRoot(document.getElementById('root')!).render(<Home />)
