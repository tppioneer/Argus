import { RefreshCw } from 'lucide-react'
import { useDirectory } from '../client/directory.js'
import { AgentIcon } from './Agent.js'
import { Dropdown, type Option } from './Dropdown.js'
import { EffortPicker, effortOptions } from './EffortPicker.js'
import './composer.css'

type Props = {
  agent: string
  agents?: string[]
  chooseAgent?: (id: string) => void
  label: string
  model: string
  models: Option[]
  chooseModel?: (value: string) => void
  automatic: boolean
  busy: boolean
  locked?: string
  levels?: readonly string[]
  native?: string
  preference?: string
  override?: string
  change: (value: string) => void
  reason?: string
  retry?: () => void
}

export function ModelControl({
  agent,
  agents = [agent],
  chooseAgent,
  label,
  model,
  models,
  chooseModel,
  automatic,
  busy,
  locked,
  levels,
  native,
  preference,
  override,
  change,
  reason,
  retry,
}: Props) {
  const { labels, draftLabel } = useDirectory()
  const options = effortOptions(levels)
  const selected =
    options.find((o) => o.value === override) ?? options.find((o) => o.value === preference)
  const name = automatic ? 'AUTO' : (models.find((o) => o.value === model)?.label ?? model)
  const caption = options.length === 1 ? options[0]?.label : (selected?.label ?? '默认')
  const editable = !!chooseModel && !locked
  const choices =
    editable && models.length ? models : [{ value: model, label: automatic ? '自动轮询' : name }]
  return (
    <div className="model-control" title={locked}>
      <Dropdown
        placement="floating"
        label={label}
        heading="模型"
        value={model}
        options={choices}
        select={(v) => {
          if (editable) chooseModel(v)
        }}
        busy={busy}
        triggerLabel={
          <>
            <AgentIcon id={agent} size={18} />
            <span className="model-caption">{name}</span>
            {!automatic && !!options.length && <span className="level-caption">· {caption}</span>}
          </>
        }
        side={
          <div className="model-agents" role="group" aria-label="会话 Agent">
            {(agents.includes(agent) ? agents : [agent, ...agents]).map((id) => {
              const title = chooseAgent ? draftLabel(id) : labels[id] || id
              return (
                <button
                  type="button"
                  key={id}
                  title={title}
                  aria-label={title}
                  aria-pressed={agent === id}
                  disabled={!chooseAgent || busy}
                  onClick={() => {
                    if (agent !== id) chooseAgent?.(id)
                  }}
                >
                  <AgentIcon id={id} size={20} />
                </button>
              )
            })}
          </div>
        }
        footer={
          !automatic && (options.length > 0 || retry || reason) ? (
            <EffortPicker
              key={agent + model}
              model={model}
              options={options}
              native={native}
              value={selected?.value}
              overridden={!!override}
              busy={busy}
              select={change}
              reason={reason}
              retry={retry}
            />
          ) : undefined
        }
      />
    </div>
  )
}
export function autoChoice(value = 'auto'): Option {
  return { value, label: '自动轮询', icon: <RefreshCw size={14} /> }
}
