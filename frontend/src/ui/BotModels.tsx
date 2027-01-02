import { useDirectory } from '../client/directory.js'
import { useState, useEffect } from 'react'
import {
  Check,
  CircleHelp,
  Layers,
  MessagesSquare,
  Minus,
  Plus,
  RefreshCw,
  ChevronRight,
  CornerDownRight,
} from 'lucide-react'
import { agentNames } from '../client/extensions.js'
import type { ProjectBot, WorkerBinding } from '../client/projectBots.js'
import { useBotPort } from './BotPort.js'
import { Toggle } from './SettingsFrame.js'
import { ToolPicker } from './BotTools.js'
import { Dialog } from './Controls.js'
import { Dropdown, type Option } from './Dropdown.js'
import { AgentIcon } from './Agent.js'
import './execution.css'

const title = (id: string) => agentNames[id] || id
export function useChoices(agent: string, path: string) {
  const host = useBotPort()
  const [items, set] = useState<{ key: string; rows: string[] }>()
  const key = agent + '|' + path
  useEffect(() => {
    if (!agent) return
    let live = true
    host<string[]>('BotModelChoices', agent, path)
      .then((rows) => {
        if (live) set({ key, rows: rows ?? [] })
      })
      .catch(() => {
        if (live) set({ key, rows: [] })
      })
    return () => {
      live = false
    }
  }, [agent, path, host, key])
  return items?.key === key ? items.rows : undefined
}
function ModelChoice({
  rows,
  value,
  select,
  busy,
  live = false,
}: {
  rows?: string[]
  value: string
  select: (v: string) => void
  busy: boolean
  live?: boolean
}) {
  return (
    <Dropdown
      label="主控模型"
      heading={live ? '主控模型 · 本 Bot 后续调用' : '主控模型'}
      busy={busy || !rows}
      value={value}
      options={[
        { value: '', label: '沿用 Agent 设置' },
        ...[...new Set([...(rows || []), ...(value ? [value] : [])])].map((m) => ({
          value: m,
          label: m,
          disabled: !rows?.includes(m),
        })),
      ]}
      select={select}
    />
  )
}
export function BotRecipient({
  bot,
  busy,
  select,
}: {
  bot: ProjectBot
  busy: boolean
  select: (v: string) => void
}) {
  const id = bot.HostAgent || 'codex',
    rows = useChoices(id, bot.Program)
  return (
    <div className="exec-recipient">
      <small>主控</small>
      <AgentIcon id={id} />
      <b title={title(id)}>{title(id)}</b>
      <ModelChoice rows={rows} value={bot.HostModel || ''} select={select} busy={busy} live />
    </div>
  )
}
export function ExecutionSummary({ bot, open }: { bot: ProjectBot; open: () => void }) {
  const id = bot.HostAgent || 'codex',
    w = bot.Binding?.Agent
  return (
    <button type="button" className="exec-summary" onClick={open} aria-label="执行配置">
      <Layers size={19} />
      <span>
        <strong>执行配置</strong>
        <small>
          主控 <AgentIcon id={id} />
          {title(id)}　执行 {w ? title(w) : '跟随主控'}　并发 {bot.Limit || 3}
        </small>
      </span>
      <span>
        设置 <ChevronRight size={14} />
      </span>
    </button>
  )
}
export type ConfigSelection = Pick<
  ProjectBot,
  'HostAgent' | 'Program' | 'HostModel' | 'Binding' | 'WorkerPools' | 'Limit' | 'Execution'
>
export function BotModels({
  bot,
  channels,
  hosts,
  close,
  save,
  proactive,
}: {
  bot: ProjectBot
  channels: string[]
  hosts?: (Option & { agent: string })[]
  close: () => void
  save: (s: ConfigSelection) => Promise<void>
  proactive?: boolean
}) {
  const { product } = useDirectory()
  const [owner, setOwner] = useState(bot.HostAgent || 'codex'),
    [path, setPath] = useState(bot.Program),
    [model, pin] = useState(bot.HostModel || '')
  const [picking, pick] = useState(false)
  const [execution, configure] = useState({
    Autonomous: bot.Execution?.Autonomous ?? false,
    MCP: bot.Execution?.MCP || 'native',
    Tools: bot.Execution?.Tools || [],
    Instruction: bot.Execution?.Instruction || '',
  })
  const [worker, choose] = useState(bot.Binding?.Agent || '')
  const [limit, resize] = useState(bot.Limit || 3)
  const [saving, busy] = useState(false),
    [error, report] = useState('')
  const agent = worker || owner,
    key = product(agent)
  const [pools, setPools] = useState(bot.WorkerPools || {})
  const pool = pools[key] || []
  const [policy, method] = useState(bot.Binding?.Policy || (pool.length ? 'rotate' : 'inherit'))
  const [fixed, fix] = useState(bot.Binding?.Fixed || '')
  const workerPath = worker ? (bot.Binding?.Agent === worker ? bot.Binding.Program : '') : path
  const rows = useChoices(owner, path),
    models = useChoices(agent, workerPath)
  const available = [...new Set([...channels, owner, ...(worker ? [worker] : [])])]
  function reset() {
    configure({ ...execution, Autonomous: false, MCP: 'native', Tools: [] })
    method('inherit')
    fix('')
    report('')
  }
  async function finish() {
    const next = { ...pools }
    if (policy !== 'rotate') delete next[key]
    if (
      (policy === 'fixed' && !models?.includes(fixed)) ||
      (policy === 'rotate' && (!pool.length || pool.some((m) => !models?.includes(m))))
    ) {
      report('请从可用目录中选择子任务模型')
      return
    }
    const Binding: WorkerBinding = {
      Agent: worker,
      Program: worker ? workerPath : '',
      Policy: policy,
      Fixed: policy === 'fixed' ? fixed : '',
    }
    busy(true)
    try {
      await save({
        HostAgent: owner,
        Program: path,
        Binding,
        HostModel: model,
        WorkerPools: next,
        Limit: limit,
        Execution: hosts ? undefined : execution,
      })
    } catch (e) {
      report(String(e))
    } finally {
      busy(false)
    }
  }
  return (
    <>
      <Dialog title="执行配置" close={close} busy={saving}>
        <div className="exec-form exec-modal">
          <section>
            <div className="exec-heading">
              <MessagesSquare size={18} />
              <b>主控</b>
              <small>负责对话、分派和汇总</small>
            </div>
            <div className="bot-pair">
              <div>
                主控 Agent
                {hosts ? (
                  <Dropdown
                    label="主控 Agent"
                    heading="本机 Agent"
                    options={hosts}
                    busy={saving}
                    value={path}
                    prefix={<AgentIcon id={owner} />}
                    select={(v) => {
                      const h = hosts.find((x) => x.value === v)
                      if (!h) return
                      setPath(v)
                      setOwner(h.agent)
                      pin('')
                      if (!worker) reset()
                    }}
                  />
                ) : (
                  <div className="exec-owner">
                    <AgentIcon id={owner} />
                    {title(owner)}
                  </div>
                )}
              </div>
              <div>
                主控模型
                <ModelChoice value={model} select={pin} rows={rows} busy={saving} />
              </div>
            </div>
          </section>
          <section>
            <div className="exec-heading">
              <Layers size={18} />
              <b>子任务</b>
              <small>手动派发和主动接单共用</small>
            </div>
            <div className="bot-pair">
              <div>
                默认执行 Agent
                <Dropdown
                  label="默认执行 Agent"
                  heading="子任务执行者"
                  prefix={worker ? null : <CornerDownRight size={15} />}
                  value={worker}
                  busy={saving}
                  options={[
                    { value: '', label: '跟随主控 Agent' },
                    ...available.map((id) => ({
                      value: id,
                      label: title(id),
                      icon: <AgentIcon id={id} />,
                    })),
                  ]}
                  select={(v) => {
                    choose(v)
                    reset()
                  }}
                />
              </div>
              <div>
                子任务模型
                <Dropdown
                  label="子任务模型"
                  heading="模型策略"
                  value={policy}
                  busy={saving}
                  prefix={policy === 'rotate' ? <RefreshCw size={15} /> : null}
                  options={[
                    { value: 'inherit', label: '沿用 Agent 设置' },
                    { value: 'fixed', label: '固定模型' },
                    { value: 'rotate', label: '自动轮询' },
                  ]}
                  select={(v) => {
                    method(v)
                    report('')
                  }}
                />
              </div>
            </div>
            {policy === 'fixed' ? (
              <div className="exec-single">
                {title(agent)} 的模型
                <Dropdown
                  label="固定模型"
                  heading="仅使用所选模型"
                  value={fixed}
                  busy={saving || !models?.length}
                  options={(models || []).map((value) => ({ value, label: value }))}
                  select={fix}
                />
              </div>
            ) : policy === 'rotate' ? (
              <>
                <div className="exec-count">
                  {title(agent)} 的模型池
                  <small>
                    已选 {pool.length} / {models?.length || 0}
                  </small>
                </div>
                <div className="exec-pool">
                  {[...new Set([...(models || []), ...pool])].map((m) => (
                    <button
                      key={m}
                      role="checkbox"
                      aria-checked={pool.includes(m)}
                      disabled={saving}
                      onClick={() =>
                        setPools({
                          ...pools,
                          [key]: pool.includes(m) ? pool.filter((x) => x !== m) : [...pool, m],
                        })
                      }
                    >
                      <i>{pool.includes(m) && <Check size={13} />}</i>
                      {m}
                      {!models?.includes(m) && ' · 不可用'}
                    </button>
                  ))}
                </div>
                <small>优先分配给占用会话较少的模型，负载相同时依次轮询。</small>
              </>
            ) : (
              <div className="exec-help">
                <CircleHelp size={16} aria-hidden />
                <span>子任务将由 {title(agent)} 执行，使用该 Agent 的默认模型设置。</span>
              </div>
            )}
            {policy !== 'inherit' && !models?.length && (
              <small>{models ? '暂无可选模型，请检查 Agent 接入。' : '正在读取模型…'}</small>
            )}
          </section>
          {!hosts && (
            <section className="exec-native">
              <div className="exec-count">
                <div>
                  <b>自主执行</b>
                  <small>
                    {agent === 'opencode'
                      ? '当前通道仅支持材料分析'
                      : execution.Autonomous
                        ? agent === 'opencode-acp'
                          ? 'OpenCode ACP · 自动允许常规工程操作'
                          : '由子 Agent 自主执行 · 保存前核对权限'
                        : '使用常规权限，保留原生审批'}
                  </small>
                </div>
                {agent !== 'opencode' && (
                  <Toggle
                    label="自主执行"
                    checked={execution.Autonomous}
                    change={(v) => configure({ ...execution, Autonomous: v })}
                  />
                )}
              </div>
              <details>
                <summary>高级选项</summary>
                <small>
                  原生权限 ·{' '}
                  {execution.Autonomous
                    ? (
                        {
                          codex: '完全访问',
                          dsh: '完全访问',
                          'opencode-acp': '自动审批',
                          agy: 'YOLO',
                          zcode: 'YOLO',
                        } as Record<string, string>
                      )[agent]
                    : '常规'}
                  　仅在安装支持时启用
                </small>
                <div className="exec-count">
                  外部 MCP
                  {agent === 'codex' ? (
                    <Dropdown
                      heading="外部 MCP 范围"
                      busy={saving}
                      label="子任务外部 MCP"
                      value={execution.MCP}
                      options={[
                        { value: 'native', label: '跟随原生配置' },
                        { value: 'selected', label: '指定工具' },
                        { value: 'off', label: '关闭外部 MCP' },
                      ]}
                      select={(MCP) =>
                        configure({
                          ...execution,
                          MCP,
                          Tools: MCP === 'selected' ? execution.Tools : [],
                        })
                      }
                    />
                  ) : (
                    <span>跟随原生配置</span>
                  )}
                </div>
                {execution.MCP === 'selected' && (
                  <button className="exec-select-tools" onClick={() => pick(true)}>
                    选择工具 · 已选 {execution.Tools.length} 项
                  </button>
                )}
                <small>
                  {agent !== 'codex'
                    ? '仅提示约束 · 暂不支持强制工具清单'
                    : execution.MCP === 'native'
                      ? '继承子 Agent 的原生工具和技能'
                      : '原生强制 · 仅限制 MCP，不限制终端或网络'}
                </small>
                <textarea
                  aria-label="子任务执行偏好"
                  placeholder="补充执行偏好（可选）"
                  value={execution.Instruction}
                  onChange={(e) => configure({ ...execution, Instruction: e.target.value })}
                />
              </details>
            </section>
          )}
          <section className="grant-summary exec-count">
            <Layers size={18} />
            <div>
              最大并发数<small>此 Bot 最多同时执行 {limit} 项子任务，其余排队。</small>
            </div>
            <div className="exec-step">
              <button
                aria-label="减少并发"
                disabled={saving || limit <= 1}
                onClick={() => resize(limit - 1)}
              >
                <Minus size={14} />
              </button>
              {limit}
              <button
                aria-label="增加并发"
                disabled={saving || limit >= 8}
                onClick={() => resize(limit + 1)}
              >
                <Plus size={14} />
              </button>
            </div>
          </section>
          {!hosts && (
            <small className="exec-footnote">
              权限变更将请求停止旧执行，已完成的动作不会撤销。
              {proactive ? '修改接收方需核对主动工作范围。' : '模型变更仅影响后续分配。'}
            </small>
          )}
          {error && <p role="alert">{error}</p>}
        </div>
        <div className="exec-actions">
          <button disabled={saving} onClick={close}>
            取消
          </button>
          <button className="primary" disabled={saving} onClick={finish}>
            {hosts ? '完成' : proactive ? '下一步' : '保存更改'}
          </button>
        </div>
      </Dialog>
      {picking && (
        <ToolPicker
          worker
          bot={{ ...bot, ID: '', HostAgent: agent, Program: workerPath, Tools: execution.Tools }}
          project="子任务"
          close={() => pick(false)}
          save={async (Tools) => {
            configure({ ...execution, Tools })
            pick(false)
          }}
        />
      )}
    </>
  )
}
