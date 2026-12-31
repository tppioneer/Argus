import { AgentIcon } from './Agent.js'
import { Dropdown } from './Dropdown.js'
import { useDirectory } from '../client/directory.js'


type Choice = { id: string; value: string; label?: string }
export function AgentChoice({
  value,
  items,
  busy,
  select,
  worker = false,
}: {
  value: string
  items: Choice[]
  busy: boolean
  select: (v: string) => void
  worker?: boolean
}) {
  const {labels: programNames} = useDirectory()
  const selected = items.some((i) => i.value === value)
  return (
    <Dropdown
      label={worker ? '子 Agent' : '会话 Agent'}
      heading={worker ? '执行者' : '选择本机执行者'}
      value={value}
      select={select}
      busy={busy}
      placement="floating"
      triggerLabel={!selected ? (programNames[value] || 'Codex') + '（暂不可用）' : undefined}
      prefix={
        !selected ? <AgentIcon id={programNames[value] ? value : 'codex'} size={16} /> : undefined
      }
      options={items.map((i) => ({
        value: i.value,
        label: i.label || programNames[i.id] || i.id,
        icon: <AgentIcon id={i.id} size={16} />,
        hint:
          i.id === 'opencode'
            ? 'Run 无交互授权通道，需要确认时请选 OpenCode ACP'
            : worker
              ? '原生执行权限 · 按子任务独立确认'
              : '原生执行权限 · 需要授权时在会话内确认',
      }))}
    />
  )
}
