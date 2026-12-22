import { useEffect, useState } from 'react'
import { host } from '../client/projectBots.js'
import { Dropdown } from './Dropdown.js'
import { InstallationPanel } from './AgentCapabilities.js'
import { useInstallation } from '../client/capabilities.js'
type Probe = ReturnType<typeof useInstallation>
export type AgentSettings = {
  Web?: string
  Markdown?: string
  DisplayName?: string
  ExpandHistory?: boolean
  OpenModel: string
  Index: boolean
  Scope: string
}
export function AgentHistory({
  codex,
  open,
  project,
  preferences,
  save,
}: {
  codex: Probe
  open: Probe
  project: string
  preferences: AgentSettings
  save: (p: AgentSettings) => void
}) {
  const [form, edit] = useState(preferences),
    [note, tell] = useState(''),
    [login, set] = useState('')
  useEffect(() => {
    edit(preferences)
  }, [preferences])
  async function persist(scan = false) {
    try {
      await host('SavePreferences', form)
      save(form)
      tell(
        scan
          ? '已导入 ' + (await host<number>('ImportHistory', project)) + ' 个本地会话'
          : '已保存',
      )
    } catch (e) {
      tell(String(e))
    }
  }
  return (
    <section className="history-config">
      <InstallationPanel product="codex" name="Codex" probe={codex} expanded />
      <div>
        本机默认模型 ·{' '}
        <button
          className="guide"
          disabled={!codex.info?.Path}
          onClick={() =>
            host<string>('LoginState', codex.info!.Path)
              .then(set)
              .catch(() => set('状态待核对'))
          }
        >
          检查登录状态
        </button>{' '}
        {login}
      </div>
      <label>
        <input
          type="checkbox"
          checked={form.Index}
          onChange={(e) => edit({ ...form, Index: e.target.checked })}
        />{' '}
        允许索引本机 Codex 历史
      </label>
      <div>
        <Dropdown
          label="历史范围"
          heading="仅匹配项目目录"
          value={form.Scope || 'current'}
          busy={!form.Index}
          options={[
            { value: 'current', label: '当前项目' },
            { value: 'all', label: '全部已添加项目' },
          ]}
          select={(Scope) => edit({ ...form, Scope })}
        />
        <button className="guide" disabled={!form.Index} onClick={() => persist(true)}>
          保存并导入
        </button>
      </div>
      <small>手动导入只读对话副本。关闭后保留已导入会话。</small>
      <InstallationPanel product="opencode" name="OpenCode" probe={open} />
      <label>
        OpenCode 默认模型{' '}
        <input
          placeholder="provider/model"
          value={form.OpenModel}
          onChange={(e) => edit({ ...form, OpenModel: e.target.value.trim() })}
        />
      </label>
      <small>使用 OpenCode 本机授权。仅发送对话文本，不启用工具。</small>
      {additionalPrograms.map((id) => (
        <Program key={id} id={id} />
      ))}
      <div>
        <button onClick={() => edit(preferences)}>取消更改</button>{' '}
        <button className="guide" onClick={() => persist()}>
          保存接入设置
        </button>{' '}
        {note}
      </div>
    </section>
  )
}

export const programNames: Record<string, string> = {
  codex: 'Codex',
  opencode: 'OpenCode',
  'opencode-acp': 'OpenCode ACP',
  dsh: 'DeepSeek Harness',
  agy: 'Antigravity',
  zcode: 'ZCode',
}
const additionalPrograms = ['opencode-acp', 'dsh', 'agy', 'zcode'] as const
function Program({ id }: { id: (typeof additionalPrograms)[number] }) {
  const probe = useInstallation(id)
  const [desktop, set] = useState(false),
    [note, tell] = useState('')
  useEffect(() => {
    void host<boolean>('DesktopPresent', id)
      .then(set)
      .catch(() => set(false))
  }, [id, probe.list])
  async function choose() {
    tell('')
    try {
      const p = await host<string>('PickProgram', id)
      if (p) await probe.scan(true, p)
    } catch (e) {
      tell(String(e))
    }
  }
  return (
    <details className="native-program">
      <summary>
        {programNames[id]} ·{' '}
        {probe.loading
          ? '检测中'
          : probe.info?.Features.Text
            ? '支持对话'
            : probe.info
              ? '查看诊断'
              : desktop
                ? '已安装桌面版，未检测到 ' + programNames[id] + ' CLI'
                : '未检测到 CLI'}
      </summary>
      <InstallationPanel
        product={id === 'opencode-acp' ? 'opencode' : id}
        name={programNames[id] || id}
        probe={probe}
      />
      {id === 'agy' && probe.info?.Protocol && (
        <>
          <p>专用配置保存在 ~/.gemini/argus-acp，不覆盖已有设置。</p>
          <button
            className="guide"
            onClick={async () => {
              try {
                await host('PrepareAntigravity', probe.info?.Path)
                tell('已准备专用权限配置。在终端登录后重新检测。')
                await probe.scan(true)
              } catch (e) {
                tell(String(e))
              }
            }}
          >
            准备专用配置
          </button>
          {probe.info.Models?.length ? <p>可用模型 · {probe.info.Models.join('、')}</p> : null}
        </>
      )}
      <button className="guide" onClick={choose}>
        指定 CLI 路径
      </button>
      {id === 'agy' && <p>先准备专用配置，确认需要登录后再在终端执行登录命令。</p>}
      {id === 'zcode' && (
        <p>指定独立包的 bin/zcode.mjs。请在当前 PowerShell 窗口配置独立数据目录后设置模型。</p>
      )}
      {id === 'dsh' && <p>在 PowerShell 检查 DEEPSEEK_API_KEY 是否存在。更新后请重启 Argus。</p>}
      {id === 'opencode-acp' && <p>与 OpenCode 共用 CLI，需支持 acp --pure。</p>}
      {note}
    </details>
  )
}
