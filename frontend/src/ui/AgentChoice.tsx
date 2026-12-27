import { AgentIcon } from './Agent.js'
import { Dropdown } from './Dropdown.js'
import { programNames } from './AgentHistory.js'

const chat: Record<string, string> = {
  codex: '支持只读对话、方案审批与独立工作区，写入与验证需另行确认。',
  agy: '支持对话与单次读取许可，不执行终端命令。',
  zcode: '桌面版共享普通会话，独立包支持文本分析。',
  dsh: '支持分析和提出修改，实际写入需批准。',
  'opencode-acp': '支持只读分析和受控修改，写入需批准。',
  opencode: '兼容模式，仅分析，不修改文件。',
}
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
        hint: worker
          ? ['codex', 'opencode-acp', 'dsh'].includes(i.id)
            ? '支持修改与测试，按批次授权执行'
            : '仅分析，不修改文件'
          : chat[i.id] || '仅分析，不修改文件',
      }))}
    />
  )
}
