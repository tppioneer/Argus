import { useState } from 'react'
import type { Preferences } from '../contracts/local.js'
import { Dialog } from './Controls.js'
import { Dropdown } from './Dropdown.js'
import { host } from '../client/projectBots.js'
import type { AgentSettings } from './AgentHistory.js'
const pages = [
  ['常规', '外观 主题 亮色 深色 浏览器 网址 网页 打开方式 Markdown Chrome VS Code'],
  [
    'Agent 与模型',
    '安装 指引 Codex OpenCode DeepSeek Harness DSH Antigravity agy ZCode 接入 模型池 限流 429 登录 模型目录 历史索引',
  ],
  ['通知与专注', '决定 提醒'],
  ['项目与会话', '工作树 Worktree 默认 导入 历史'],
  ['个人资料', '名称 用户'],
  ['关于 Argus', 'Windows 版本'],
]
type Theme = Preferences['theme']
export function LiveSettings({
  children,
  preferences,
  save,
  theme,
  apply,
  timing,
  reminder,
  close,
}: {
  children: React.ReactNode
  preferences: AgentSettings
  save: (p: AgentSettings) => void
  theme: Theme
  apply: (t: Theme) => void
  timing: string
  reminder: (t: string) => void
  close: () => void
}) {
  const [query, search] = useState(''),
    [index, select] = useState(1),
    [mode, setMode] = useState(theme),
    [when, setWhen] = useState(timing)
  const [form, edit] = useState(preferences),
    [error, report] = useState('')
  const hits = pages
    .map((page, i) => ({ label: page[0], i, words: page.join(' ').toLowerCase() }))
    .filter((p) => p.words.includes(query.toLowerCase().trim()))
  const current = hits.some((h) => h.i === index) ? index : hits[0]?.i
  const preview = (t: Theme) => {
    document.documentElement.dataset.theme =
      t === 'system' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : t
  }
  const cancel = () => {
    preview(theme)
    close()
  }
  async function done() {
    const value = {
      ...preferences,
      DisplayName: form.DisplayName,
      Web: form.Web,
      Markdown: form.Markdown,
      ExpandHistory: form.ExpandHistory,
    }
    try {
      await host('SavePreferences', value)
      save(value)
      localStorage.setItem('argus-focus', when)
      reminder(when)
      apply(mode)
      close()
    } catch (e) {
      report(String(e))
    }
  }
  return (
    <Dialog title="设置" close={cancel}>
      <div className="live-center">
        <nav>
          <input
            value={query}
            aria-label="搜索设置"
            placeholder="搜索设置"
            onChange={(e) => search(e.target.value)}
          />
          {hits.map(({ label, i }) => (
            <button key={i} aria-pressed={i === current} onClick={() => select(i)}>
              {label}
            </button>
          ))}
        </nav>
        <div className="live-config" key={current}>
          {current === undefined ? <p>没有匹配的设置</p> : <h3>{pages[current]?.[0]}</h3>}
          {current === 0 && (
            <>
              <div>
                外观
                <Dropdown
                  label="主题"
                  heading="外观"
                  busy={false}
                  placement="below"
                  value={mode}
                  options={[
                    { value: 'system', label: '跟随系统' },
                    { value: 'light', label: '浅色' },
                    { value: 'dark', label: '深色' },
                  ]}
                  select={(v) => {
                    setMode(v as Theme)
                    preview(v as Theme)
                  }}
                />
              </div>
              <div>
                网页
                <Dropdown
                  label="网页"
                  heading="打开网址"
                  busy={false}
                  value={form.Web || 'system'}
                  options={[
                    { value: 'system', label: 'Windows 默认' },
                    { value: 'chrome', label: 'Google Chrome' },
                  ]}
                  select={(Web) => edit({ ...form, Web })}
                />
              </div>
              <div>
                Markdown
                <Dropdown
                  label="Markdown"
                  heading="打开文档"
                  busy={false}
                  value={form.Markdown || 'system'}
                  options={[
                    { value: 'system', label: 'Windows 默认' },
                    { value: 'vscode', label: 'Visual Studio Code' },
                  ]}
                  select={(Markdown) => edit({ ...form, Markdown })}
                />
              </div>
              <small>只在 Argus 中生效。代码文件在对话右侧只读预览。</small>
            </>
          )}
          {current === 1 && children}
          {current === 2 && (
            <>
              <div>
                待处理摘要
                <Dropdown
                  label="提醒时机"
                  heading="通知与专注"
                  busy={false}
                  value={when}
                  options={[
                    { value: 'gap', label: '工作间隙' },
                    { value: 'always', label: '持续显示' },
                  ]}
                  select={setWhen}
                />
              </div>
              <p>
                {when === 'gap'
                  ? '回复完成或标记已查看后提醒。全部等待时提前一次。'
                  : '持续显示等待中的决定摘要。'}
              </p>
            </>
          )}
          {current === 3 && (
            <>
              <p>默认单个 Agent · Bot 修改使用独立工作树</p>
              <label>
                <input
                  type="checkbox"
                  checked={!form.ExpandHistory}
                  onChange={(e) => edit({ ...form, ExpandHistory: !e.target.checked })}
                />{' '}
                新导入会话折叠到历史
              </label>
            </>
          )}
          {current === 4 && (
            <label>
              显示名称{' '}
              <input
                maxLength={32}
                value={form.DisplayName || ''}
                onChange={(e) => edit({ ...form, DisplayName: e.target.value })}
              />
            </label>
          )}
          {current === 5 && (
            <p>
              Argus · Windows x64 · 0.6.0.77
              <br />
              本机 Agent 独立运行。Mock 体验保留在单独的工作区。
            </p>
          )}
        </div>
      </div>
      <div className="review-actions center-footer">
        {error}
        <button onClick={cancel}>取消</button>
        <button className="primary" onClick={done}>
          完成
        </button>
      </div>
    </Dialog>
  )
}
