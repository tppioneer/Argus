import { PerformanceSettings } from './PerformanceSettings.js'
import { useSceneDraft, ScenePicker } from './ScenePicker.js'
import { useState } from 'react'
import type { Preferences } from '../contracts/local.js'
import { SettingsFrame, GeneralSettings, Timing, Row, type Page } from './SettingsFrame.js'
import brand from './Argus.svg'
import { host } from '../client/projectBots.js'
import type { AgentSettings } from './AgentHistory.js'
type Theme = Preferences['theme']
export function LiveSettings({
  projects,
  initial,
  children,
  preferences,
  save,
  theme,
  apply,
  timing,
  reminder,
  close,
}: {
  projects: { ID: string; Name: string }[]
  initial?: Page
  children: (draft: AgentSettings, edit: (value: AgentSettings) => void) => React.ReactNode
  preferences: AgentSettings
  save: (p: AgentSettings) => void
  theme: Theme
  apply: (t: Theme) => void
  timing: string
  reminder: (t: string) => void
  close: () => void
}) {
  const decoration = useSceneDraft()
  const [seenAgent, rememberAgent] = useState(false)
  const [page, choose] = useState<Page>(initial ?? '常规')
  const [busy, setBusy] = useState(false)
  const [mode, setMode] = useState(theme)
  const [when, setWhen] = useState(timing)
  const [form, edit] = useState(preferences)
  const [error, report] = useState('')
  const preview = (t: Theme) => {
    setMode(t)
    document.documentElement.dataset.theme =
      t === 'system' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : t
  }
  const cancel = () => {
    preview(theme)
    close()
  }
  async function done(leave: boolean) {
    setBusy(true)
    try {
      await host('SavePreferences', form)
      if (!decoration.commit()) return false
      save(form)
      localStorage.setItem('argus-focus', when)
      reminder(when)
      apply(mode)
      if (leave) close()
      return true
    } catch (e) {
      report(String(e))
      return false
    } finally {
      setBusy(false)
    }
  }
  function reset() {
    report('')
    switch (page) {
      case 'Agent 与模型':
        edit({ ...form, DefaultAgent: '', ModelMode: 'auto', Prediction: undefined })
        break
      case '常规':
        decoration.reset()
        preview('system')
        edit({ ...form, Web: 'system', Markdown: 'system' })
        break
      case '通知与专注':
        setWhen('gap')
        break
      case '项目与会话':
        edit({ ...form, ExpandHistory: false })
        break
      case '个人资料':
        edit({ ...form, DisplayName: '' })
        break
    }
  }
  return (
    <SettingsFrame
      tools={{ projects }}
      dirty={
        decoration.dirty ||
        mode !== theme ||
        when !== timing ||
        JSON.stringify(form) !== JSON.stringify(preferences)
      }
      page={page}
      choose={(p) => {
        if (p === 'Agent 与模型') rememberAgent(true)
        choose(p)
        report('')
      }}
      displayName={form.DisplayName}
      invalid={
        form.Prediction?.Enabled && !form.Prediction.Route
          ? '请在 Agent 与模型中选择可用的预测模型'
          : ''
      }
      busy={busy || decoration.loading}
      close={cancel}
      done={done}
      reset={reset}
    >
      {error && (
        <p className="pref-note" role="alert">
          {error}
        </p>
      )}
      {page === '常规' && (
        <GeneralSettings
          decoration={<ScenePicker model={decoration} />}
          live
          theme={mode}
          preview={preview}
          apps={{
            web: form.Web === 'chrome' ? 'Google Chrome' : '系统默认',
            md: form.Markdown === 'vscode' ? 'Visual Studio Code' : '系统默认',
          }}
          change={(key, v) =>
            edit({
              ...form,
              ...(key === 'web'
                ? { Web: v === 'Google Chrome' ? 'chrome' : 'system' }
                : { Markdown: v === 'Visual Studio Code' ? 'vscode' : 'system' }),
            })
          }
        />
      )}
      {(seenAgent || page === 'Agent 与模型') && (
        <div hidden={page !== 'Agent 与模型'}>
          <div className="live-agents">{children(form, edit)}</div>
        </div>
      )}
      {page === '通知与专注' && (
        <>
          <Timing
            continuousSummary={when === 'always'}
            select={(v) => setWhen(v ? 'always' : 'gap')}
          />
          <p className="pref-note">
            {when === 'gap'
              ? '回复完成或标记已查看后提醒。全部等待时提前一次。'
              : '持续显示等待中的决定摘要。'}
          </p>
        </>
      )}
      {page === '项目与会话' && (
        <>
          <h3>会话偏好</h3>
          <div className="pref-group">
            <Row title="默认工作模式" note="Bot 修改使用独立工作树。">
              <strong>单个 Agent</strong>
            </Row>
            <Row title="项目同步" note="从项目栏加号添加来源，在项目页管理同步范围和自动同步。">
              <strong>按项目管理</strong>
            </Row>
          </div>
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
                maxLength={32}
                value={form.DisplayName || ''}
                onChange={(e) => edit({ ...form, DisplayName: e.target.value })}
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
            <small>Windows x64 · 0.6.0.251</small>
          </div>
          <div className="pref-group">
            <Row title="本机工作区" note="本机 Agent 独立运行，使用本机账号和授权。">
              Windows
            </Row>
            <Row title="Mock 体验" note="模拟数据保存在单独的工作区。">
              独立存储
            </Row>
          </div>
          <PerformanceSettings />
        </>
      )}
    </SettingsFrame>
  )
}
