import openai from '@lobehub/icons-static-svg/icons/openai.svg'
import claude from '@lobehub/icons-static-svg/icons/claude-color.svg'
import { assignments } from './catalog'
export * from './catalog'

export const agents = [
  { name: '企业 Agent', icon: '', routes: assignments },
  { name: 'Codex', icon: openai, routes: [assignments[2]] },
  { name: 'Claude Code', icon: claude, routes: [assignments[3]] },
]
