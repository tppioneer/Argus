import { useEffect, useState, type ReactNode } from 'react'
import {
  Globe2,
  FileText,
  Sun,
  Moon,
  Monitor,
  Check,
  ChevronDown,
  ArrowUp,
  ArrowUpRight,
  Bell,
  ShieldCheck,
  LockKeyhole,
  CircleCheck,
  Info,
  Inbox,
  MessageSquareText,
  Plus,
  CloudCheck,
  Search,
  FolderGit2,
  SquareTerminal,
  X,
  ChevronRight,
} from 'lucide-react'
import { installedTools, toolLabels, type Tool } from '../../services/openWith'
import { ToolIcon } from '../../components/ui/ToolIcon'
import logo from '../../assets/brand/Argus.svg'
import { ProjectBadge, Toggle } from '../../components/ui'
import { managed, repos, permitted } from '../guardrails/catalog'
import { type Apply, type Values } from './preferences'

type PaneProps = { v: Values; change: Apply }
function Row({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return (
    <div className="ap-row">
      <div>
        <b>{title}</b>
        {sub && <p>{sub}</p>}
      </div>
      {children}
    </div>
  )
}
export function Pick({
  name,
  value,
  options,
  set,
  icon,
}: {
  name: string
  value: string
  options: string[]
  set: (v: string) => void
  icon?: ReactNode
}) {
  return (
    <label className="ap-dropdown">
      {icon}
      <span>{value}</span>
      <ChevronDown size={15} />
      <select value={value} aria-label={name} onChange={(e) => set(e.target.value)}>
        {options.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    </label>
  )
}

// The miniature is drawn at the selected theme's colors. It never embeds a screenshot.
function Sample({ dark = false }: { dark?: boolean }) {
  return (
    <span aria-hidden="true" className={'ap-mini ' + (dark ? 'ap-mini-dark' : '')}>
      <svg viewBox="0 0 210 98" preserveAspectRatio="none" className="ap-wall">
        <path
          d="M-5 91C38 61 98 96 137 38Q165 -4 220 -2V104H-5Z"
          fill="currentColor"
          opacity=".58"
        />
        <path
          d="M-8 87C46 67 91 101 161 49C181 34 192 32 218 29V115H-8Z"
          fill="currentColor"
          opacity=".85"
        />
        <path d="M-5 54Q36 28 95 81T220 38V106H-5Z" fill="#fff" opacity=".18" />
      </svg>
      <span className="ap-miniw">
        <span className="ap-menuline">
          <img alt="" src={logo} />
          <i />
          <i />
          <i />
        </span>
        <span className="ap-miniside">
          <i />
          <i />
          <i />
          <i />
        </span>
        <span className="ap-minichat">
          <i />
          <i />
          <i />
          <span>
            <ArrowUp />
          </span>
        </span>
      </span>
    </span>
  )
}

function OpenWith({ v, change }: PaneProps) {
  const [installed, setInstalled] = useState<Tool[]>([])
  useEffect(() => {
    void installedTools().then(setInstalled)
  }, [])
  const rows = [
    ['webTool', '网页链接', 'HTTP / HTTPS', Globe2, 'chrome'],
    ['mdTool', 'Markdown 文档', '.md', FileText, 'vscode'],
  ] as const
  return (
    <section className="ap-group ap-open-with" aria-label="默认打开方式">
      <h3>
        默认打开方式<span className="ap-sample-label">仅在 Argus 中生效</span>
      </h3>
      <div className="ap-lines">
        {rows.map(([key, title, type, Icon, app]) => {
          const available = installed.includes(app)
          return (
            <div key={key} className="ap-row">
              <Icon size={18} />
              <b>{title}</b>
              <span>{type}</span>
              <label className="ap-dropdown">
                <ToolIcon tool={v[key]} />
                <span>
                  {toolLabels[v[key]]}
                  {v[key] !== 'system' && !available ? '（不可用）' : ''}
                </span>
                <ChevronDown size={15} />
                <select
                  value={v[key]}
                  aria-label={title}
                  onChange={(event) =>
                    change({ [key]: event.target.value === app ? app : 'system' })
                  }
                >
                  <option value="system">{toolLabels.system}</option>
                  <option value={app} disabled={!available}>
                    {toolLabels[app]}
                    {!available ? '（不可用）' : ''}
                  </option>
                </select>
              </label>
            </div>
          )
        })}
      </div>
    </section>
  )
}

export function General({ v, change }: PaneProps) {
  return (
    <>
      <div className="ap-group">
        <h3>外观</h3>
        <div className="ap-themes">
          {(
            [
              ['light', '浅色', Sun],
              ['dark', '深色', Moon],
              ['auto', '跟随系统', Monitor],
            ] as const
          ).map(([id, name, Icon]) => (
            <button
              key={id}
              className={'ap-theme ap-' + id}
              aria-pressed={v.theme === id}
              onClick={() => change({ theme: id })}
            >
              <span className="ap-drawing">
                {id !== 'dark' && <Sample />}
                {id !== 'light' && <Sample dark />}
                {v.theme === id && (
                  <span className="ap-tick">
                    <Check size={13} />
                  </span>
                )}
              </span>
              <span className="ap-caption">
                <Icon size={16} />
                {name}
              </span>
            </button>
          ))}
        </div>
      </div>
      <OpenWith v={v} change={change} />
      <div className="ap-group ap-startup">
        <h3>启动与窗口</h3>
        <div className="ap-lines">
          <Row title="启动时打开">
            <Pick
              name="启动时打开"
              value={v.startup}
              options={['继续上次的会话', '新建会话', '项目列表']}
              set={(startup) => change({ startup })}
            />
          </Row>
          <Row
            title="关闭主窗口时"
            sub={
              v.close.startsWith('最')
                ? '后台任务继续运行，可从托盘重新打开 Argus。'
                : '有运行中的任务时，退出前需要确认。'
            }
          >
            <Pick
              name="关闭主窗口时"
              value={v.close}
              options={['最小化到系统托盘', '退出 Argus']}
              set={(close) => change({ close })}
            />
          </Row>
        </div>
      </div>
    </>
  )
}

export function Alerts({ v, change }: PaneProps) {
  return (
    <>
      <div className="ap-group">
        <h3>后台提醒</h3>
        <div className="ap-choices">
          {(
            [
              [true, '在工作间隙提示', '发送消息或标记文件已查看后再提示。', Moon],
              [false, '随时显示摘要', '有待处理事项时，显示在输入框上方。', Bell],
            ] as const
          ).map(([id, title, sub, Icon]) => (
            <button
              key={title}
              className="ap-choice"
              aria-pressed={v.focus === id}
              onClick={() => change({ focus: id })}
            >
              <span>
                <Icon size={18} />
                <b>{title}</b>
                <i />
              </span>
              <small>{sub}</small>
            </button>
          ))}
        </div>
      </div>
      <div className="ap-group">
        <h3>
          提醒预览<span className="ap-sample-label">{v.focus ? '发送消息后' : '收到新事项时'}</span>
        </h3>
        <div className="ap-preview">
          <div className="ap-samplebar">
            <span className="ap-bell">
              <Inbox size={17} />
            </span>
            <b>{v.fold ? '2 项待处理' : '等待确认'}</b>
            <span>
              {v.fold
                ? '1 项等待确认，1 项需要授权' + (v.finish ? '，1 项已完成' : '')
                : 'Nova API 的登录修复方案'}
            </span>
            <strong>
              查看
              <ChevronRight size={14} />
            </strong>
          </div>
          <div className="ap-samplecompose">
            <Plus size={16} />
            继续对话…
            <ArrowUp size={17} />
          </div>
        </div>
      </div>
      <div className="ap-group">
        <h3>并发任务</h3>
        <div className="ap-lines ap-short">
          <Row title="合并同一批次的提醒">
            <Toggle
              label="合并同一批次的提醒"
              checked={v.fold}
              onChange={(fold) => change({ fold })}
            />
          </Row>
          <Row title="在摘要中显示已完成的任务">
            <Toggle
              label="在摘要中显示已完成的任务"
              checked={v.finish}
              onChange={(finish) => change({ finish })}
            />
          </Row>
        </div>
        <p className="ap-note">
          <Info size={14} />
          整批任务都在等待你的决定时，会提前提醒一次。
        </p>
      </div>
    </>
  )
}

export function Projects({ v, change }: PaneProps) {
  return (
    <>
      <div className="ap-group">
        <h3>会话偏好</h3>
        <div className="ap-lines">
          <Row title="默认工作模式" sub="新建会话时可以单独更改。">
            <Pick
              name="默认工作模式"
              value={v.mode}
              options={['单个 Agent', '并行对比', '团队协作']}
              set={(mode) => change({ mode })}
            />
          </Row>
          <Row title="导入的历史会话" sub="移入项目列表的会话始终保留 Agent 来源。">
            <Pick
              name="导入的历史会话"
              value={v.history}
              options={['默认折叠', '默认展开']}
              set={(history) => change({ history })}
            />
          </Row>
        </div>
      </div>
      <div className="ap-group">
        <h3>工作区</h3>
        <div className="ap-lines">
          <Row
            title="并发任务优先使用独立工作树"
            sub="为同一 Git 仓库中的并发任务分别创建 worktree。"
          >
            <Toggle
              label="并发任务优先使用独立工作树"
              checked={v.worktree}
              onChange={(worktree) => change({ worktree })}
            />
          </Row>
          <a href="./argus-space.html#history" className="ap-out" target="_blank" rel="noopener">
            <FolderGit2 size={17} />
            查看归档与空间回收
            <ArrowUpRight size={16} />
          </a>
        </div>
        <p className="ap-note">
          <Info size={14} />
          回收前会检查未提交的更改和仍在使用的工作树。
        </p>
      </div>
    </>
  )
}

export function Policy() {
  const [query, find] = useState('')
  const [allow, limit] = useState(false)
  const projects = repos
    .map((r, i) => ({ ...r, i, ok: permitted(i, managed) }))
    .filter(
      (r) =>
        (!allow || r.ok) &&
        (r.name + ' ' + r.slug).toLowerCase().includes(query.trim().toLowerCase()),
    )
  return (
    <>
      <div className="ap-managed">
        <span className="ap-shield">
          <ShieldCheck size={26} />
        </span>
        <div>
          <b>仓库白名单</b>
          <span>
            <LockKeyhole size={12} />
            由组织管理
          </span>
          <p>仅白名单中的仓库可用外部模型。未列入或无法识别的仓库仅可用内部模型。</p>
        </div>
      </div>
      <div className="ap-group">
        <div className="ap-scope">
          <button aria-pressed={!allow} onClick={() => limit(false)}>
            本机项目 <b>{repos.length}</b>
          </button>
          <button aria-pressed={allow} onClick={() => limit(true)}>
            已在白名单 <b>{repos.filter((_, i) => permitted(i, managed)).length}</b>
          </button>
          <label className="ap-filter">
            <Search size={15} />
            <input
              aria-label="搜索项目或仓库"
              placeholder="搜索项目或仓库"
              value={query}
              onChange={(e) => find(e.target.value)}
            />
            {query && (
              <button aria-label="清空仓库搜索" onClick={() => find('')}>
                <X size={14} />
              </button>
            )}
          </label>
        </div>
        <div className="ap-lines ap-policy">
          <div className="ap-tr ap-th">
            <span>项目与仓库</span>
            <span>白名单状态</span>
            <span>可用模型</span>
          </div>
          {projects.map((p) => (
            <div className="ap-tr" key={p.name}>
              <div>
                <ProjectBadge p={p.i} />
                <span>
                  <b>{p.name}</b>
                  <small>
                    {p.id ? 'code.example.com/' : ''}
                    {p.slug}
                  </small>
                </span>
              </div>
              <span className={p.ok ? 'ap-ok' : ''}>
                {p.ok ? (
                  <>
                    <Check size={15} />
                    已列入
                  </>
                ) : p.id ? (
                  '未列入'
                ) : (
                  '无法识别'
                )}
              </span>
              <span>
                {p.ok ? (
                  <>
                    <CircleCheck size={14} />
                    内部和外部
                  </>
                ) : (
                  <>
                    <LockKeyhole size={13} />
                    仅内部
                  </>
                )}
              </span>
            </div>
          ))}
          {!projects.length && <p className="ap-nomatch">没有匹配的仓库</p>}
        </div>
        <p className="ap-note">
          <CloudCheck size={16} />
          策略已同步 · 10:24<span>跨仓库会话按最严格的限制执行。</span>
        </p>
      </div>
    </>
  )
}

export function Identity({ v, change }: PaneProps) {
  return (
    <div className="ap-group">
      <h3>本地用户</h3>
      <div className="ap-lines">
        <Row title="显示名称" sub="显示在工作台的左下角。">
          <input
            className="ap-name"
            maxLength={24}
            aria-label="显示名称"
            value={v.name}
            onChange={(e) => change({ name: e.target.value })}
          />
        </Row>
      </div>
    </div>
  )
}
export function About() {
  return (
    <>
      <div className="ap-about">
        <img src={logo} alt="" />
        <strong>Argus</strong>
        <p>Windows · V0.0.1</p>
      </div>
      <div className="ap-lines ap-aboutrows">
        <Row title="本地演示" sub="使用示例数据演示对话、权限请求和代码变更。">
          <MessageSquareText size={19} />
        </Row>
        <Row title="运行范围" sub="不执行命令，也不会修改仓库或 Windows 系统设置。">
          <SquareTerminal size={19} />
        </Row>
      </div>
    </>
  )
}
