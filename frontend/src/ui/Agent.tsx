import open from '@lobehub/icons-static-svg/icons/opencode.svg'
import codex from '@lobehub/icons-static-svg/icons/openai.svg'
import { Bot } from 'lucide-react'
export function AgentIcon({ id, size = 17 }: { id: string; size?: number }) {
  if (id !== 'codex' && !id.startsWith('opencode')) return <Bot size={size} />
  return (
    <img className="codex" width={size} height={size} alt="" src={id === 'codex' ? codex : open} />
  )
}
