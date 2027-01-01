import { useDirectory } from '../client/directory.js'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { ShieldAlert, ShieldCheck } from 'lucide-react'
import { host } from '../client/projectBots.js'
import { HistoryOptions, type ProductModels } from './ProductDetail.js'
import { LiveModels, routing, type Pool } from './LiveModels.js'
import type { LiveSession } from '../client/live.js'
import { ProductCenter, type Product } from './ProductCenter.js'
import { InstallationPanel, diagnosticLabel } from './AgentCapabilities.js'
import { usable, useInstallation } from '../client/capabilities.js'
import { Dialog } from './Controls.js'
import { Row, Toggle } from './SettingsFrame.js'
import { Dropdown } from './Dropdown.js'
import {
  accessDescriptions,
  accessLabel,
  accessModeList,
  isRiskyMode,
  isYoloMode,
  supportsAccessMode,
} from '../client/access.js'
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
type SettingsProps = {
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
}
export function AgentHistory(props: SettingsProps) {
  const ids = useDirectory()
    .channels.map((c) => c.ChannelID)
    .filter((id) => id !== 'codex' && id !== 'opencode')
  return (
    <ProbeList ids={ids} probes={{ codex: props.codex, opencode: props.open }} settings={props} />
  )
}

// Each channel has a separate hook lifetime even when a build adds products.
function ProbeList({
  ids,
  probes,
  settings,
}: {
  ids: string[]
  probes: Record<string, Probe>
  settings: SettingsProps
}) {
  const probe = useInstallation(ids[0]!)
  const all = { ...probes, [ids[0]!]: probe }
  return ids.length > 1 ? (
    <ProbeList ids={ids.slice(1)} probes={all} settings={settings} />
  ) : (
    <SettingsProducts {...settings} probes={all} />
  )
}
function SettingsProducts({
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
  probes,
}: SettingsProps & { probes: Record<string, Probe> }) {
  const { products: entries, labels: programNames, product: owner } = useDirectory()
  const [note, tell] = useState('')
  const [initial] = useState<string[]>(() =>
    JSON.parse(localStorage.getItem('argus-agents') || '[]'),
  )
  const preferred = form.DefaultAgent || owner(initial[0] || '') || 'codex'
  const [login, set] = useState('')
  const [pendingAccess, setPendingAccess] = useState<{
    id: string
    channel: string
    title: string
    mode: string
    apply: () => void
  }>()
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
  const products: Product[] = entries.map(({ ProductID: id, Vendor: vendor, Channels }) => {
    const probe = probes[id]!
    const secondary = Channels[1] ? probes[Channels[1].ChannelID] : undefined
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
                    owner(k) !== id &&
                    v.info &&
                    usable(v.info) &&
                    !form.Products?.[owner(k)]?.Disconnected,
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
    const channel = info?.Agent || id
    const savedAccess = profile.DefaultAccess || ''
    const savedAccessSupported =
      !savedAccess || !connected || supportsAccessMode(info, channel, savedAccess)
    const descriptions = accessDescriptions(channel)
    const accessChoices = accessModeList(channel, info?.AccessModes, true).map((value) => ({
      value: value || 'native',
      label: accessLabel(channel, value),
      description: descriptions[value || (channel === 'agy' ? 'native' : 'default')] || '',
      icon: isRiskyMode(value) ? <ShieldAlert size={15} /> : <ShieldCheck size={15} />,
    }))
    const accessSection = (
      <section className="product-access">
        <h3>新建会话默认权限</h3>
        <div className="pref-group">
          <div className="pref-row">
            <div>
              <strong>新会话默认权限</strong>
              <small>
                仅影响之后新建的普通会话，不改变已有会话、历史续聊、Bot 子任务或原端全局配置。
              </small>
            </div>
            {connected && info?.Features.SessionAccess && accessChoices.length > 1 ? (
              <Dropdown
                label={title + ' 新建会话默认权限'}
                heading="新建会话默认权限"
                placement="floating"
                busy={false}
                value={savedAccess && savedAccessSupported ? savedAccess : 'native'}
                options={accessChoices}
                select={(v) => {
                  const next = v === 'native' ? '' : v
                  if (isYoloMode(next) && next !== savedAccess) {
                    setPendingAccess({
                      id,
                      channel,
                      title,
                      mode: next,
                      apply: () => update({ ...profile, DefaultAccess: next }),
                    })
                  } else {
                    update({ ...profile, DefaultAccess: next })
                  }
                }}
              />
            ) : (
              <span className="product-access-readonly">
                {probe.loading ? '检测中…' : '由 Agent 管理权限'}
              </span>
            )}
          </div>
        </div>
        {savedAccess && connected && !savedAccessSupported && (
          <p className="pref-note access-warning" role="alert">
            当前安装不支持已保存的默认权限「{accessLabel(channel, savedAccess)}」。
            {info?.AccessIssue ? info.AccessIssue + '。' : ''}新建会话将沿用原生默认策略。
            <button
              type="button"
              className="link"
              onClick={() => update({ ...profile, DefaultAccess: '' })}
            >
              恢复默认
            </button>
          </p>
        )}
        {connected && !savedAccess && info?.AccessIssue && (
          <p className="product-note">{info.AccessIssue}</p>
        )}
      </section>
    )
    return {
      id,
      title,
      vendor,
      models,
      reasoning: { ...secondary?.info?.Reasoning, ...info?.Reasoning },
      rotation: routing(
        pool,
        id,
        models.filter((m) => !profile.Disabled?.includes(m)),
        profile,
        form.OpenModel,
      ).models,
      canSteer: !!(info?.Features.Steer || secondary?.info?.Features.Steer),
      profile,
      current: id === 'opencode' ? form.OpenModel || models[0] : info?.DefaultModel,
      source: secondary?.info?.ModelIssue || info?.ModelIssue || info?.ModelSource,
      ready,
      accessBadge:
        savedAccess && savedAccessSupported ? accessLabel(channel, savedAccess) : undefined,
      access: accessSection,
      composerOptions: id === 'codex' && (
        <Row
          title="预测下一条消息"
          note={
            connected && !info?.Features.ComposerPredictions
              ? '当前 Codex 未提供原生预测，请更新后再试。'
              : 'Codex 回答后可根据当前对话生成建议，可能消耗额外模型用量。按 Tab 填入草稿。'
          }
        >
          <Toggle
            label="预测下一条消息"
            checked={!!profile.ComposerPredictions}
            change={(on) => update({ ...profile, ComposerPredictions: on })}
          />
        </Row>
      ),
      update,
      status: probe.loading
        ? '检测中'
        : connected
          ? '已检测'
          : info
            ? info.SetupStage
              ? diagnosticLabel(info)
              : '需检查配置'
            : id === 'zcode'
              ? '未检测到 ZCode'
              : '未检测到 CLI',
      connect:
        connected && !ready ? (
          <button
            className="guide"
            aria-label={'接入 ' + title}
            onClick={() => update({ ...profile, Disconnected: false })}
          >
            接入
          </button>
        ) : undefined,
      disconnect: ready ? () => update({ ...profile, Disconnected: true }) : undefined,
      details: (
        <>
          {Channels.some((c) => c.Actions.includes('history')) && (
            <p className="pref-note">
              在项目栏点击「＋」→「从 Agent 同步项目」，按目录和来源选择会话。
            </p>
          )}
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
                  probe={probes['opencode-acp']!}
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
    <>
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
      {pendingAccess &&
        createPortal(
          <Dialog
            title={'默认启用 ' + accessLabel(pendingAccess.channel, pendingAccess.mode) + '？'}
            busy={false}
            close={() => setPendingAccess(undefined)}
          >
            <div className="access-confirm">
              <strong>
                {pendingAccess.title} · {accessLabel(pendingAccess.channel, pendingAccess.mode)}
              </strong>
              <p>{(accessDescriptions(pendingAccess.channel)[pendingAccess.mode] || '') + '。'}</p>
              <p>
                开启后，之后新建的 {pendingAccess.title}{' '}
                普通会话将默认使用该权限，可能读写工作区外文件、执行命令或减少确认。不会影响已有会话、历史续聊、Bot
                子任务、其他 Agent 或原端全局配置，发送前也可单次改回默认权限。
              </p>
            </div>
            <footer>
              <button data-initial-focus onClick={() => setPendingAccess(undefined)}>
                取消
              </button>
              <button
                className="primary"
                onClick={() => {
                  pendingAccess.apply()
                  setPendingAccess(undefined)
                }}
              >
                确认启用
              </button>
            </footer>
          </Dialog>,
          document.body,
        )}
    </>
  )
}

function Program({ id, probe, changed }: { id: string; probe: Probe; changed?: () => void }) {
  const { labels: programNames, product: owner } = useDirectory()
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
              : id === 'zcode'
                ? '未检测到可用安装'
                : desktop
                  ? '已安装桌面版，未检测到 ' + programNames[id] + ' CLI'
                  : '未检测到 CLI'}
      </summary>
      <InstallationPanel
        product={owner(id)}
        name={programNames[id] || id}
        expanded={id === 'agy'}
        probe={probe}
      />
      <button className="guide" onClick={choose}>
        {id === 'zcode' ? '指定 ZCode 程序' : '指定 CLI 路径'}
      </button>
      {id === 'agy' && !probe.loading && !!probe.info?.Models?.length && (
        <p className="agy-models">可用模型 · {probe.info.Models.join('、')}</p>
      )}
      {id === 'zcode' && (
        <p>
          优先使用桌面版，自动读取已配置的模型。可指定 ZCode.exe 或独立包
          bin/zcode.mjs。桌面版普通会话与 ZCode 共享，请勿同时操作同一会话。
        </p>
      )}
      {id === 'dsh' && <p>在 PowerShell 检查 DEEPSEEK_API_KEY 是否存在。更新后请重启 Argus。</p>}
      {id === 'opencode-acp' && <p>与 OpenCode 共用 CLI，需支持 acp --pure。</p>}
      {note}
    </details>
  )
}
