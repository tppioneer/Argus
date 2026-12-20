import {
  Activity,
  ArrowLeft,
  Bot,
  Boxes,
  Check,
  ChevronDown,
  ChevronRight,
  GitBranch,
  Inbox,
  Layers,
  Moon,
  PanelLeft,
  PauseCircle,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  SquarePen,
  Sun,
} from 'lucide-react'
import { useState } from 'react'
import { Heading as WinHeading, HistoryRow, Profile, link } from '../../components/shell/Windows'
import { robot, openai, claude, deep, opencode } from './fixtures'
import { proj, logo, pad } from './marks'
import type { Home, Panel } from './queue'
type TitleProps = {
  home: Home
  setHome: () => void
  menu: string
  toggle: (menu: string) => void
  policy: boolean
  setPolicy: (value: boolean) => void
  inject: () => void
  simulateStall: () => void
  changePlan: () => void
  reset: () => void
  go: () => void
  compare: () => void
}
export function TitleBar({
  home,
  setHome,
  menu,
  toggle,
  policy,
  setPolicy,
  inject,
  simulateStall,
  changePlan,
  reset,
  go,
  compare,
}: TitleProps) {
  return (
    <div className="topbar main-top">
      {home ? (
        <>
          <button className="back mini" onClick={setHome}>
            <ArrowLeft size={16} />
            回到审查
          </button>
          <i />
          {logo(robot, 28)}
          <strong>小汐</strong>
          <span className="muted">宿主</span>
          {logo(openai, 15)}
          <span style={{ color: '#273c59' }}>Codex</span>
          <i />
          <span className="muted">{home === 'mr' ? '待审 MR' : '客户门户与订单问题'}</span>
        </>
      ) : (
        <>
          <span className="top-name">{proj('Atlas Docs')}</span>
          <ChevronRight size={15} />
          <strong>修复邀请链接过期判断</strong>
          <i />
          <span className="branch">
            <GitBranch size={15} />
            fix/invite-expiry
          </span>
        </>
      )}
      {pad}
      <div className="popover">
        <button
          className={'focus-btn ' + (policy ? '' : 'off')}
          onClick={() => toggle(menu === 'focus' ? '' : 'focus')}
        >
          {policy ? <Moon size={15} /> : <Sun size={15} />}
          {policy ? '专注中' : '随时查看'}
          <ChevronDown size={13} />
        </button>
        {menu === 'focus' && (
          <div className="drop">
            <h4>后台提醒</h4>
            {(
              [
                [true, '在工作间隙提示', '标记文件已查看或发送后再提示'],
                [false, '随时显示摘要', '持续显示需要你决定的事项'],
              ] as const
            ).map(([k, t, s]) => (
              <button
                key={t}
                onClick={() => {
                  setPolicy(k)
                  toggle('')
                }}
              >
                <div>
                  <b>{t}</b>
                  <small>{s}</small>
                </div>
                {policy === k && <Check size={17} />}
              </button>
            ))}
            <p>全部停滞时只提示一次。审批始终需要你明确确认。</p>
          </div>
        )}
      </div>
      <div className="popover">
        <button className="demo" onClick={() => toggle(menu === 'demo' ? '' : 'demo')}>
          <Play size={13} />
          演示场景
          <ChevronDown size={13} />
        </button>
        {menu === 'demo' && (
          <div className="drop demos">
            <h4>离线演示</h4>
            <button onClick={inject}>
              <Activity size={16} />
              模拟后台任务完成
            </button>
            <button onClick={simulateStall}>
              <PauseCircle size={16} />
              模拟整批等待决定
            </button>
            <button onClick={changePlan}>
              <RefreshCw size={16} />
              模拟审批前方案更新
            </button>
            <button onClick={go}>
              <Bot size={16} />
              查看 8 项后台任务
            </button>
            <button onClick={compare}>
              <Layers size={16} />
              查看 MR 检视
            </button>
            <button onClick={() => location.assign('argus-bot.html')}>
              <Bot size={16} />
              打开 Bot 对话
            </button>
            <button onClick={reset}>
              <RotateCcw size={16} />
              重置全部演示
            </button>
            <p>用“标记已查看”进入工作间隙，按 Esc 回到原处。所有操作均使用示例数据。</p>
          </div>
        )}
      </div>
    </div>
  )
}
type SidebarProps = {
  home: Home
  queue: Panel
  decisionCount: number
  open: () => void
  go: () => void
  close: () => void
  alert: boolean
}
export function Sidebar({ home, queue, decisionCount, open, go, close, alert }: SidebarProps) {
  const [fold, toggleFold] = useState<number[]>([])
  return (
    <aside>
      <div className="windowbar">
        <div className="traffic">
          <i />
          <i />
          <i />
        </div>
        <PanelLeft size={18} />
      </div>
      <div className="navlist">
        <button onClick={() => location.assign('argus-modes.html#select')}>
          <SquarePen />
          新建会话<kbd>Ctrl N</kbd>
        </button>
        <button onClick={() => location.assign('argus-thread.html#search')}>
          <Search />
          搜索<kbd>Ctrl K</kbd>
        </button>
        <button className={'inbox-link ' + (queue ? 'active' : '')} onClick={open}>
          <Inbox />
          待处理
          {decisionCount > 0 && (
            <span className={'decCount ' + (alert ? 'urgent' : '')}>{decisionCount}</span>
          )}
        </button>
        <button className={'bot-link ' + (home && !queue ? 'active' : '')} onClick={go}>
          <Bot />
          我的 Bot
        </button>
        <button onClick={() => location.assign('argus-modes.html#center')}>
          <Boxes />
          Agent 中心
        </button>
      </div>
      <div className="tree">
        <div className="label">
          <button onClick={() => link('thread.html#projects')}>项目</button>
          {pad}
          <button onClick={() => link('thread.html#create')}>
            <Plus size={15} />
          </button>
        </div>
        {(
          [
            [
              2,
              [
                ['邀请链接过期判断', openai],
                ['整理成员权限说明', deep],
              ],
            ],
            [
              0,
              [
                ['弱网下重复提交订单', claude],
                ['订单列表翻页后筛选丢失', opencode],
              ],
            ],
            [
              1,
              [
                ['退出登录后无法返回首页', opencode],
                ['批量上传中断', opencode],
              ],
            ],
          ] as const
        ).map(([k, threads]) => (
          <div key={k} className="project">
            <WinHeading
              index={k}
              closed={fold.includes(k)}
              toggle={() =>
                toggleFold(fold.includes(k) ? fold.filter((i) => i !== k) : [...fold, k])
              }
            />
            {!fold.includes(k) && (
              <>
                {threads.map(([title, icon], i) => (
                  <button
                    key={title}
                    onClick={i === 0 && k === 2 ? close : !icon ? undefined : go}
                    className={'thread ' + ((k === 2 && !i && !home) || !icon ? 'active' : '')}
                  >
                    {icon ? logo(icon, 15) : <Layers size={15} />}
                    <span>{title}</span>
                  </button>
                ))}
                <HistoryRow p={k} />
              </>
            )}
          </div>
        ))}
      </div>
      <button className="side-summary" onClick={go}>
        {logo(robot, 29)}
        <span>
          <b>小汐</b>
          <small>后台任务 · 8 项</small>
        </span>
        {pad}
        <ChevronRight size={15} />
      </button>
      <Profile />
    </aside>
  )
}
