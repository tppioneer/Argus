/** Data contracts for the offline task coordinator. Keep revisions scoped to one session. */
import type { Policy, Scope } from '../guardrails/policy'
export type Phase =
  | 'blocked'
  | 'queued'
  | 'ready'
  | 'project'
  | 'analysis'
  | 'review'
  | 'fix'
  | 'done'
  | 'answered'
  | 'declined'
export type Choice = { projectId: string | null; worker: string; models?: string[] }
export type Upload = { name: string; body: string }
export type Action =
  | { type: 'internal' }
  | { type: 'assign'; projectId: string }
  | { type: 'returned' | 'finish' }
  | { type: 'revise'; content: string }
  | { type: 'approve' | 'decline'; revision: number }
export interface Analysis {
  id: string
  title: string
  projectId: string | null
  worker: string
  model: string
  sessionId: string
  path: string | null
  cause?: string
  plan?: string
  check?: string
  files?: string[]
  result?: string
  tests?: number
}
export interface Session extends Analysis {
  botId?: string
  waitingForBot?: boolean
  boundProjectId?: string
  scope?: Scope
  origin?: Pick<Analysis, 'sessionId' | 'path'>
  kind: 'report' | 'title' | 'external'
  analysisOnly?: boolean
  phase: Phase
  waitingFor?: 'analysis' | 'fix'
  worktree?: { branch: string; path: string }
  assignment?: number
  models?: string[]
  body: string
  submitted: boolean
  simulated?: boolean
  revision: number
  approved?: number
  history: { type: 'feedback' | 'approve' | 'result'; text: string }[]
}
export type Host = Pick<Session, 'worker' | 'model'>
export interface Batch {
  host?: Host
  id: string
  botId: string
  ids: string[]
  skipped: string[]
  choice: Choice
  note: string
  initialTitles: string[]
  initialPaths: string[]
  appended?: string[]
}
export interface DispatchState {
  taskLimits?: ReadonlyMap<string, number>
  policy?: Policy
  sessions: Session[]
  batches: Batch[]
  serial: number
}
export interface DispatchInput {
  boundProjectId?: string
  draftScope?: Scope
  host?: Host
  paths?: string[]
  uploads?: Upload[]
  titles?: string[]
  note?: string
  choice: Choice
  botId: string
  appendTo?: string | null
}
export interface DispatchResult {
  outside?: string[]
  state: DispatchState
  added: string[]
  skipped: string[]
  batch?: Batch
}
