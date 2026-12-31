import { useDirectory } from '../client/directory.js'
import dsh from '@lobehub/icons-static-svg/icons/deepseek-color.svg'
import agy from '@lobehub/icons-static-svg/icons/antigravity-color.svg'
import zcode from '@lobehub/icons-static-svg/icons/zai.svg'
import open from '@lobehub/icons-static-svg/icons/opencode.svg'
import codex from '@lobehub/icons-static-svg/icons/openai.svg'
import { Bot } from 'lucide-react'
export function AgentIcon({ id, size = 17 }: { id: string; size?: number }) {
  const key = useDirectory().owners.get(id)?.IconKey ?? id
  const icon = ({ dsh, agy, zcode } as Record<string, string>)[key]
  if (icon)
    return (
      <img
        className={key === 'zcode' ? 'codex' : ''}
        width={size}
        height={size}
        alt=""
        src={icon}
      />
    )
  if (key !== 'codex' && key !== 'opencode') return <Bot size={size} />
  return (
    <img className="codex" width={size} height={size} alt="" src={key === 'codex' ? codex : open} />
  )
}
