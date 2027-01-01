import { useDirectory } from '../client/directory.js'
import { useEffect, useState } from 'react'
import { Check, SlidersHorizontal } from 'lucide-react'
import { agentNames } from '../client/extensions.js'
import type { ProjectBot } from '../client/projectBots.js'
import { useBotPort } from './BotPort.js'
import { Dialog } from './Controls.js'
import { Dropdown } from './Dropdown.js'

type Selection = Pick<ProjectBot, 'HostModel' | 'WorkerPools'>

export function BotModels({
  bot,
  channels,
  close,
  save,
}: {
  bot: ProjectBot
  channels: string[]
  close: () => void
  save: (selection: Selection) => Promise<void>
}) {
  const host = useBotPort()
  const owner = bot.HostAgent || 'codex'
  const [pinned, pin] = useState(bot.HostModel || '')
  const [pools, change] = useState(bot.WorkerPools ?? {})
  const { product } = useDirectory()
  const [selected, choose] = useState(product(owner))
  const [saving, busy] = useState(false)
  const [error, report] = useState('')
  const [inventory, update] = useState<Record<string, string[] | null>>({})
  const products = [...new Set([product(owner), ...channels.map(product), ...Object.keys(pools)])]
  const worker =
    selected === 'opencode' && channels.includes('opencode-acp') ? 'opencode-acp' : selected
  const same = selected === product(owner)
  const current = pools[selected] ?? []
  const models = inventory[same ? 'host' : worker]
  const choices = inventory.host ?? []
  useEffect(() => {
    let live = true
    function load(key: string, agent: string, path: string) {
      if (inventory[key] !== undefined) return
      host<string[]>('BotModelChoices', agent, path)
        .then((rows) => {
          if (live) update((old) => ({ ...old, [key]: rows ?? [] }))
        })
        .catch(() => {
          if (live) update((old) => ({ ...old, [key]: null }))
        })
    }
    load('host', owner, bot.Program)
    if (!same) load(worker, worker, '')
    return () => {
      live = false
    }
  }, [host, owner, bot.Program, worker, same])

  function select(rows: string[]) {
    const next = { ...pools }
    if (rows.length) next[selected] = rows
    else delete next[selected]
    change(next)
  }
  return (
    <Dialog title="Bot 模型设置" close={close} busy={saving}>
      <div className="grant-editor">
        <div className="grant-note">
          <b>
            <SlidersHorizontal size={16} />
            {bot.Name || '新 Bot'} · {agentNames[owner]}
          </b>
          <div>
            主控负责对话和汇总。子任务按所选模型的空闲程度分配，负载相同时依次轮询。已启用主动工作的
            Bot 更改模型后需要重新核对工作范围。
          </div>
        </div>
        <div className="bot-pair">
          <div>
            主控模型
            <Dropdown
              label="主控模型"
              heading="固定用于对话和汇总"
              busy={saving}
              value={pinned}
              select={pin}
              options={[
                { value: '', label: '沿用 Agent 设置' },
                ...[...new Set([...choices, ...(pinned ? [pinned] : [])])].map((value) => ({
                  value,
                  label: value,
                  description:
                    inventory.host !== undefined && !choices.includes(value)
                      ? '待重新检测'
                      : undefined,
                })),
              ]}
            />
          </div>
          <div>
            子 Agent
            <Dropdown
              label="子 Agent 轮询池"
              heading="按 Agent 配置"
              busy={saving}
              value={selected}
              select={choose}
              options={products.map((value) => ({
                value,
                label: agentNames[value] ?? value,
                description: pools[value]?.length
                  ? '已选 ' + pools[value].length + ' 个模型'
                  : '沿用 Agent 设置',
              }))}
            />
          </div>
        </div>
        <div className="grant-list bot-model-list">
          <section>
            <div className="grant-head">
              <b>{agentNames[selected]} · 子任务轮询池</b>
              <span>{current.length ? '已选 ' + current.length + ' 项' : '沿用 Agent 设置'}</span>
              {!!current.length && (
                <button disabled={saving} onClick={() => select([])}>
                  清空
                </button>
              )}
            </div>
            {models === undefined && <p>正在读取模型…</p>}
            {models !== undefined && !models?.length && (
              <p>暂无可选模型，请在「Agent 与模型」中检查接入。</p>
            )}
            {[...new Set([...(models ?? []), ...current])].map((name) => {
              const checked = current.includes(name)
              return (
                <button
                  key={name}
                  className="grant-tool"
                  role="checkbox"
                  aria-checked={checked}
                  disabled={saving}
                  onClick={() =>
                    select(checked ? current.filter((v) => v !== name) : [...current, name])
                  }
                >
                  <span>{checked && <Check size={14} />}</span>
                  <b>{name}</b>
                  <small>
                    {models !== undefined && !models?.includes(name)
                      ? '待重新检测'
                      : same && pinned === name
                        ? '主控模型'
                        : checked
                          ? '顺序 ' + (current.indexOf(name) + 1)
                          : ''}
                  </small>
                </button>
              )
            })}
          </section>
        </div>
        <span className="grant-crumb">
          每个 Agent 单独保存。清空后沿用该 Agent 设置。更改只影响后续分配。
        </span>
        {error && <p role="alert">{error}</p>}
      </div>
      <div className="review-actions grant-footer">
        <button disabled={saving} onClick={close}>
          取消
        </button>
        <button
          className="primary"
          disabled={saving}
          onClick={async () => {
            busy(true)
            try {
              await save({ HostModel: pinned, WorkerPools: pools })
            } catch (e) {
              report(String(e))
            } finally {
              busy(false)
            }
          }}
        >
          {bot.ID ? '保存更改' : '完成选择'}
        </button>
      </div>
    </Dialog>
  )
}
