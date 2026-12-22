import { useEffect, useState } from 'react'
import { host } from '../client/projectBots.js'
import { ProductDetail, HistoryOptions, type ProductModels } from './ProductDetail.js'
import { Dropdown } from './Dropdown.js'
import { InstallationPanel } from './AgentCapabilities.js'
import { useInstallation } from '../client/capabilities.js'
type Probe = ReturnType<typeof useInstallation>
export type AgentSettings = {
  Products?: Record<string, ProductModels> | null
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
  form,
  edit,
  save,
}: {
  codex: Probe
  open: Probe
  project: string
  preferences: AgentSettings
  form: AgentSettings
  edit: (value: AgentSettings) => void
  save: (p: AgentSettings) => void
}) {
  const [note, tell] = useState('')
  const [detail, show] = useState(false)
  const [login, set] = useState('')
  useEffect(() => set(''), [codex.info?.Path])
  async function importHistory() {
    try {
      const value = { ...preferences, Index: form.Index, Scope: form.Scope }
      await host('SavePreferences', value)
      save(value)
      tell('已导入 ' + (await host<number>('ImportHistory', project)) + ' 个本地会话')
    } catch (e) {
      tell(String(e))
    }
  }
  if (detail)
    return (
      <ProductDetail
        id="codex"
        title="Codex"
        defaultAgent
        back={() => show(false)}
        models={codex.info?.Models || []}
        source={codex.info?.ModelSource}
        current={codex.info?.DefaultModel}
        profile={form.Products?.codex || {}}
        update={(codex) => edit({ ...form, Products: { ...form.Products, codex } })}
      >
        <HistoryOptions
          index={form.Index}
          scope={form.Scope}
          change={(Index, Scope) => edit({ ...form, Index, Scope })}
          submit={importHistory}
          note={note}
        />
      </ProductDetail>
    )
  return (
    <section className="history-config">
      <InstallationPanel product="codex" name="Codex" probe={codex} expanded />
      <div>
        <button className="guide" onClick={() => show(true)}>
          管理 Codex 模型
        </button>
        {codex.info?.DefaultModel || '本机默认模型'}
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
      <InstallationPanel product="opencode" name="OpenCode" probe={open} />
      <label>
        OpenCode 默认模型{' '}
        {open.info?.Models?.length ? (
          <Dropdown
            label="OpenCode 默认模型"
            heading="本机模型"
            busy={false}
            value={form.OpenModel || open.info.Models[0] || ''}
            options={[
              ...new Set([...(form.OpenModel ? [form.OpenModel] : []), ...open.info.Models]),
            ].map((value) => ({ label: value, value }))}
            select={(OpenModel) => edit({ ...form, OpenModel })}
          />
        ) : (
          <input
            placeholder="provider/model"
            value={form.OpenModel}
            onChange={(e) => edit({ ...form, OpenModel: e.target.value.trim() })}
          />
        )}
      </label>
      <small>使用 OpenCode 本机授权。仅发送对话文本，不启用工具。</small>
      {additionalPrograms.map((id) => (
        <Program key={id} id={id} />
      ))}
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
      if (p) await probe.scan(true)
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
