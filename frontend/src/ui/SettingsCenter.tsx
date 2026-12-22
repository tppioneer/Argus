import { LocalAgentSettings } from './AgentCapabilities.js'
import { useState, type ReactNode } from 'react'
import {
  ArrowUpRight,
  Bell,
  Bot as AgentSymbol,
  Check,
  FolderKanban,
  Globe2,
  Info,
  Inbox,
  FileText,
  Monitor,
  Moon,
  Pencil,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Star,
  Sun,
  X,
  MessageSquare,
  SquareTerminal,
  ArrowUp,
} from 'lucide-react'
import { defaults } from '../client/actions.js'
import { agentName, modelsFor, openCodeModels, type Agent } from '../client/agents.js'
import { modelUsage } from '../client/pool.js'
import {
  desktopDefaults,
  settingsDraft,
  openCodePool,
  type SettingsDraft,
} from '../client/settings.js'
import type { DesktopSettings, HistoryScope, PoolSettings } from '../contracts/argus.js'
import { AgentIcon } from './Agent.js'
import { Dialog } from './Controls.js'
import { Dropdown } from './Dropdown.js'
import { ScheduleLog } from './ScheduleLog.js'
import type { Navigation } from './useNavigation.js'
import brand from './Argus.svg'
import './settings.css'

const pages = [
  [
    '常规',
    SlidersHorizontal,
    '外观 主题 浅色 深色 跟随系统 打开方式 网页 浏览器 HTTP Markdown Chrome Edge VS Code 启动 窗口 退出',
  ],
  ['通知与专注', Bell, '后台提醒 工作间隙 持续显示摘要 合并 已完成'],
  [
    'Agent 与模型',
    AgentSymbol,
    '安装 指引 DeepSeek Harness DSH Antigravity agy ZCode 接入 Codex OpenCode 模型池 自动轮询 并发 名额 调度 历史索引',
  ],
  ['项目与会话', FolderKanban, '默认工作模式 导入历史 折叠 工作树 归档 回收'],
  ['关于 Argus', Info, '版本 Windows 本地 模拟'],
  ['个人资料', Pencil, '用户 显示名称 昵称 账户'],
] as const
type Page = (typeof pages)[number][0]
type Theme = SettingsDraft['theme']
const themes = [
  ['light', '浅色', Sun],
  ['dark', '深色', Moon],
  ['system', '跟随系统', Monitor],
] as const
function Row({
  title,
  note,
  icon,
  children,
}: {
  title: string
  note?: string
  icon?: ReactNode
  children: ReactNode
}) {
  return (
    <div className="pref-row">
      {icon}
      <div>
        <strong>{title}</strong>
        {note && <small>{note}</small>}
      </div>
      {children}
    </div>
  )
}
function Choice({
  value,
  label,
  options,
  select,
}: {
  value: string
  label: string
  options: string[]
  select: (v: string) => void
}) {
  return (
    <Dropdown
      value={value}
      label={label}
      heading={label}
      options={options.map((label) => ({ label, value: label }))}
      busy={false}
      select={select}
    />
  )
}
function Toggle({
  label,
  checked,
  change,
}: {
  label: string
  checked: boolean
  change: (t: boolean) => void
}) {
  return (
    <button
      className="pref-switch"
      role="switch"
      aria-label={label}
      aria-checked={checked}
      onClick={() => change(!checked)}
    >
      <span />
    </button>
  )
}
type Change = (patch: Partial<SettingsDraft>) => void
function AgentSettings({
  nav,
  draft,
  update,
}: {
  nav: Navigation
  draft: SettingsDraft
  update: Change
}) {
  const [agent, choose] = useState<Agent>('codex')
  const [index, check] = useState(false)
  const { desktop } = draft
  const active = agent === 'opencode' && draft.opencode ? 'opencode' : 'codex'
  const pool = draft[active]!
  const models = active === 'codex' ? modelsFor(nav.state, active) : openCodeModels
  const { enabled, limit } = pool
  const scope = desktop.history[active]
  function change(next: PoolSettings) {
    update({
      [active]: next,
      desktop:
        desktop.defaultModel &&
        models.includes(desktop.defaultModel) &&
        !next.enabled.includes(desktop.defaultModel)
          ? { ...desktop, defaultModel: '' }
          : desktop,
    })
  }
  function setHistory(next: HistoryScope) {
    update({ desktop: { ...desktop, history: { ...desktop.history, [active]: next } } })
  }
  return (
    <>
      {window.wails?.Call && <LocalAgentSettings />}
      <div className="pool-heading">
        <div className="pool-agents" role="group" aria-label="轮询池">
          {(['codex', 'opencode'] as const).map((id) =>
            id === 'opencode' && !draft.opencode ? null : (
              <button key={id} aria-pressed={id === active} onClick={() => choose(id)}>
                <AgentIcon id={id} />
                {agentName(id)} 轮询池
              </button>
            ),
          )}
        </div>
        <ScheduleLog state={nav.state} />
      </div>
      <p className="pref-note">
        {active === 'codex'
          ? nav.connected
            ? '已登录 · 已接入'
            : draft.connected
              ? '完成后接入'
              : '尚未接入'
          : nav.state.openCode
            ? '已接入'
            : '完成后接入'}{' '}
        · 模拟环境　星标指定新会话的默认模型，取消星标后沿用上次选择。
      </p>
      {!draft.connected && active === 'codex' && (
        <button
          className="pref-connect"
          disabled={nav.state.codex.status !== 'available'}
          onClick={() => update({ connected: true })}
        >
          {nav.state.codex.status === 'available' ? '接入 Codex' : '请先安装并登录 Codex'}
        </button>
      )}
      <h3>
        轮询模型{' '}
        <small>
          {enabled.length} / {models.length}
        </small>
      </h3>
      <div className="pool-models">
        {models.map((id) => (
          <div key={id}>
            <label>
              <input
                type="checkbox"
                role="switch"
                aria-label={id}
                checked={enabled.includes(id)}
                onChange={(e) => {
                  const checked = e.target.checked
                  const ids = models.filter((m) => (id === m ? checked : enabled.includes(m)))
                  change({ enabled: ids, limit: Math.min(ids.length, Math.max(1, limit)) })
                }}
              />
              <strong>{id}</strong>
              <small>{modelUsage(nav.state, id)}</small>
            </label>
            <button
              aria-label={id + ' 默认模型'}
              aria-pressed={id === desktop.defaultModel}
              disabled={!enabled.includes(id)}
              onClick={() =>
                update({
                  desktop: { ...desktop, defaultModel: desktop.defaultModel === id ? '' : id },
                })
              }
            >
              {id === desktop.defaultModel && '默认'}
              <Star size={16} fill={id === desktop.defaultModel ? 'currentColor' : 'none'} />
            </button>
          </div>
        ))}
      </div>
      <div className="pool-stepper">
        同时分配的任务数
        <button
          aria-label="减少名额"
          disabled={limit <= 1}
          onClick={() => change({ ...pool, limit: limit - 1 })}
        >
          −
        </button>
        <strong>{limit}</strong>
        <button
          aria-label="增加名额"
          disabled={limit >= enabled.length}
          onClick={() => change({ ...pool, limit: limit + 1 })}
        >
          +
        </button>
      </div>
      <h3>历史会话</h3>
      <div className="pref-group">
        <Row title="在本机建立会话索引" note="仅索引模拟历史。停用后保留已导入的记录。">
          <Toggle
            label={agentName(active) + ' 历史索引'}
            checked={scope !== 'off'}
            change={(on) => setHistory(on ? 'existing' : 'off')}
          />
        </Row>
        <Row title="同步范围">
          <div className="scope-segment">
            {(['existing', 'all'] as const).map((id) => (
              <button
                key={id}
                disabled={scope === 'off'}
                aria-pressed={scope === id}
                onClick={() => setHistory(id)}
              >
                {id === 'existing' ? '仅现有项目' : '含后续项目'}
              </button>
            ))}
          </div>
        </Row>
      </div>
      {!draft.opencode && (
        <div className="library-settings">
          <strong>
            <AgentIcon id="opencode" />
            OpenCode <small>已检测 · 模拟</small>
          </strong>
          <div>
            <label>
              <input type="checkbox" checked={index} onChange={(e) => check(e.target.checked)} />
              同时索引两个 Agent 的模拟历史
            </label>
            <button
              onClick={() => {
                choose('opencode')
                update({
                  opencode: openCodePool(),
                  ...(index
                    ? { desktop: { ...desktop, history: { codex: 'all', opencode: 'all' } } }
                    : {}),
                })
              }}
            >
              接入 OpenCode
            </button>
          </div>
        </div>
      )}
    </>
  )
}

export function SettingsCenter({ nav, preview }: { nav: Navigation; preview: (t: Theme) => void }) {
  const [original] = useState(() => settingsDraft(nav.state, nav.prefs))
  const [draft, set] = useState(original)
  const [page, choose] = useState<Page>(nav.panel === 'profile' ? '个人资料' : '常规')
  const [query, search] = useState('')
  const { desktop, apps, continuousSummary } = draft
  const { busy, close } = nav
  const changed = JSON.stringify(draft) !== JSON.stringify(original)
  const invalid = !desktop.displayName.trim()
    ? '请填写显示名称'
    : !draft.codex.enabled.length || draft.opencode?.enabled.length === 0
      ? '请为每个 Agent 至少选择一个轮询模型'
      : ''
  function update(patch: Partial<SettingsDraft>) {
    if (patch.theme) preview(patch.theme)
    set((old) => ({ ...old, ...patch }))
  }
  function change(patch: Partial<DesktopSettings>) {
    update({ desktop: { ...desktop, ...patch } })
  }
  function reset() {
    const initial = desktopDefaults()
    switch (page) {
      case '常规':
        update({
          theme: 'system',
          apps: defaults,
          desktop: { ...desktop, startup: 'resume', minimize: false },
        })
        break
      case '通知与专注':
        update({ continuousSummary: false, desktop: { ...desktop, merge: true, completed: false } })
        break
      case '项目与会话':
        change({ isolated: false, historyExpanded: false })
        break
      case '个人资料':
        change({ displayName: initial.displayName })
        break
      case 'Agent 与模型': {
        const enabled = nav.state.codex.models
        update({
          connected: nav.connected,
          codex: { enabled, limit: enabled.length },
          opencode: nav.state.openCode ? openCodePool() : undefined,
          desktop: { ...desktop, history: initial.history, defaultModel: '' },
        })
        break
      }
    }
  }
  const visible = pages.filter(([name, , keywords]) =>
    (name + ' ' + keywords).toLowerCase().includes(query.toLowerCase().trim()),
  )
  function go(name: Page) {
    choose(name)
    search('')
  }
  return (
    <Dialog title="设置" custom close={close} busy={busy}>
      <div className="settings-center">
        <div className="pref-side">
          <h2>设置</h2>
          <label className="pref-search">
            <Search size={16} />
            <input
              type="search"
              aria-label="搜索设置"
              placeholder="搜索设置"
              value={query}
              onChange={(e) => search(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.nativeEvent.isComposing && visible[0]) go(visible[0][0])
              }}
            />
          </label>
          <div className="pref-menu">
            {visible.map(([name, Icon]) =>
              name === '个人资料' && !query ? null : (
                <button
                  key={name}
                  aria-current={name === page ? 'page' : undefined}
                  onClick={() => go(name)}
                >
                  <Icon size={17} />
                  {name}
                </button>
              ),
            )}
            {!visible.length && <small>没有匹配的设置</small>}
          </div>
          <button
            className="pref-user"
            aria-label={query ? '本地用户' : '个人资料'}
            aria-current={page === '个人资料' ? 'page' : undefined}
            onClick={() => go('个人资料')}
          >
            <span className="userpic" />
            <span>
              {desktop.displayName || '本地用户'}
              <small>本地用户</small>
            </span>
            <Pencil size={15} />
          </button>
        </div>
        <div className="pref-main">
          <header>
            <h2>{page}</h2>
            <button aria-label="关闭设置" disabled={busy} onClick={close}>
              <X size={16} />
            </button>
          </header>
          <div className="pref-scroll" key={page}>
            {page === '常规' && (
              <>
                <h3>外观</h3>
                <div className="pref-themes">
                  {themes.map(([id, title, Icon]) => (
                    <button
                      key={id}
                      aria-pressed={draft.theme === id}
                      onClick={() => update({ theme: id })}
                    >
                      <span className={'theme-frame ' + id}>
                        <span className="theme-demo">
                          <i />
                          <i />
                          <i />
                        </span>
                        {draft.theme === id && <Check size={18} />}
                      </span>
                      <span>
                        <Icon size={15} />
                        {title}
                      </span>
                    </button>
                  ))}
                </div>
                <h3>
                  默认打开方式 <small>仅在 Argus 中生效</small>
                </h3>
                <div className="pref-group opener-rows">
                  {(['web', 'md'] as const).map((k) => {
                    const web = k === 'web',
                      title = web ? '网页链接' : 'Markdown 文档'
                    return (
                      <Row
                        key={k}
                        title={title}
                        icon={web ? <Globe2 size={16} /> : <FileText size={16} />}
                        note={web ? 'HTTP / HTTPS' : '.md'}
                      >
                        <Choice
                          label={title}
                          options={
                            web
                              ? ['系统默认', 'Google Chrome', 'Microsoft Edge']
                              : ['系统默认', 'Visual Studio Code', '记事本']
                          }
                          value={apps[k]}
                          select={(v) => update({ apps: { ...apps, [k]: v } })}
                        />
                      </Row>
                    )
                  })}
                </div>
                <h3>启动与窗口</h3>
                <div className="pref-group pref-start">
                  <Row title="启动时打开">
                    <Choice
                      label="启动时打开"
                      options={['继续上次的会话', '项目会话列表']}
                      value={desktop.startup === 'resume' ? '继续上次的会话' : '项目会话列表'}
                      select={(v) =>
                        change({ startup: v === '项目会话列表' ? 'projects' : 'resume' })
                      }
                    />
                  </Row>
                  <Row title="关闭主窗口时" note="仅影响 Argus 标题栏的关闭按钮。">
                    <Choice
                      label="关闭主窗口时"
                      options={['退出 Argus', '最小化到任务栏']}
                      value={desktop.minimize ? '最小化到任务栏' : '退出 Argus'}
                      select={(v) => change({ minimize: v === '最小化到任务栏' })}
                    />
                  </Row>
                </div>
              </>
            )}
            {page === '通知与专注' && (
              <>
                <h3>后台提醒</h3>
                <div className="pref-timing">
                  {[false, true].map((v) => (
                    <button
                      key={String(v)}
                      aria-pressed={continuousSummary === v}
                      onClick={() => update({ continuousSummary: v })}
                    >
                      <span>
                        {v ? <Bell size={17} /> : <Moon size={17} />}
                        {v ? '持续显示摘要' : '在工作间隙提示'}
                        <i />
                      </span>
                      <small>
                        {v
                          ? '有待处理事项时显示在输入框上方。'
                          : '标记文件已查看时汇总待处理事项。'}
                      </small>
                    </button>
                  ))}
                </div>
                <h3>
                  提醒预览 <small>{continuousSummary ? '有新待处理时' : '标记文件已查看后'}</small>
                </h3>
                <div className="pref-preview">
                  <div>
                    <Inbox size={16} />
                    <b>{desktop.merge ? '2 项待处理' : '1 项待处理'}</b>
                    <span>
                      1 个问题{desktop.merge ? ' · 1 项命令许可' : ''}
                      {desktop.completed ? ' · 1 个会话已完成' : ''}
                    </span>
                    <strong>查看 ›</strong>
                  </div>
                  <div>
                    输入消息…
                    <ArrowUp size={16} />
                  </div>
                </div>
                <h3>并发任务</h3>
                <div className="pref-group">
                  <Row title="合并待处理提醒">
                    <Toggle
                      label="合并待处理提醒"
                      checked={desktop.merge}
                      change={(merge) => change({ merge })}
                    />
                  </Row>
                  <Row title="在摘要中显示已完成的会话数">
                    <Toggle
                      label="显示已完成的会话数"
                      checked={desktop.completed}
                      change={(completed) => change({ completed })}
                    />
                  </Row>
                </div>
                <p className="pref-note">
                  <Info size={14} />
                  只在应用内提示。逐项显示时，点「稍后再看」可暂缓当前一项。
                </p>
              </>
            )}
            {page === 'Agent 与模型' && <AgentSettings nav={nav} draft={draft} update={update} />}
            {page === '项目与会话' && (
              <>
                <h3>会话偏好</h3>
                <div className="pref-group">
                  <Row title="默认工作模式" note="新建会话从单个 Agent 开始。">
                    <strong>单个 Agent</strong>
                  </Row>
                  <Row title="导入的历史会话" note="移入项目后仍保留 Agent 来源。">
                    <Choice
                      label="导入的历史会话"
                      value={desktop.historyExpanded ? '默认展开' : '默认折叠'}
                      options={['默认折叠', '默认展开']}
                      select={(v) => change({ historyExpanded: v === '默认展开' })}
                    />
                  </Row>
                </div>
                <h3>工作区</h3>
                <div className="pref-group">
                  <Row
                    title="优先使用独立工作树"
                    note="新建自动轮询会话时默认勾选，可在发送前调整。"
                  >
                    <Toggle
                      label="优先使用独立工作树"
                      checked={desktop.isolated}
                      change={(isolated) => change({ isolated })}
                    />
                  </Row>
                  <button
                    className="pref-link"
                    disabled={changed}
                    onClick={() => nav.show('space')}
                  >
                    <FolderKanban size={17} />
                    查看归档与空间回收
                    <ArrowUpRight size={16} />
                  </button>
                </div>
                <p className="pref-note">
                  <Info size={14} />
                  {changed
                    ? '请先完成或取消本次编辑，再进入归档与回收。'
                    : '回收前会检查未提交的更改和仍在使用的工作树。'}
                </p>
              </>
            )}
            {page === '个人资料' && (
              <>
                <h3>本地用户</h3>
                <div className="pref-group">
                  <Row title="显示名称" note="显示在工作台的左下角。">
                    <input
                      className="pref-name"
                      aria-label="显示名称"
                      maxLength={36}
                      value={desktop.displayName}
                      onChange={(e) => change({ displayName: e.target.value })}
                    />
                  </Row>
                </div>
              </>
            )}
            {page === '关于 Argus' && (
              <>
                <div className="pref-about">
                  <img src={brand} width="72" alt="" />
                  <h2>Argus</h2>
                  <small>Windows · {import.meta.env.VITE_ARGUS_VERSION ?? '0.6.0.77'} · Mock</small>
                </div>
                <div className="pref-group">
                  <Row title="本地演示" note="使用预设数据演示对话、工具记录与代码变更。">
                    <MessageSquare size={18} />
                  </Row>
                  <Row
                    title="运行范围"
                    note="不会启动真实 Agent、运行命令、打开外部应用或修改代码仓库。"
                  >
                    <SquareTerminal size={18} />
                  </Row>
                  <Row
                    title="本地数据"
                    note="Windows 客户端在用户目录的 .argus 中保存 SQLite 数据和日志。"
                  >
                    <FolderKanban size={18} />
                  </Row>
                </div>
              </>
            )}
          </div>
          <footer>
            {page !== '关于 Argus' && (
              <button className="pref-reset" disabled={busy} onClick={reset}>
                <RotateCcw size={14} />
                恢复本页默认值
              </button>
            )}
            {invalid && <small role="status">{invalid}</small>}
            <button disabled={busy} onClick={close}>
              取消
            </button>
            <button
              className="primary"
              disabled={nav.disabled || !!invalid}
              onClick={() => nav.applySettings(original, draft)}
            >
              完成
            </button>
          </footer>
        </div>
      </div>
    </Dialog>
  )
}
