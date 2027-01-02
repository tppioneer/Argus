// Argus client port v1. Plain JSON data, without DOM, Wails or Codex protocol details.
export const contractVersion = 1 as const
export type AgentStatus = 'missing' | 'signedOut' | 'available' | 'connected'
export type ProjectSymbol = 'orbit' | 'nova' | 'copy' | 'pixel' | 'slate' | 'folder'
export interface Project {
  icon?: ProjectSymbol
  hidden?: boolean
  id: string
  name: string
  path: string
  branch: string
  baseRevision: string
}
export interface Report {
  replaces?: { reportId: string; version: number; note?: string }
  id: string
  projectId: string
  sessionId: string
  threadId: string
  turnId: string
  version: number
  baseRevision: string
  path: string
  markdown: string
  files: string[]
}
export type CommitPlan = { method: 'git push' | 'git mr'; branch: string; sync: boolean }
export type OpenWith = { web: string; md: string }
export type SourceReference = { path: string; text?: string }
export interface PerformanceReply {
  kind: 'performance'
  summary: string
  seconds: number
  tools: {
    name: string
    target: string
    seconds: number
    args: string
    output: string
    source?: number
  }[]
  runs: [number, number][]
  image: 'orbit-v1'
  small: string
  large: string
}
export interface TransferInfo {
  summaryOnly?: boolean
  from: string
  agentId: Session['agentId']
  branch: string
  destination: string
  path: string
  prompt: string
  analysis?: string
  choice?: string
  reportId?: string
  priorReports: number
  note?: string
}
export interface OriginView {
  threadId: string
  title: string
  modelId: string
  lastMessageId: string
  visibleChars: number
  repair?: Pick<Outcome, 'turnId' | 'reportId' | 'verification'> & {
    status: Outcome['status'] | 'waiting'
  }
}
export interface Message {
  submission?: CommitPlan
  originView?: OriginView
  transfer?: TransferInfo
  sources?: SourceReference[]
  site?: { name: string; local: string; lan?: string; stopped?: boolean }
  rich?: 'login-example' | PerformanceReply | { kind: 'explanation' }
  decision?: {
    request: Exclude<Pending, { kind: 'question' }>
    value: 'allowOnce' | 'deny' | 'approve' | 'reject' | 'revise'
  }
  guidance?: boolean
  answer?: RequestRef & { prompt: string; optionId: string }
  id: string
  role: 'user' | 'agent' | 'system' | 'tool'
  text: string
}
export interface RequestRef {
  sessionId: string
  turnId: string
  requestId: string
  revision: number
}
export interface ProposalRef {
  reportId: string
  reportVersion: number
  baseRevision: string
}
export type Pending = RequestRef &
  (
    | {
        kind: 'question'
        prompt: string
        options: { id: string; label: string }[]
        recommendedId?: string
      }
    | ({ kind: 'proposal' } & ProposalRef)
    | { kind: 'command'; command: string; cwd: string; purpose: string; impact: string }
  )
export interface Change {
  path: string
  language: string
  before: string
  after: string
}
export type Verification = {
  status: 'notRun' | 'passed' | 'failed'
  output: string
  command?: string
}
export type SessionStatus = 'idle' | 'running' | 'waiting' | 'completed' | 'stopped' | 'failed'
export interface Outcome extends ProposalRef {
  turnId: string
  status: 'completed' | 'stopped' | 'failed'
  changes: Change[]
  verification: Verification
}
export type PoolSettings = { enabled: string[]; limit: number }
export type ModelPool = PoolSettings & { last?: string; retryAt?: Record<string, number> }
export type PoolCheck =
  | { kind: 'limited'; model: string; until: number }
  | { kind: 'occupied'; model: string; count: number }
  | { kind: 'assigned'; model: string }
  | { kind: 'capacity'; limit: number }
  | { kind: 'unavailable' }
export type Schedule = {
  requestedAt: number
  waiting?: PoolCheck[]
  assigned?: { at: number; checks: PoolCheck[] }
}
export interface Session {
  listProjectId?: string
  planPausedUntil?: number
  schedule?: Schedule
  automatic?: boolean
  workspace?: Project
  assignment?: { text: string; paused: boolean; order: number }
  id: string
  projectId: string
  threadId: string
  steerOnEnter?: boolean
  agentId: 'codex' | 'opencode'
  history?: boolean
  archived?: boolean
  archivedBranch?: string
  reclaimed?: boolean
  sourceKey?: string
  pinned?: boolean
  handoff?: { from: string; choice?: string; reportId?: string }
  modelId: string
  title: string
  status: SessionStatus
  phase: 'analysis' | 'repair'
  turnId: string | null
  messages: Message[]
  queue?: { id: string; text: string }[]
  queuePaused?: boolean
  pending: Pending | null
  preparingReport?: boolean
  reportInterrupted?: boolean
  reports: Report[]
  outcomes: Outcome[]
  changes: Change[]
  verification: Verification
}
export type RelayInput = { source: string; projectId: string; reportId?: string }
export type RelayTask = RelayInput & {
  activity?: { seq: number; at: number; label: string }[]
  release?: boolean
  schedule?: Schedule
  modelId: string
  sessionId?: string
  analysisTurnId?: string
}
export type BotExample = { title: string; text: string; input: string }
export type BotInstruction = { tools: string[]; text: string }
export type BotProfile = {
  id: string
  name: string
  host: Session['agentId']
  instructions: BotInstruction[]
  examples: BotExample[]
}
export type RelayBatch = {
  botId?: string
  id: string
  text: string
  reply: string
  items: RelayTask[]
}
export type HistoryScope = 'off' | 'existing' | 'all'
export type PredictionSettings = { Enabled: boolean; Agent: string; Model: string; Route: string }
export type DesktopSettings = {
  prediction?: PredictionSettings
  composer?: Partial<
    Record<
      Session['agentId'],
      {
        Efforts?: Record<string, string> | null
        SteerOnEnter?: boolean
        Disabled?: string[] | null
      }
    >
  >
  displayName: string
  startup: 'resume' | 'projects'
  minimize: boolean
  historyExpanded: boolean
  isolated: boolean
  merge: boolean
  completed: boolean
  defaultModel: string
  history: Record<Session['agentId'], HistoryScope>
}
export interface Snapshot {
  desktop?: DesktopSettings
  bots?: { active: string; profiles: BotProfile[] }
  openWith?: OpenWith
  submissions?: Record<string, CommitPlan>
  openCode?: { indexHistory: boolean; pool?: ModelPool }
  pool?: ModelPool
  relay?: { unpacedBots?: string[]; paused: boolean; batches: RelayBatch[] }
  version: typeof contractVersion
  mode: 'mock' | 'live'
  seq: number
  codex: { status: AgentStatus; models: string[] }
  projects: Project[]
  sessions: Session[]
}
export type CleanupTarget = Pick<Project, 'branch' | 'path' | 'baseRevision'> & {
  sessionId: string
}
export type SpaceOperation =
  | { action: 'archive' | 'restore' }
  | { action: 'cleanup'; targets: CleanupTarget[] }

type TurnRef = { sessionId: string; turnId: string }
export type Command = { commandId: string } & (
  | { type: 'createBot'; name: string; host: Session['agentId']; instructions: BotInstruction[] }
  | { type: 'chooseBot'; id: string }
  | { type: 'saveExamples'; id: string; examples: BotExample[] }
  | { type: 'projectName'; projectId?: string; name: string; path?: string; icon?: ProjectSymbol }
  | { type: 'sessionTitle'; sessionId: string; title: string }
  | { type: 'listSession'; sessionId: string; listProjectId: string }
  | { type: 'projectVisibility'; projectId: string; hidden: boolean }
  | {
      type: 'relaySubmit'
      botId?: string
      text: string
      modelId: string
      items: RelayInput[]
      deferUnassigned?: boolean
    }
  | { type: 'relayProject'; botId: string; batchId: string; index: number; projectId: string }
  | ({ type: 'poolSave'; openCode?: PoolSettings } & PoolSettings)
  | {
      type: 'startAuto'
      projectId: string
      text: string
      agentId?: Session['agentId']
      isolated?: boolean
    }
  | { type: 'resumeAuto'; sessionId: string }
  | { type: 'connectOpenCode'; indexHistory: boolean }
  | { type: 'organize'; ids: string[]; action: 'moveIn' | 'history' | 'pin' | 'unpin' }
  | {
      type: 'handoff'
      sessionId: string
      previousTurnId: string
      agentId: Session['agentId']
      summaryOnly?: boolean
      body?: string
      note?: string
    }
  | ({ type: 'manageSpace'; projectId: string; ids: string[] } & SpaceOperation)
  | { type: 'desktopSettings'; value: DesktopSettings }
  | { type: 'openWith'; apps: OpenWith }
  | {
      type: 'quickCommit'
      sessionId: string
      previousTurnId: string
      plan?: CommitPlan
      saveOnly?: boolean
    }
  | { type: 'relayPace'; botId: string; enabled: boolean }
  | { type: 'relayRelease'; botId: string; batchId: string; index: number }
  | { type: 'relayResume' }
  | { type: 'connect' }
  | { type: 'openProject'; path: string }
  | { type: 'createSession'; projectId: string; modelId: string; isolated?: boolean }
  | {
      type: 'send'
      sessionId: string
      text: string
      previousTurnId: string | null
      fromHistory?: Pick<Session, 'projectId' | 'threadId' | 'agentId'>
    }
  | ({ type: 'enqueue'; text: string } & TurnRef)
  | ({ type: 'steer' } & TurnRef & ({ text: string } | { itemId: string }))
  | { type: 'editQueued'; sessionId: string; itemId: string; text: string }
  | { type: 'moveQueued'; sessionId: string; itemId: string; destination: string }
  | { type: 'removeQueued'; sessionId: string; itemId: string }
  | ({ type: 'resumeQueue' } & TurnRef)
  | { type: 'stop'; sessionId: string; turnId: string }
  | { type: 'endAuto'; sessionId: string; turnId: string }
  | ({ type: 'answer'; optionId: string; replyOnly?: boolean } & RequestRef)
  | ({ type: 'revisePlan'; files: string[]; note: string } & RequestRef & ProposalRef)
  | ({ type: 'decideProposal'; files?: string[]; decision: 'approve' | 'reject' } & RequestRef &
      ProposalRef)
  | ({
      type: 'decideCommand'
      command?: string
      cwd?: string
      decision: 'allowOnce' | 'deny'
    } & RequestRef)
  | { type: 'generateReport'; sessionId: string; previousTurnId: string }
  | { type: 'copyReportPath'; sessionId: string; reportId: string }
)
export interface Receipt {
  affected?: number
  reclaimed?: number
  commandId: string
  seq: number
  projectId?: string
  sessionId?: string
  turnId?: string
  path?: string
}
export type FailureCode =
  | 'OFFLINE'
  | 'NOT_CONNECTED'
  | 'PROJECT_UNAVAILABLE'
  | 'MODEL_UNAVAILABLE'
  | 'NOT_FOUND'
  | 'INVALID_INPUT'
  | 'BUSY'
  | 'STALE_REQUEST'
  | 'STALE_TURN'
  | 'STORAGE_UNAVAILABLE'
  | 'PATH_UNAVAILABLE'
  | 'BASE_CHANGED'
  | 'ID_CONFLICT'
export type Result<T> =
  | { ok: true; value: T }
  | { ok: false; error: { code: FailureCode; message: string } }
export type ArgusEvent =
  | { type: 'state.changed'; seq: number; sessionId?: string }
  | {
      type: 'text.delta'
      seq: number
      sessionId: string
      turnId: string
      messageId: string
      text: string
    }
export interface ArgusPort {
  snapshot(): Promise<Result<Snapshot>>
  dispatch(command: Command): Promise<Result<Receipt>>
  subscribe(listener: (event: ArgusEvent) => void): () => void
}
