import { ToolNavigation } from './ToolNavigation.js'
import { useState, useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import {
  Bell,
  Bot as AgentSymbol,
  FolderKanban,
  Globe2,
  Info,
  FileText,
  Monitor,
  Moon,
  Pencil,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Puzzle,
  ArrowLeft,
} from 'lucide-react'
import { useDisplay } from './Display.js'
import { DisplaySettings, sizeError } from './DisplaySettings.js'
import { displayDefaults, type Preferences } from '../contracts/local.js'
import { Dialog } from './Controls.js'
import { Dropdown } from './Dropdown.js'
import { ToolCenter, type ToolProps } from './ToolCenter.js'
import './settings.css'

const pages = [
  [
    '常规',
    SlidersHorizontal,
    '外观 主题 装扮 雪景 ZIP 浅色 深色 跟随系统 打开方式 网页 浏览器 HTTP Markdown Chrome Edge VS Code 启动 窗口 退出',
  ],
  ['显示与窗口', Monitor, '阅读 排版 字号 界面 缩放 侧边栏 宽度 启动 窗口 大小 最大化'],
  ['通知与专注', Bell, '后台提醒 工作间隙 持续显示摘要 合并 已完成'],
  [
    'Agent 与模型',
    AgentSymbol,
    '安装 指引 DeepSeek Harness DSH Antigravity agy ZCode 接入 Codex OpenCode 模型池 429 限流 登录 自动轮询 并发 名额 调度 历史索引 预测 下一条消息',
  ],
  ['工具与技能', Puzzle, 'MCP 服务 Skill 技能 Plugin 插件 市场'],
  ['项目与会话', FolderKanban, '默认工作模式 导入历史 折叠 工作树 归档 回收'],
  ['关于 Argus', Info, '版本 Windows 本地 模拟 性能诊断 内存 CPU 日志 采样'],
  ['个人资料', Pencil, '用户 显示名称 昵称 账户'],
] as const
export type Page = (typeof pages)[number][0]
type Theme = Preferences['theme']
const themes = [
  ['light', '浅色'],
  ['dark', '深色'],
  ['system', '跟随系统'],
] as const
export function Row({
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
export function Toggle({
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
export function Choice({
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

export function GeneralSettings({
  theme,
  apps,
  preview,
  change,
  decoration,
  live = false,
}: {
  theme: Theme
  apps: { web: string; md: string }
  preview: (t: Theme) => void
  change: (key: 'web' | 'md', value: string) => void
  decoration?: ReactNode
  live?: boolean
}) {
  return (
    <>
      <h3>外观</h3>
      <div className="scene-appearance">
        <div className="pref-themes" role="radiogroup" aria-label="外观">
          {themes.map(([id, title]) => (
            <label key={id}>
              <input
                type="radio"
                name="argus-appearance"
                value={id}
                checked={theme === id}
                onChange={() => preview(id)}
              />
              {title}
            </label>
          ))}
        </div>
        {decoration}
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
                  live
                    ? ['系统默认', web ? 'Google Chrome' : 'Visual Studio Code']
                    : web
                      ? ['系统默认', 'Google Chrome', 'Microsoft Edge']
                      : ['系统默认', 'Visual Studio Code', '记事本']
                }
                value={apps[k]}
                select={(v) => change(k, v)}
              />
            </Row>
          )
        })}
      </div>
    </>
  )
}

export function Timing({
  continuousSummary,
  select,
}: {
  continuousSummary: boolean
  select: (v: boolean) => void
}) {
  return (
    <>
      <h3>后台提醒</h3>
      <div className="pref-timing">
        {[false, true].map((v) => (
          <button key={String(v)} aria-pressed={continuousSummary === v} onClick={() => select(v)}>
            <span>
              {v ? <Bell size={17} /> : <Moon size={17} />}
              {v ? '持续显示摘要' : '在工作间隙提示'}
              <i />
            </span>
            <small>
              {v ? '有待处理事项时显示在输入框上方。' : '标记文件已查看时汇总待处理事项。'}
            </small>
          </button>
        ))}
      </div>
    </>
  )
}

export function SettingsFrame({
  dirty,
  tools,
  page,
  choose,
  displayName,
  busy,
  close,
  done,
  disabled,
  reset,
  invalid,
  children,
}: {
  dirty: boolean
  tools?: ToolProps
  page: Page
  choose: (p: Page) => void
  displayName?: string
  busy: boolean
  close: () => void
  done: (leave: boolean) => Promise<boolean>
  disabled?: boolean
  reset?: () => void
  invalid?: string
  children: ReactNode
}) {
  const [query, search] = useState('')
  const display = useDisplay()
  const { preview } = display
  const [leaving, ask] = useState(false)
  const [target, jump] = useState({ tab: 0, key: 0, product: '' })
  const [actions, place] = useState<HTMLDivElement | null>(null)
  const [visited, visit] = useState(false)
  const scroll = useRef<HTMLDivElement>(null)
  const positions = useRef(new Map<string, number>())
  const root = useRef<HTMLElement>(null)
  const displayChanged = JSON.stringify(display.value) !== JSON.stringify(display.saved)
  const changed = dirty || displayChanged
  useLayoutEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    const body = root.current?.closest('.window')?.querySelector<HTMLElement>(':scope > .body')
    if (body) body.inert = true
    root.current?.focus()
    return () => {
      if (body) body.inert = false
      prev?.focus({ preventScroll: true })
    }
  }, [])
  useLayoutEffect(() => {
    if (scroll.current) scroll.current.scrollTop = positions.current.get(page) ?? 0
  }, [page])
  function back() {
    if (!blocked) {
      if (changed) ask(true)
      else close()
    }
  }

  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => () => preview(undefined), [preview])
  const blocked = busy || saving
  useEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (
        e.key !== 'Escape' ||
        e.defaultPrevented ||
        e.isComposing ||
        e.repeat ||
        document.querySelector('dialog[open]') ||
        root.current?.closest<HTMLElement>('.window')?.hidden
      )
        return
      e.preventDefault()
      if (query) search('')
      else back()
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  })
  const problem = sizeError(display.value) || invalid || error
  function edit(value: typeof displayDefaults) {
    setError('')
    preview(value)
  }
  async function apply(leave = false) {
    if (blocked || invalid || disabled || sizeError(display.value)) return
    setSaving(true)
    ask(false)
    try {
      if (displayChanged) await display.save(display.value)
      if (!(await done(leave))) setError('设置未保存，请检查当前内容')
      else setError('')
    } catch {
      setError('设置未保存，请重试')
    } finally {
      setSaving(false)
    }
  }
  const visible = pages.filter(([name, , keywords]) =>
    (name + ' ' + keywords).toLowerCase().includes(query.toLowerCase().trim()),
  )
  function go(name: Page, product = '') {
    if (scroll.current) positions.current.set(page, scroll.current.scrollTop)
    if (name === '工具与技能') {
      visit(true)
      if (query || product)
        jump({
          product,
          tab: /skill|技能/i.test(query) ? 1 : /插件|plugin/i.test(query) ? 2 : 0,
          key: target.key + 1,
        })
    }
    choose(name)
    search('')
  }
  return (
    <section className="settings-page" ref={root} tabIndex={-1} aria-label="设置">
      <div className="settings-crumb">
        设置　/　<b>{page}</b>
      </div>
      <div className="settings-center" data-display-page={page === '显示与窗口' || undefined}>
        <div className="pref-side">
          <button className="pref-back" onClick={back} disabled={blocked}>
            <ArrowLeft size={18} />
            返回工作区
          </button>
          <label className="pref-search">
            <Search size={16} />
            <input
              type="search"
              aria-label="搜索设置"
              placeholder="搜索设置"
              value={query}
              onChange={(e) => search(e.target.value)}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing) return
                if (e.key === 'Enter' && visible[0]) go(visible[0][0])
              }}
            />
          </label>
          <div className="pref-menu">
            {visible.map(([name, Icon]) =>
              name === '个人资料' && !query ? null : (
                <button
                  key={name}
                  className={name === '关于 Argus' && !query ? 'pref-about-link' : undefined}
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
              {displayName || '本地用户'}
              <small>本地用户</small>
            </span>
            <Pencil size={15} />
          </button>
        </div>
        <div className="pref-main">
          <header>
            <h2>{page}</h2>
            <div className="tool-slot" hidden={page !== '工具与技能'} ref={place} />
            {reset && page !== '关于 Argus' && page !== '工具与技能' && (
              <button
                title="恢复本页默认值"
                aria-label={page === 'Agent 与模型' ? '重置新会话默认值' : '恢复本页默认值'}
                disabled={blocked}
                onClick={page === '显示与窗口' ? () => edit(displayDefaults) : reset}
              >
                <RotateCcw size={15} />
              </button>
            )}
          </header>
          <div className="pref-scroll" ref={scroll} inert={saving}>
            {visited && (
              <div hidden={page !== '工具与技能'}>
                <ToolCenter actions={actions} {...tools} jump={target} />
              </div>
            )}
            {page === '显示与窗口' ? (
              <DisplaySettings value={display.value} change={edit} />
            ) : (
              <ToolNavigation.Provider value={(agent) => go('工具与技能', agent)}>
                {children}
              </ToolNavigation.Provider>
            )}
          </div>
          {(changed || problem) && (
            <footer>
              {' '}
              {problem && <small role="status">{problem}</small>}
              <button disabled={blocked} onClick={close}>
                取消
              </button>
              <button
                className="primary"
                disabled={blocked || disabled || !!invalid || !!sizeError(display.value)}
                onClick={() => void apply()}
              >
                完成
              </button>
            </footer>
          )}
        </div>
      </div>
      {leaving && (
        <Dialog title="保存设置？" close={() => ask(false)}>
          <p>偏好设置尚未保存。已确认的原生操作独立生效。</p>
          <footer>
            <button onClick={() => ask(false)}>继续编辑</button>
            <button onClick={close}>放弃修改</button>
            <button
              className="primary"
              disabled={blocked || disabled || !!invalid || !!sizeError(display.value)}
              onClick={() => void apply(true)}
            >
              保存并返回
            </button>
          </footer>
        </Dialog>
      )}
    </section>
  )
}
