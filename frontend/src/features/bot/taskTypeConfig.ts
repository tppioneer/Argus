import codex from '@lobehub/icons-static-svg/icons/openai.svg'
import claude from '@lobehub/icons-static-svg/icons/claude-color.svg'
import zcode from '@lobehub/icons-static-svg/icons/zai.svg'
import openCode from '@lobehub/icons-static-svg/icons/opencode.svg'
import deepSeek from '@lobehub/icons-static-svg/icons/deepseek-color.svg'
import organization from '../modes/enterprise.svg'
import { guardrailsEnabled } from '../guardrails/config'
import { enterprise } from './guardedRoutes'
export type AgentInfo = { name: string; icon: string }
export const agents: AgentInfo[] = [
  ...(guardrailsEnabled ? [{ name: enterprise, icon: organization }] : []),
  { name: 'Codex', icon: codex },
  { name: 'Claude Code', icon: claude },
  { name: 'OpenCode', icon: openCode },
  { name: 'ZCode', icon: zcode },
  { name: 'DeepSeek Harness', icon: deepSeek },
]
export const agent = (name: string) => agents.find((a) => a.name === name)
