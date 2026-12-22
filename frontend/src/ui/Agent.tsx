import dsh from '@lobehub/icons-static-svg/icons/deepseek-color.svg'
import agy from '@lobehub/icons-static-svg/icons/antigravity-color.svg'
import zcode from '@lobehub/icons-static-svg/icons/zai.svg'
import open from '@lobehub/icons-static-svg/icons/opencode.svg'
import codex from '@lobehub/icons-static-svg/icons/openai.svg'
import { Bot } from 'lucide-react'
export function AgentIcon({ id, size = 17 }: { id: string; size?: number }) {
  const icon = ({ dsh, agy, zcode } as Record<string, string>)[id]
  if (icon)
    return (
      <img className={id === 'zcode' ? 'codex' : ''} width={size} height={size} alt="" src={icon} />
    )
  if (id !== 'codex' && !id.startsWith('opencode')) return <Bot size={size} />
  return (
    <img className="codex" width={size} height={size} alt="" src={id === 'codex' ? codex : open} />
  )
}
