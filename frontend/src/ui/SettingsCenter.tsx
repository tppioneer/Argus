import { PerformanceSettings } from './PerformanceSettings.js'
import { useSceneDraft, ScenePicker } from './ScenePicker.js'
import { NativeHistory } from './NativeHistory.js'
import { ProductCenter, type Product } from './ProductCenter.js'
import { useState } from 'react'
import {
  ArrowUpRight,
  FolderKanban,
  Info,
  Inbox,
  MessageSquare,
  SquareTerminal,
  ArrowUp,
} from 'lucide-react'
import { defaults } from '../client/actions.js'
import { agentName, modelsFor, openCodeModels, type Agent } from '../client/agents.js'
import { mockLevels } from './mockLevels.js'
import { PoolRows } from './LiveModels.js'
import { modelUsage, inspectPool, occupancy } from '../client/pool.js'
import {
  desktopDefaults,
  settingsDraft,
  openCodePool,
  type SettingsDraft,
} from '../client/settings.js'
import type { DesktopSettings, HistoryScope, PoolSettings } from '../contracts/argus.js'
import { AgentIcon } from './Agent.js'
import {
  SettingsFrame,
  GeneralSettings,
  Timing,
  Row,
  Choice,
  Toggle,
  type Page,
} from './SettingsFrame.js'
import { ScheduleLog } from './ScheduleLog.js'
import type { Navigation } from './useNavigation.js'
import brand from './Argus.svg'
type Theme = SettingsDraft['theme']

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
  const products: Product[] = (['codex', 'opencode'] as const).map((id) => {
    const scope = desktop.history[id]
    const setHistory = (next: HistoryScope) =>
      update({ desktop: { ...desktop, history: { ...desktop.history, [id]: next } } })
    const choices = id === 'codex' ? modelsFor(nav.state, id) : openCodeModels
    const config = draft[id]
    return {
      id,
      title: agentName(id),
      vendor: id === 'codex' ? 'OpenAI' : 'OpenCode',
      ready: !!config,
      status: '已检测 · 模拟',
      models: config ? choices : [],
      source: '模拟数据',
      canSteer: true,
      rotation: config?.enabled,
      reasoning: Object.fromEntries(choices.map((m) => [m, mockLevels(m)])),
      profile: {
        Default: desktop.defaultModel,
        Disabled: [],
        ...desktop.composer?.[id],
      },
      update: (profile) => {
        if (!config) return
        const enabled = (profile.Pool === null ? choices : (profile.Pool ?? config.enabled)).filter(
          (m) => !profile.Disabled?.includes(m),
        )
        update({
          [id]: { enabled, limit: Math.max(1, Math.min(enabled.length, config.limit)) },
          desktop: {
            ...desktop,
            defaultModel: profile.Default || '',
            composer: {
              ...desktop.composer,
              [id]: {
                Disabled: profile.Disabled,
                Efforts: profile.Efforts,
                SteerOnEnter: profile.SteerOnEnter,
              },
            },
          },
        })
      },
      details: (
        <>
          <NativeHistory key={id} agent={id} program="" project="" mock />
          <h3>模拟索引</h3>
          <div className="pref-group">
            <Row title="在本机建立会话索引" note="仅索引模拟历史。停用后保留已导入的记录。">
              <Toggle
                label={agentName(id) + ' 历史索引'}
                checked={scope !== 'off'}
                change={(on) => setHistory(on ? 'existing' : 'off')}
              />
            </Row>
            <Row title="同步范围">
              <div className="scope-segment">
                {(['existing', 'all'] as const).map((option) => (
                  <button
                    key={option}
                    disabled={scope === 'off'}
                    aria-pressed={scope === option}
                    onClick={() => setHistory(option)}
                  >
                    {option === 'existing' ? '仅现有项目' : '含后续项目'}
                  </button>
                ))}
              </div>
            </Row>
          </div>
        </>
      ),
      connect: !config ? (
        <div className="library-settings">
          <div>
            <label>
              <input type="checkbox" checked={index} onChange={(e) => check(e.target.checked)} />
              同时索引两个 Agent 的模拟历史
            </label>
            <button
              className="guide"
              aria-label="接入 OpenCode"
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
              接入
            </button>
          </div>
        </div>
      ) : undefined,
    }
  })
  return (
    <ProductCenter
      products={products}
      prediction={desktop.prediction}
      predict={(prediction) => update({ desktop: { ...desktop, prediction } })}
      preferred={
        desktop.defaultModel && openCodeModels.includes(desktop.defaultModel) ? 'opencode' : 'codex'
      }
      mode={desktop.defaultModel ? 'fixed' : 'auto'}
      select={(id) =>
        update({
          desktop: {
            ...desktop,
            defaultModel: draft[id === 'opencode' ? 'opencode' : 'codex']?.enabled[0] || '',
          },
        })
      }
      changeMode={(mode) =>
        update({
          desktop: {
            ...desktop,
            defaultModel: mode === 'fixed' ? draft.codex.enabled[0] || '' : '',
          },
        })
      }
      pool={
        <>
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
            · 模拟环境　优先分配空闲模型，数量相同时轮询。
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
          <PoolRows
            id={active}
            models={models}
            selected={enabled}
            next={inspectPool(nav.state, Date.now(), active).model}
            loads={Object.fromEntries(models.map((m) => [m, occupancy(nav.state, m)]))}
            vendor={() => agentName(active)}
            status={(m) => modelUsage(nav.state, m)}
            toggle={(id, checked) => {
              const ids = models.filter((m) => (id === m ? checked : enabled.includes(m)))
              change({ enabled: ids, limit: Math.min(ids.length, Math.max(1, limit)) })
            }}
          />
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
        </>
      }
    />
  )
}

export function SettingsCenter({ nav, preview }: { nav: Navigation; preview: (t: Theme) => void }) {
  const [original, baseline] = useState(() => settingsDraft(nav.state, nav.prefs))
  const [draft, set] = useState(original)
  const decoration = useSceneDraft()
  const [seenAgent, rememberAgent] = useState(false)
  const [page, choose] = useState<Page>(nav.panel === 'profile' ? '个人资料' : '常规')
  const { desktop, apps, continuousSummary } = draft
  const { busy, close } = nav
  const changed = JSON.stringify(draft) !== JSON.stringify(original)
  const invalid =
    desktop.prediction?.Enabled && !desktop.prediction.Route
      ? '请在 Agent 与模型中选择可用的预测模型'
      : !desktop.displayName.trim()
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
        decoration.reset()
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
          desktop: {
            ...desktop,
            history: initial.history,
            defaultModel: '',
            prediction: undefined,
          },
        })
        break
      }
    }
  }
  return (
    <SettingsFrame
      dirty={changed || decoration.dirty}
      page={page}
      choose={(p) => {
        if (p === 'Agent 与模型') rememberAgent(true)
        choose(p)
      }}
      displayName={desktop.displayName}
      busy={busy || decoration.loading}
      close={close}
      reset={reset}
      invalid={invalid}
      disabled={nav.disabled}
      done={async (leave) => {
        if (!decoration.commit() || !(await nav.applySettings(original, draft, leave))) return false
        baseline(draft)
        return true
      }}
    >
      {page === '常规' && (
        <>
          <GeneralSettings
            decoration={<ScenePicker model={decoration} />}
            theme={draft.theme}
            apps={apps}
            preview={(theme) => update({ theme })}
            change={(key, v) => update({ apps: { ...apps, [key]: v } })}
          />
          <h3>启动与窗口</h3>
          <div className="pref-group pref-start">
            <Row title="启动时打开">
              <Choice
                label="启动时打开"
                options={['继续上次的会话', '项目会话列表']}
                value={desktop.startup === 'resume' ? '继续上次的会话' : '项目会话列表'}
                select={(v) => change({ startup: v === '项目会话列表' ? 'projects' : 'resume' })}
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
          <Timing
            continuousSummary={continuousSummary}
            select={(v) => update({ continuousSummary: v })}
          />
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
      {(seenAgent || page === 'Agent 与模型') && (
        <div hidden={page !== 'Agent 与模型'}>
          <AgentSettings nav={nav} draft={draft} update={update} />
        </div>
      )}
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
            <Row title="优先使用独立工作树" note="新建自动轮询会话时默认勾选，可在发送前调整。">
              <Toggle
                label="优先使用独立工作树"
                checked={desktop.isolated}
                change={(isolated) => change({ isolated })}
              />
            </Row>
            <button className="pref-link" disabled={changed} onClick={() => nav.show('space')}>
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
            <small>Windows · {import.meta.env.VITE_ARGUS_VERSION ?? '0.6.0.251'} · Mock</small>
          </div>
          <div className="pref-group">
            <Row title="本地演示" note="使用预设数据演示对话、工具记录与代码变更。">
              <MessageSquare size={18} />
            </Row>
            <Row title="运行范围" note="不会启动真实 Agent、运行命令、打开外部应用或修改代码仓库。">
              <SquareTerminal size={18} />
            </Row>
            <Row
              title="本地数据"
              note="Windows 客户端在用户目录的 .argus 中保存 SQLite 数据和日志。"
            >
              <FolderKanban size={18} />
            </Row>
          </div>
          <PerformanceSettings />
        </>
      )}
    </SettingsFrame>
  )
}
