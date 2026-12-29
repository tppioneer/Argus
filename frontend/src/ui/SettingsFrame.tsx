import { useState, useEffect, type ReactNode } from 'react'
import {
  Bell,
  Bot as AgentSymbol,
  Check,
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
  Sun,
  X,
} from 'lucide-react'
import { useDisplay } from './Display.js'
import { DisplaySettings, sizeError } from './DisplaySettings.js'
import { displayDefaults, type Preferences } from '../contracts/local.js'
import { Dialog } from './Controls.js'
import { Dropdown } from './Dropdown.js'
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
    '安装 指引 DeepSeek Harness DSH Antigravity agy ZCode 接入 Codex OpenCode 模型池 429 限流 登录 自动轮询 并发 名额 调度 历史索引',
  ],
  ['项目与会话', FolderKanban, '默认工作模式 导入历史 折叠 工作树 归档 回收'],
  ['关于 Argus', Info, '版本 Windows 本地 模拟'],
  ['个人资料', Pencil, '用户 显示名称 昵称 账户'],
] as const
export type Page = (typeof pages)[number][0]
type Theme = Preferences['theme']
const themes = [
  ['light', '浅色', Sun],
  ['dark', '深色', Moon],
  ['system', '跟随系统', Monitor],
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
        <div className="pref-themes">
          {themes.map(([id, title, Icon]) => (
            <button key={id} aria-pressed={theme === id} onClick={() => preview(id)}>
              <span className={'theme-frame ' + id}>
                <span className="theme-demo">
                  <i />
                  <i />
                  <i />
                </span>
                {theme === id && <Check size={18} />}
              </span>
              <span>
                <Icon size={15} />
                {title}
              </span>
            </button>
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
  page: Page
  choose: (p: Page) => void
  displayName?: string
  busy: boolean
  close: () => void
  done: () => void
  disabled?: boolean
  reset?: () => void
  invalid?: string
  children: ReactNode
}) {
  const [query, search] = useState('')
  const display = useDisplay()
  const { preview } = display
  const [original] = useState(display.value)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => () => preview(undefined), [preview])
  const blocked = busy || saving
  const problem = sizeError(display.value) || invalid || error
  function edit(value: typeof displayDefaults) {
    setError('')
    preview(value)
  }
  async function apply() {
    if (display.value !== original) {
      setSaving(true)
      try {
        await display.save(display.value)
      } catch {
        setError('显示设置未保存，请重试')
        return
      } finally {
        setSaving(false)
      }
    }
    done()
  }
  const visible = pages.filter(([name, , keywords]) =>
    (name + ' ' + keywords).toLowerCase().includes(query.toLowerCase().trim()),
  )
  function go(name: Page) {
    choose(name)
    search('')
  }
  return (
    <Dialog title="设置" custom close={close} busy={blocked}>
      <div className="settings-center" data-display-page={page === '显示与窗口' || undefined}>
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
                if (e.nativeEvent.isComposing) return
                if (e.key === 'Enter' && visible[0]) go(visible[0][0])
                // WebView2 otherwise consumes Escape to clear a non-empty search field.
                if (e.key === 'Escape') {
                  e.preventDefault()
                  if (!busy) close()
                }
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
            <button aria-label="关闭设置" disabled={blocked} onClick={close}>
              <X size={16} />
            </button>
          </header>
          <div className="pref-scroll" key={page} inert={saving}>
            {page === '显示与窗口' ? (
              <DisplaySettings value={display.value} change={edit} />
            ) : (
              children
            )}
          </div>
          <footer>
            {reset && page !== '关于 Argus' && (
              <button
                className="pref-reset"
                disabled={blocked}
                onClick={page === '显示与窗口' ? () => edit(displayDefaults) : reset}
              >
                <RotateCcw size={14} />
                {page === 'Agent 与模型' ? '重置新会话默认值' : '恢复本页默认值'}
              </button>
            )}
            {problem && <small role="status">{problem}</small>}
            <button disabled={blocked} onClick={close}>
              取消
            </button>
            <button
              className="primary"
              disabled={blocked || disabled || !!invalid || !!sizeError(display.value)}
              onClick={apply}
            >
              完成
            </button>
          </footer>
        </div>
      </div>
    </Dialog>
  )
}
