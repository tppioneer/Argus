import type { Agent, AgentPreference } from './types'
import type { SessionPool } from './sessionPool'

type PickerProps = {
  agents: Agent[]
  current: Agent
  focused: Agent
  focus: (id: string) => void
  currentModel: string
  enabled: AgentPreference
  select: (model: string) => void
  pool: SessionPool
  menu: boolean
  toggle: () => void
  manage: () => void
}
import { Check, ChevronDown, ChevronRight, Repeat2, SlidersHorizontal } from 'lucide-react'
import { AUTO } from './sessionPool'
import './modelPicker.css'

export function ModelPicker({
  agents,
  current,
  focused,
  focus,
  currentModel,
  enabled,
  select,
  pool,
  menu,
  toggle,
  manage,
}: PickerProps) {
  const auto = currentModel === AUTO
  const selected = focused === current
  const chosen = selected && auto
  return (
    <div className="dr-relative">
      <button
        className={'dr-picked ' + (menu ? 'open' : '') + (auto ? ' dr-rotate' : '')}
        aria-label="选择 Agent 和模型"
        aria-expanded={menu}
        onClick={toggle}
      >
        <img src={current.icon} alt="" width={17} height={17} />
        {current.name}
        <i />
        {auto && <Repeat2 size={15} />}
        {currentModel}
        <ChevronDown size={15} />
      </button>
      {menu && (
        <div className="dr-palette">
          <div className="dr-source">
            <span>已接入的 Agent</span>
            {agents.map((a) => (
              <button
                key={a.id}
                onClick={() => focus(a.id)}
                onFocus={() => focus(a.id)}
                className={focused === a ? 'active' : ''}
              >
                <img src={a.icon} alt="" width={18} height={18} />
                {a.name}
                <ChevronRight size={15} />
              </button>
            ))}
          </div>
          <div className="dr-target">
            <span>{focused.name} 的模型</span>
            <button
              className={'dr-auto' + (chosen ? ' current' : '')}
              aria-pressed={chosen}
              aria-label={AUTO}
              onClick={() => select(AUTO)}
            >
              <Repeat2 size={16} />
              {AUTO}
              <em>优先分配空闲模型</em>
              {chosen && <Check size={16} />}
            </button>
            {pool.models.map((m) => {
              const checked = selected && currentModel === m.name
              return (
                <button
                  key={m.name}
                  className={'dr-option' + (checked ? ' current' : '')}
                  aria-label={m.name}
                  aria-pressed={checked}
                  onClick={() => select(m.name)}
                >
                  {m.name}
                  {checked ? (
                    <Check size={15} />
                  ) : chosen && m === pool.next ? (
                    <small>预计使用</small>
                  ) : m.name === enabled.main && !chosen ? (
                    <small>默认</small>
                  ) : null}
                  <em className={m.active ? '' : 'dr-idle'}>
                    {m.active ? m.active + ' 个会话' : '空闲'}
                  </em>
                </button>
              )
            })}
          </div>
          <button className="dr-shortcut" onClick={manage}>
            <SlidersHorizontal size={15} />
            管理 Agent 和模型
            <ChevronRight size={14} />
          </button>
        </div>
      )}
    </div>
  )
}
