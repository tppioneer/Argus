import open from '@lobehub/icons-static-svg/icons/opencode.svg'
import codex from '@lobehub/icons-static-svg/icons/openai.svg'
import type { Agent } from '../client/agents.js'
export function AgentIcon({ id, size = 17 }: { id: Agent; size?: number }) {
  return (
    <img className="codex" width={size} height={size} alt="" src={id === 'codex' ? codex : open} />
  )
}
