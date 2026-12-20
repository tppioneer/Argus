import { WinBar, Projects, Profile } from '../../components/shell/Windows'
import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowUpRight,
  Search,
  SquarePen,
  Boxes,
  Bot,
  ChevronRight,
  ChevronDown,
  PanelLeft,
  PanelRight,
  GitBranch,
  Inbox,
  Plus,
  MoreHorizontal,
  Network,
  Check,
  SquareTerminal,
  ShieldCheck,
  Monitor,
  X,
  Undo2,
  GitCommitHorizontal,
  Expand,
  Workflow,
  ListFilter,
  CornerDownLeft,
  Copy,
  Square,
  MessageCircleQuestion,
} from 'lucide-react'
import openai from '@lobehub/icons-static-svg/icons/openai.svg'
import claude from '@lobehub/icons-static-svg/icons/claude-color.svg'
import gemini from '@lobehub/icons-static-svg/icons/gemini-color.svg'
import opencode from '@lobehub/icons-static-svg/icons/opencode.svg'
import { ProjectIcon } from '../../components/shell/kit'

import '../../styles/multi.css'
import ScopeFocus from './ScopeFocus'
import Compare, { CompareHeader } from './Parallel'
import ExampleSetup from './CompareSetup'
import DirectSetup from './DirectSetup'
import Batch, { type PoolSettings } from './ModelPool'

import type { OpenPage, Plan } from './types'
import type { LucideIcon } from 'lucide-react'
type NavItem = [icon: LucideIcon, title: string, route: string, shortcut?: string]
type PendingItem = [
  agent: number,
  project: string,
  title: string,
  date: string,
  session: string,
  kind: string,
  description: string,
  question: string,
  answers: [string, string][],
]
const botShell = false

const agents = [
  { name: 'Codex', model: 'GPT-5.4', icon: openai, task: 'OAuth 认证接口' },
  { name: 'Claude Code', model: 'Claude Sonnet 4.6', icon: claude, task: '登录页面与交互' },
  { name: 'Gemini CLI', model: 'Gemini 3.1 Pro', icon: gemini, task: '登录流程回归测试' },
  { name: 'OpenCode', model: '未接入', icon: opencode },
]
function Logo({ n = 0, size = 20 }) {
  return <img className="mark" width={size} height={size} src={agents[n].icon} alt="" />
}
function Group() {
  return (
    <div className="stack">
      {[0, 1, 2].map((i) => (
        <span key={i}>
          <Logo n={i} size={16} />
        </span>
      ))}
    </div>
  )
}
function Sidebar({
  page,
  setPage,
  waiting,
  unfinished,
}: {
  page: string
  setPage: OpenPage
  waiting: number
  unfinished: boolean
}) {
  const count = botShell
    ? waiting
    : page === 'inbox'
      ? 3
      : page === 'compare-live' && unfinished
        ? 1
        : 0
  const main: NavItem[] = [
    [SquarePen, '新建会话', 'select', 'N'],
    [Search, '搜索', 'search', 'K'],
  ]
  const pendingNav: NavItem = [Inbox, '待处理', 'inbox'],
    center: NavItem = [Boxes, 'Agent 中心', 'agents'],
    bots: NavItem = [Bot, '我的 Bot', 'bot']
  const navigation = [...main, pendingNav, bots, center]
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
        {navigation.map(([I, t, v, k]) => (
          <button
            key={v}
            onClick={() => setPage(v)}
            className={
              page === v ||
              (v === 'batch' && page.startsWith('batch-') && page !== 'batch-pool') ||
              (v === 'agents' && page === 'batch-pool') ||
              (v === 'bot' && page === 'batch-log')
                ? 'active'
                : ''
            }
          >
            <I />
            {t}
            {k && <kbd>Ctrl {k}</kbd>}
            {v === 'inbox' && count > 0 && (
              <b className={'count' + (page === 'compare-live' ? ' muted-mode-count' : '')}>
                {count}
              </b>
            )}
          </button>
        ))}
      </div>
      <Projects page={page} />
      <Profile />
    </aside>
  )
}
function Heading({ page }: { page: string }) {
  return (
    <div className="topbar">
      <strong>
        {
          { team: '接入 GitHub 登录', select: '新建会话', agents: 'Agent 中心', inbox: '待处理' }[
            page
          ]
        }
      </strong>
      {page === 'inbox' && (
        <>
          <span className="badge">3</span>
          <div className="push" />
          <ListFilter size={19} />
          <MoreHorizontal size={19} />
        </>
      )}
      {page === 'team' && (
        <>
          <ChevronDown size={14} />
          <i />
          <label>
            <GitBranch size={15} />
            main
            <ChevronDown size={13} />
          </label>
          <div className="push" />
          <ScopeFocus />
          <Group />
          <i />
          <SquareTerminal size={18} />
          <PanelRight className="blue" size={18} />
        </>
      )}
      {page === 'select' && (
        <>
          <div className="push" />
          <SquareTerminal size={18} />
          <PanelRight size={18} />
        </>
      )}
      {page === 'agents' && (
        <>
          <div className="push" />
          <button className="primary">
            <Plus size={16} />
            添加 Agent
          </button>
        </>
      )}
    </div>
  )
}
function TeamComposer({ setPage }: { setPage: OpenPage }) {
  return (
    <div className="composer-wrap">
      <div className="composer">
        <div className="placeholder">给团队发消息，输入 @ 指定 Agent…</div>
        <div className="buttons">
          <button className="attach">
            <Plus size={18} />
          </button>
          <div className="agent-picker">
            <button onClick={() => setPage('team-new')} title="使用当前团队新建会话">
              <Network size={16} />
              团队协作
              <ChevronDown size={13} />
            </button>
          </div>
          <i />
          <button onClick={() => setPage('team-new')} title="查看团队配置">
            <Logo size={16} />
            Codex 主控
            <ChevronDown size={13} />
          </button>
          <div className="push" />
          <button className="halt">
            <Square size={13} fill="currentColor" />
          </button>
        </div>
      </div>
      <div className="under">
        <span>
          <Monitor size={14} />
          本地环境
          <ChevronDown size={12} />
        </span>
        <span>
          <ShieldCheck size={14} />
          默认权限
          <ChevronDown size={12} />
        </span>
        <span>
          <i className="context" /> 34% 上下文
        </span>
      </div>
    </div>
  )
}
function AgentName({ n = 0, time }: { n?: number; time: string }) {
  return (
    <div className="sender">
      <Logo n={n} size={23} />
      {agents[n].name}
      {n === 0 && <span className="leader">主控</span>}
      <time>{time}</time>
    </div>
  )
}
function Diagram() {
  return (
    <div className="graph">
      <div className="graph-head">
        <Workflow size={16} />
        任务分工 <span /> <small>已完成 2 / 3</small>
        <Expand size={14} />
      </div>
      <div className="map">
        <svg
          className="wires"
          width="100%"
          height="100%"
          viewBox="0 0 580 215"
          preserveAspectRatio="none"
        >
          <path
            d="M290 65V89Q290 104 274 104H163Q145 104 145 121V142"
            stroke="#b6c6db"
            strokeWidth="1.7"
            fill="none"
          />
          <path
            d="M290 65V89Q290 104 306 104H417Q435 104 435 121V142"
            stroke="#629efa"
            strokeWidth="1.8"
            fill="none"
            strokeDasharray="4 3"
          />
          <circle cx="290" cy="84" r="3.6" stroke="#c5cee1" strokeWidth="1.4" fill="#fff" />
          <circle cx="145" cy="127" r="3.4" fill="#aac0d5" />
          <circle cx="435" cy="127" r="3.5" fill="#3584ff" />
        </svg>
        {agents.slice(0, 3).map(({ name, task }, i) => (
          <div className={'agent-node agent-' + i} key={i}>
            <Logo size={25} n={i} />
            <div>
              {name}
              <small>{task}</small>
            </div>
            {i === 2 ? (
              <i className="spin" />
            ) : (
              <span className="done">
                <Check size={11} strokeWidth={3.3} />
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
function Team({ setPage }: { setPage: OpenPage }) {
  return (
    <main className="collab">
      <div className="chat">
        <div className="bubble">帮我接入 GitHub 登录，更新登录页并补齐测试。</div>
        <AgentName time="14:32" />
        <p>我来接入 OAuth 认证，Claude Code 负责登录界面，Gemini CLI 补充回归测试。</p>
        <Diagram />
        <AgentName n={2} time="14:36" />
        <div className="test-status">
          <span className="spin" />
          正在验证登录流程 <code>pnpm test auth</code>
          <ChevronRight size={14} />
        </div>
        <div className="test-meter">
          <div>
            <i />
          </div>
          12 / 16
        </div>
      </div>
      <TeamComposer setPage={setPage} />
    </main>
  )
}
function Changes() {
  const code = [
    [' ', 'export function LoginForm() {'],
    [' ', '  return ('],
    [' ', '    <div className="grid gap-3">'],
    [' ', '      <GoogleLogin />'],
    ['+', '      <Button'],
    ['+', '        variant="outline"'],
    ['+', '        onClick={loginWithGitHub}'],
    ['+', '      >'],
    ['+', '        <GitHubIcon />'],
    ['+', '        使用 GitHub 登录'],
    ['+', '      </Button>'],
    [' ', '    </div>'],
    [' ', '  )'],
    [' ', '}'],
  ]
  return (
    <div className="inspect">
      <div className="topbar">
        <strong>文件变更</strong>
        <span className="badge">5</span>
        <div className="push" />
        <Expand size={15} />
        <X size={18} />
      </div>
      <div className="files">
        <div className="file-caption">
          <ChevronDown size={14} />
          工作区
          <div className="push" />
          <span className="add">+146</span>
          <span className="remove">−32</span>
        </div>
        {(
          [
            ['login-form.tsx', '⚛', 1],
            ['auth.ts', 'TS', 0],
            ['providers.ts', 'TS', 0],
            ['auth.test.ts', '✓', 2],
            ['.env.example', '#', 0],
          ] as const
        ).map(([f, s, n], i) => (
          <div className={'ft ' + (!i ? 'on' : '')} key={i}>
            <span className={'fi f' + i}>
              {i === 0 ? (
                <svg viewBox="0 0 26 26" width="18" height="18" fill="none">
                  <circle cx="13" cy="13" r="2.15" fill="currentColor" />
                  {[0, 60, 120].map((a) => (
                    <ellipse
                      key={a}
                      cx="13"
                      cy="13"
                      rx="12"
                      ry="4.65"
                      stroke="currentColor"
                      strokeWidth="1.65"
                      transform={'rotate(' + a + ' 13 13)'}
                    />
                  ))}
                </svg>
              ) : (
                s
              )}
            </span>
            {f}
            <div className="push" />
            <Logo n={n} size={15} />
            <span className={i === 3 ? 'add' : 'change'}>{i === 3 ? 'A' : 'M'}</span>
          </div>
        ))}
      </div>
      <div className="diff">
        <div className="df">
          <b>login-form.tsx</b>
          <small>src/components</small>
          <div className="push" />
          <Copy size={14} />
        </div>
        <div className="df-sub">
          <Logo n={1} size={16} />
          Claude Code
          <div className="push" />
          <span className="add">+24</span>
          <span className="remove">−4</span>
        </div>
        {code.map(([sign, line], i) => (
          <div key={i} className={'line ' + (sign === '+' ? 'insert' : '')}>
            <span>{i + 18}</span>
            <span>{sign}</span>
            <code>
              {line
                .split(
                  /("[^"]*"|export|function|return|LoginForm|GoogleLogin|Button|GitHubIcon|div|className|onClick|variant)/,
                )
                .map((w, j) =>
                  j % 2 === 0 ? (
                    w
                  ) : (
                    <b
                      className={
                        /^"/.test(w)
                          ? 's'
                          : /export|function|return/.test(w)
                            ? 'k'
                            : /onClick|className|variant/.test(w)
                              ? 'a'
                              : 'z'
                      }
                      key={j}
                    >
                      {w}
                    </b>
                  ),
                )}
            </code>
          </div>
        ))}
      </div>
      <div className="diff-actions">
        <button>
          <Undo2 size={15} />
          撤销全部
        </button>
        <button className="primary">
          <GitCommitHorizontal size={17} />
          提交更改
        </button>
      </div>
    </div>
  )
}

const pending: PendingItem[] = [
  [
    0,
    'Nova API',
    '选择登录凭证方案',
    '刚刚',
    '设计用户鉴权接口',
    '需要选择',
    '在设计鉴权接口前，我需要确认登录凭证的类型和续期方式。',
    '客户端应该如何保持登录状态？',
    [
      ['短期令牌 + 刷新令牌', '适合 Web 和移动端，可单独撤销设备授权。'],
      ['服务端 Session', '通过 Cookie 维持会话，由服务端管理状态。'],
      ['单一 JWT', '实现简单，凭证过期后需要重新登录。'],
    ],
  ],
  [
    1,
    'Orbit Web',
    '请求执行构建命令',
    '4 分钟前',
    '优化首页加载性能',
    '命令授权',
    '需要重新构建来比较首页包体积。',
    '允许执行 pnpm build 吗？',
    [
      ['仅允许本次', '构建完成后恢复原权限。'],
      ['拒绝执行', '跳过构建步骤。'],
    ],
  ],
  [
    2,
    'Atlas Docs',
    '确认文档更新范围',
    '12 分钟前',
    '更新快速入门文档',
    '需要选择',
    '我检查了三份快速入门文档，内容有部分重复。',
    '需要同步哪些语言版本？',
    [
      ['简体中文和英文', '保持两份文档同步。'],
      ['仅简体中文', '仅更新当前文件。'],
    ],
  ],
]
function Pending() {
  const [chosen, set] = useState(0),
    [selected, pick] = useState(0)
  const [n, pr, , when, session, , desc, question, answers] = pending[chosen]
  return (
    <div className="inbox">
      <section className="orders">
        <div className="pills">
          <button>待我处理</button>
          <button>已处理</button>
        </div>
        {pending.map(([agent, project, text, date, , label], i) => (
          <button
            key={i}
            onClick={() => {
              set(i)
              pick(0)
            }}
            className={'order ' + (i === chosen ? 'ordered' : '')}
          >
            <div>
              <Logo n={agent} size={19} />
              {agents[agent].name}
              <time>{date}</time>
            </div>
            <strong>{text}</strong>
            <div>
              <span>{project}</span>
              <em>{label}</em>
            </div>
          </button>
        ))}
      </section>
      <section className="request">
        <div className="breadcrumb">
          <ProjectIcon icon={[1, 0, 2][chosen]} />
          {pr}
          <ChevronRight size={13} />
          {session}
          <div className="push" />
          <button>
            打开会话
            <ArrowUpRight size={15} />
          </button>
        </div>
        <div className="request-main">
          <div className="sender">
            <Logo n={n} size={23} />
            {agents[n].name}
            <time>{when}</time>
          </div>
          <p>{desc}</p>
          <div className="block">
            <div className="asking">
              <MessageCircleQuestion size={17} />
              等待你的回复
            </div>
            <h2>{question}</h2>
            {answers.map(([a, b], i) => (
              <button
                onClick={() => pick(i)}
                key={i}
                className={'choice ' + (selected === i ? 'checked' : '')}
              >
                <i />
                <div>
                  {a}
                  {i === 0 && <small>推荐</small>}
                  <p>{b}</p>
                </div>
              </button>
            ))}
            <button className="custom">
              <Plus size={16} />
              其他，输入你的想法
            </button>
            <div className="reply">
              <button>稍后处理</button>
              <button className="primary">
                确认并继续
                <CornerDownLeft size={14} />
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
function App() {
  const [page, setPage] = useState(
    location.hash.slice(1) || document.body.dataset.home || 'onboard',
  )
  const parallel = ['parallel', 'compare-code', 'compare-live'].includes(page)
  const [selected, pick] = useState(page === 'compare-code' ? 1 : null)
  const [response, reply] = useState(page === 'compare-live' ? null : 0)
  const unfinished = response === null
  function go(next: string) {
    if (next === 'compare-live' && page === 'compare-new') {
      reply(null)
      pick(null)
    }
    if (next === 'compare-code' && selected === null) pick(0)
    if (unfinished && ['parallel', 'compare-code'].includes(next)) return
    if (page === 'compare-live' && next === 'inbox' && unfinished) {
      window.dispatchEvent(new Event('show-request'))
      return
    }
    {
      const dest = {
        bot: 'argus-bot.html',
        thread: 'argus-thread.html',
        search: 'argus-thread.html#search',
        inbox: 'argus-thread.html#inbox',
        focus: 'argus-focus.html',
        overview: 'argus-focus.html#overview',
      }[next]
      if (dest) {
        location.href = './' + dest
        return
      }
      if (next === 'agents') {
        setPage('center')
        return
      }
      if (next.startsWith('batch') && !['batch-pool', 'batch-log'].includes(next)) {
        if (page === 'batch-pool') {
          setPage('center')
          return
        }
        location.href = './argus-bot.html'
        return
      }
    }
    setPage(next)
  }
  const activity = useState<Plan[]>([])
  const poolSettings = useState<PoolSettings | null>(null)

  const waiting = 0
  if (page === 'compare-new' || page === 'team-new')
    return (
      <ExampleSetup activity={activity} mode={page === 'team-new' ? 'team' : 'compare'} open={go} />
    )
  if (page === 'select' || page === 'center')
    return (
      <DirectSetup
        key={page}
        initialCenter={page === 'center'}
        startSession
        waiting={waiting}
        botShell={botShell}
        example={document.body.dataset.home === 'select'}
        activity={activity}
        open={go}
      />
    )
  if (page === 'onboard') return <DirectSetup activity={activity} open={go} />
  return (
    <div className="desk">
      <div className="app">
        <WinBar
          group={page.startsWith('batch') ? '模型调度' : 'Orbit Web'}
          project={page.startsWith('batch') ? undefined : 0}
          page={
            page === 'team'
              ? '团队协作'
              : page === 'batch-pool'
                ? '模型池'
                : page === 'batch-log'
                  ? '分配记录'
                  : parallel
                    ? '并行对比'
                    : page === 'inbox'
                      ? '待处理'
                      : '新建会话'
          }
        />
        <Sidebar page={page} setPage={go} waiting={waiting} unfinished={unfinished} />
        <div className="workspace">
          {page.startsWith('batch') ? (
            <Batch page={page} setPage={go} settings={poolSettings} />
          ) : (
            <>
              {parallel ? (
                <CompareHeader {...{ page, setPage: go, unfinished }} />
              ) : (
                <Heading page={page} />
              )}
              {parallel ? (
                <Compare
                  {...{
                    page,
                    setPage: go,
                    selected,
                    pick,
                    agents,
                    Logo,
                    response,
                    finish: (n: number) => {
                      reply(n)
                      setPage('parallel')
                    },
                  }}
                />
              ) : page === 'inbox' ? (
                <Pending />
              ) : (
                <Team setPage={setPage} />
              )}
            </>
          )}
        </div>
        {page === 'team' && <Changes />}
      </div>
    </div>
  )
}
const root = document.getElementById('root')
if (!root) throw new Error('缺少应用挂载节点')
const mount = createRoot(root)
function showRoute() {
  mount.render(<App key={location.hash} />)
}
showRoute()
window.addEventListener('hashchange', showRoute)
