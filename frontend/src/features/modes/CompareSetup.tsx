import type { Agent, OpenPage, Activity } from './types'
import gemini from '@lobehub/icons-static-svg/icons/gemini-color.svg'
import DirectSetup, { catalogById } from './DirectSetup'
import { guardrailsEnabled } from '../guardrails/config'

const participants: Agent[] = [
  catalogById.codex,
  catalogById.claude,
  {
    id: 'gemini',
    name: 'Gemini CLI',
    vendor: 'Google',
    icon: gemini,
    tint: '#edf3ff',
    models: ['Gemini 3.1 Pro', 'Gemini 3 Flash'],
  },
]
const tasks = {
  compare: '给项目概览页加一张 API 用量卡片，展示近 7 天的调用量和环比变化。',
  team: '帮我接入 GitHub 登录，更新登录页并补齐测试。',
}

// Reopen the illustrated sessions without overwriting locally saved Agent preferences.
export default function ExampleSetup({
  mode,
  open,
  activity,
}: {
  mode: keyof typeof tasks
  open: OpenPage
  activity: Activity
}) {
  return (
    <DirectSetup
      activity={activity}
      startSession={guardrailsEnabled}
      sampleAgents={guardrailsEnabled ? undefined : participants}
      initialTask={tasks[mode]}
      initialMode={mode}
      open={open}
    />
  )
}
