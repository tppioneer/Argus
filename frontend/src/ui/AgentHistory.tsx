import { NativeHistory } from './NativeHistory.js'
import { useEffect, useState } from 'react'
import { host } from '../client/projectBots.js'
import { HistoryOptions, type ProductModels } from './ProductDetail.js'
import { LiveModels, type Pool } from './LiveModels.js'
import type { LiveSession } from '../client/live.js'
import { ProductCenter, type Product } from './ProductCenter.js'
import { InstallationPanel } from './AgentCapabilities.js'
import { usable, useInstallation } from '../client/capabilities.js'
type Probe = ReturnType<typeof useInstallation>
export type AgentSettings = {
  Products?: Record<string, ProductModels> | null
  DefaultAgent?: string
  ModelMode?: string
  Web?: string
  Markdown?: string
  DisplayName?: string
  ExpandHistory?: boolean
  OpenModel: string
  Index: boolean
  Scope: string
}
export function AgentHistory({
  catalogTarget,
  pool,
  sessions,
  codex,
  open,
  project,
  preferences,
  form,
  edit,
  save,
}: {
  catalogTarget?: string
  pool: Pool
  sessions: LiveSession[]
  codex: Probe
  open: Probe
  project: string
  preferences: AgentSettings
  form: AgentSettings
  edit: (value: AgentSettings) => void
  save: (p: AgentSettings) => void
}) {
  const [note, tell] = useState('')
  const probes = {
    codex,
    opencode: open,
    'opencode-acp': useInstallation('opencode-acp'),
    agy: useInstallation('agy'),
    zcode: useInstallation('zcode'),
    dsh: useInstallation('dsh'),
  }
  const [initial] = useState<string[]>(() =>
    JSON.parse(localStorage.getItem('argus-agents') || '[]'),
  )
  const preferred = form.DefaultAgent || initial[0]?.replace('-acp', '') || 'codex'
  const vendors = {
    codex: 'OpenAI',
    zcode: 'Z.ai',
    dsh: 'DeepSeek',
    agy: 'Google',
    opencode: 'OpenCode',
  }

  const [login, set] = useState('')
  useEffect(() => set(''), [codex.info?.Path])
  async function importHistory() {
    try {
      const value = { ...preferences, Index: form.Index, Scope: form.Scope }
      await host('SavePreferences', value)
      save(value)
      const { Imported, Skipped } = await host<{ Imported: number; Skipped: number }>(
        'ImportHistoryReport',
        project,
      )
      const summary = Imported ? '已导入 ' + Imported + ' 个本地会话' : '没有新增本地会话'
      tell(
        Skipped
          ? summary +
              '。已跳过 ' +
              Skipped +
              ' 个匹配项目的文件，无法完整读取会话或未识别到可读消息。'
          : summary,
      )
    } catch (e) {
      tell(String(e))
    }
  }
  const products: Product[] = (Object.keys(vendors) as (keyof typeof vendors)[]).map((id) => {
    const probe = probes[id]
    const secondary = id === 'opencode' ? probes['opencode-acp'] : undefined
    const info = probe.info && usable(probe.info) ? probe.info : secondary?.info || probe.info
    const profile = form.Products?.[id] || {}
    const connected = !!info && usable(info)
    const ready = connected && !profile.Disconnected
    const models = [
      ...new Set([
        ...(info?.Models || []),
        ...(info?.DefaultModel ? [info.DefaultModel] : []),
        ...(secondary?.info?.Models || []),
        ...Object.keys(profile.Extra || {}).sort(),
        ...(id === 'codex'
          ? pool.Models
          : id === 'opencode' && form.OpenModel
            ? [form.OpenModel]
            : []),
      ]),
    ]
    const update = (value: ProductModels) =>
      edit({
        ...form,
        Products: { ...form.Products, [id]: value },
        ...(value.Disconnected && preferred === id
          ? {
              DefaultAgent:
                Object.entries(probes).find(
                  ([k, v]) =>
                    k.replace('-acp', '') !== id &&
                    v.info &&
                    usable(v.info) &&
                    !form.Products?.[k.replace('-acp', '')]?.Disconnected,
                )?.[0] || '',
            }
          : {}),
        ...(id === 'opencode'
          ? {
              OpenModel:
                value.Default ||
                (form.OpenModel && !value.Disabled?.includes(form.OpenModel) ? form.OpenModel : ''),
            }
          : {}),
      })
    const title = programNames[id]!
    return {
      id,
      title,
      vendor: vendors[id],
      models,
      profile,
      current: id === 'opencode' ? form.OpenModel || models[0] : info?.DefaultModel,
      source: info?.ModelSource,
      ready,
      update,
      status: probe.loading
        ? '检测中'
        : connected
          ? '已检测'
          : info
            ? '需检查配置'
            : '未检测到 CLI',
      connect:
        connected && !ready ? (
          <button className="guide" onClick={() => update({ ...profile, Disconnected: false })}>
            接入 {title}
          </button>
        ) : undefined,
      disconnect: ready ? () => update({ ...profile, Disconnected: true }) : undefined,
      details: (
        <>
          <NativeHistory
            key={id + project}
            agent={id === 'opencode' ? 'opencode-acp' : id}
            program={
              ready || (id === 'agy' && info?.Protocol === 'ACP v1' && !profile.Disconnected)
                ? secondary?.info?.Path || info?.Path || ''
                : ''
            }
            project={project}
          />
          {id === 'codex' && (
            <HistoryOptions
              index={form.Index}
              scope={form.Scope}
              change={(Index, Scope) => edit({ ...form, Index, Scope })}
              submit={importHistory}
              note={note}
            />
          )}
          <details className="product-diagnostics" open={!ready}>
            <summary>安装与诊断</summary>
            {id === 'codex' ? (
              <>
                <InstallationPanel product="codex" name="Codex" probe={codex} expanded />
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
              </>
            ) : id === 'opencode' ? (
              <>
                <InstallationPanel name="OpenCode" product="opencode" probe={open} />
                <Program
                  id="opencode-acp"
                  probe={probes['opencode-acp']}
                  changed={() => void open.scan(true)}
                />
              </>
            ) : (
              <Program id={id} probe={probe} />
            )}
          </details>
        </>
      ),
    }
  })
  return (
    <ProductCenter
      catalogTarget={catalogTarget}
      products={products}
      preferred={preferred}
      select={(DefaultAgent) => edit({ ...form, DefaultAgent })}
      mode={form.ModelMode || 'auto'}
      changeMode={(ModelMode) => edit({ ...form, ModelMode })}
      pool={(add) => (
        <LiveModels
          products={products}
          preferred={preferred}
          pool={pool}
          sessions={sessions}
          openModel={form.OpenModel}
          add={add}
        />
      )}
      busy={Object.values(probes).some((p) => p.loading)}
      rescan={() => Object.values(probes).forEach((p) => void p.scan(true))}
      add={(id, m, vendor) => {
        const p = products.find((p) => p.id === id)!
        p.update({
          ...p.profile,
          Extra: { ...p.profile.Extra, [m]: vendor },
          Pool: p.profile.Pool
            ? [...p.profile.Pool, m]
            : id === 'codex' && pool.Models.length
              ? [...pool.Models, m]
              : null,
          Default: p.profile.Default || (!p.models.length ? m : ''),
        })
      }}
    />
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
function Program({
  id,
  probe,
  changed,
}: {
  id: (typeof additionalPrograms)[number]
  probe: Probe
  changed?: () => void
}) {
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
      if (p) {
        await probe.scan(true)
        changed?.()
      }
    } catch (e) {
      tell(String(e))
    }
  }
  return (
    <details open className="native-program">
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
