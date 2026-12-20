/** Data contracts for the offline task coordinator. Keep revisions scoped to one session. */
export type Phase = 'ready' | 'project' | 'analysis' | 'review' | 'fix' | 'done'
export type Choice = { projectId: string | null; worker: string }
export type Upload = { name: string; body: string }
export type Action =
  | { type: 'assign'; projectId: string }
  | { type: 'returned' | 'finish' }
  | { type: 'revise'; content: string }
  | { type: 'approve'; revision: number }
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
  kind: 'report' | 'title' | 'external'
  phase: Phase
  body: string
  submitted: boolean
  simulated?: boolean
  revision: number
  approved?: number
  history: { type: 'feedback' | 'approve' | 'result'; text: string }[]
}
export interface Batch {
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
  sessions: Session[]
  batches: Batch[]
  serial: number
}
export interface DispatchInput {
  paths?: string[]
  uploads?: Upload[]
  titles?: string[]
  note?: string
  choice: Choice
  botId: string
  appendTo?: string | null
}
export interface DispatchResult {
  state: DispatchState
  added: string[]
  skipped: string[]
  batch?: Batch
}
