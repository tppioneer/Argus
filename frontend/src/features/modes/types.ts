import type { Dispatch, SetStateAction } from 'react'
import type { AssignedAgent } from './sessionPool'

export type Agent = {
  id: string
  name: string
  vendor: string
  icon: string
  tint: string
  models: string[]
}
export type AgentPreference = { models: string[]; main: string }
export type HistoryScope = 'projects' | 'all' | 'off'
export type Profile = {
  connected: string[]
  defaultId: string | null
  logged: boolean
  prefs: Record<string, AgentPreference>
  historyScope?: HistoryScope
}
export type Mode = 'single' | 'compare' | 'team'
export type Plan = {
  threadId?: number
  id?: number
  ended?: boolean
  project: string
  draft: string
  effort: string
  mode: Mode
  leader?: string
  assignments: AssignedAgent[]
  attachment?: string
  nonGit?: boolean
}
export type Activity = [Plan[], Dispatch<SetStateAction<Plan[]>>]
export type OpenPage = (route: string) => void
