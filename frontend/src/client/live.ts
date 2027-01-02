import type { Installation } from './capabilities.js'
export type LiveProject = {
  Icon?: string
  Hidden?: boolean
  ID: string
  Directory: string
  Name: string
  Branch: string
  Available: boolean
}
export type DispatchCard = {
  Requirement?: string
  Originals?: string[]
  Sources: string[]
  Checks: string[]
  Dependencies: string[] | null
  Decision: string
}
export type LiveItem = {
  AssistantOrigin?: string
  GoalReview?: string
  References?: import('./extensions.js').ToolReference[]
  ACPReceipt?: {
    Request: number
    Stage: string
    Reason: string
    ElapsedMs: number
    ExitCode?: number
    TotalMs?: number
    FirstTextMs?: number
    LastTextMs?: number
    LastActivityMs?: number
    TextChunks?: number
    ToolEvents?: number
    StopReason?: string
    Source?: string
    Process?: string
  }
  ReceivedAt?: number
  ElapsedMs?: number
  Model?: string
  Files?: { Name: string; MIME: string }[]
  Assignment?: DispatchCard
  ExecutionID: string
  ID: string
  Turn: string
  Role: string
  Text: string
  State: string
}
export type SessionAccess = {
  Source?: 'argus' | 'preset' | 'acp' | 'run' | 'cli'
  Sandbox: string
  Approval: string
  Native: string
}
export type LiveSession = {
  SteerOnEnter?: boolean
  PredictionTurn?: string
  IndexID?: string
  InstallAdvice?: boolean
  BatchID?: string
  Context?: { Used: number; Capacity: number }
  Steps?: { Step: string; Status: string }[]
  StartedAt?: number
  AccessChoice?: string
  Access?: SessionAccess
  Patch?: { Base: number; Offset: number; Total: number }
  Timing?: {
    Command: string
    CheckPath: string
    CheckMs: number
    HostMs: number
    PreparedMs: number
    SubmitMs: number
    FirstTextMs: number
  }
  Activity?: number
  LatestReply?: string
  LatestFailed?: boolean
  LatestCompleted?: boolean
  LocalArchiveReason?: string
  LocalArchived?: boolean
  LocalOption?: boolean
  ArchiveBlock?: string
  ArchiveFailure?: string
  NativeReason?: string
  NativeState?: 'archived' | 'deleted' | 'missing' | 'unavailable' | 'available'
  ModelChoice?: string
  Automatic?: boolean
  Isolated?: boolean
  PendingNative?: boolean
  ListProjectID?: string
  ListOrder?: number
  Pinned?: boolean
  History?: boolean
  Deliveries?: import('../ui/GitDelivery.js').Receipt[] | null
  Ship: import('../ui/GitDelivery.js').Receipt | null
  SubmitPlan: import('../ui/GitDelivery.js').Plan | null
  SourceArchived?: boolean
  Archived: boolean
  Cleaned: boolean
  HandoffReview?: string
  Origin: string
  LimitReason: string
  Snapshots: ChangeRecord[] | null
  Namespace?: string
  Detached?: boolean
  Coverage?: string
  Imported: boolean
  Promoted: boolean
  TaskBranch: string
  Workspace: string
  TaskID: string
  BotOwner?: string
  GroupState?: string
  Changes: ChangeRecord[] | null
  Decisions: LiveDecision[] | null
  Seq: number
  ProjectID: string
  ExecutionID: string
  Installation: Installation
  ID: string
  Title: string
  Directory: string
  Program: string
  Model: string
  Provider: string
  Version: string
  Thread: string
  Turn: string
  State: string
  Notice: string
  Paused: boolean
  SummaryOnly?: boolean
  MessageCount?: number
  Messages: LiveItem[] | null
  Queue: LiveItem[] | null
}
export type Snapshot = {
  Seq: number
  Projects: LiveProject[]
  Programs: string[] | null
  Directory: string
  Sessions: LiveSession[]
}
export type Intent =
  | 'new'
  | 'resume'
  | 'send'
  | 'steer'
  | 'enqueue'
  | 'promote'
  | 'continue'
  | 'editQueued'
  | 'moveQueued'
  | 'remove'
  | 'stop'
  | 'close'
  | 'review'
type Command = {
  AssistantRefs?: { Revision:number; Sources: {Path:string;Kind:string;Line:number;Version:string}[] }
  References?: import('./extensions.js').ToolReference[]
  ManualContinuation?:boolean
  ClientStartMs?: number
  Destination?:string
  Effort?: string
  EffortModel?: string
  Access?: string
  ObservedSeq?: number
  Isolated?: boolean
  Origin?: string
  TransferScope?: string
  Agent?: string
  Model?: string
  Files?: { Name: string; Data: string }[]
  ID: string
  ProjectID: string
  Action: Intent
  Session: string
  Text: string
  Target: string
  Turn: string
  Program: string
  Directory: string
}
function call<T>(method: string, ...args: unknown[]) {
  return window.wails.Call.ByName<T>('argus.local/desktop/internal/live.Service.' + method, ...args)
}
// The desktop owns one live workspace subscription. Direct refreshes use its current projection.
let focusedSession = ''
export type PredictionCancelReason =
  | 'draft_changed'
  | 'composition'
  | 'escape'
  | 'editor_closed'
  | 'context_changed'

export const livePort = {
  predictNext: (id: string, turn: string) => call<import('./predictionFeedback.js').PredictionResult>('PredictNext', id, turn),
  cancelPrediction: (id: string, turn: string, reason: PredictionCancelReason) =>
    call<void>('CancelPrediction', id, turn, reason),
  setAccess: (id: string, seq: number, mode: string) =>
    call<void>('SetSessionAccess', id, seq, mode),
  async snapshot() {
    let current: string
    let snap: Snapshot
    do {
      current = focusedSession
      snap = await call<Snapshot>('WorkspaceChanges', -1, current)
    } while (current !== focusedSession)
    return { ...snap, Sessions: snap.Sessions.filter((s) => !s.Detached) }
  },
  choose: () => call<{ Token: string; Directory: string }>('PickProjectDirectory'),
  createProject: (token: string, name: string, icon: string) =>
    call<string>('CreateProject', token, name, icon),
  async dispatch(c: Command, resume = false) {
    if (resume) {
      const result = await call<{ ID: string; Problem: string }>('ResumeAndSend', c).catch(() => {
        throw new Error('提交结果待核对，请先查看原会话，勿重复发送。')
      })
      if (result.Problem || result.ID !== c.Session)
        throw new Error(result.Problem || '请先核对原会话，勿重复发送。')
      return result.ID
    }
    try {
      return await call<string>('Dispatch', c)
    } catch (error) {
      const id = await call<string>('LookupOperation', c.ID).catch(() => null)
      if (id) return id
      if (id === null) throw new Error('操作结果待核对，请查看本地历史。')
      throw error
    }
  },
  // A single reader pulls changes in order, even on a slow WebView.
  subscribe(update: (data: Snapshot) => void, failed: () => void, focus: string) {
    focusedSession = focus
    let timer = 0,
      closed = false,
      cursor = -1,
      projectStamp = ''
    const sessions = new Map<string, LiveSession>()
    let reading = false,
      pending = false
    function wake() {
      if (closed) return
      if (reading) {
        pending = true
        return
      }
      window.clearTimeout(timer)
      void read()
    }
    function merge(snap: Snapshot): LiveSession[] | undefined {
      const batch: LiveSession[] = []
      for (const row of snap.Sessions) {
        const { Patch, ...entry } = row
        if (Patch) {
          const prior = sessions.get(row.ID)
          const messages = prior?.Messages ?? []
          const suffix = row.Messages ?? []
          if (
            prior?.Seq !== Patch.Base ||
            Patch.Offset < 0 ||
            Patch.Offset > messages.length ||
            Patch.Offset + suffix.length !== Patch.Total
          )
            return
          entry.Messages = messages.slice(0, Patch.Offset).concat(suffix)
        }
        batch.push(entry)
      }
      return batch
    }
    async function read() {
      reading = true
      try {
        let snap =
          cursor < 0 ? await livePort.snapshot() : await call<Snapshot>('WorkspaceChanges', cursor, focus)
        if (closed) return
        let batch = merge(snap)
        // Project membership may change without any message event. A fresh
        // snapshot drops removed sessions and restores older rows on re-add.
        if (!batch || (cursor >= 0 && projectStamp !== JSON.stringify(snap.Projects))) {
          snap = await livePort.snapshot()
          if (closed) return
          sessions.clear()
          batch = snap.Sessions
          cursor = -1
        }
        const stamp = JSON.stringify(snap.Projects)
        if (cursor !== snap.Seq || stamp !== projectStamp) {
          projectStamp = stamp
          if (cursor > snap.Seq) sessions.clear()
          for (const s of batch) s.Detached ? sessions.delete(s.ID) : sessions.set(s.ID, s)
          const list = [...sessions.values()].sort((a, b) => b.Seq - a.Seq)
          update({ ...snap, Sessions: list })
          cursor = snap.Seq
        }
      } catch {
        if (!closed) failed()
      } finally {
        reading = false
        if (!closed) {
          const active = [...sessions.values()].some(
            (s) => s.State !== 'offline' && s.State !== 'ready',
          )
          timer = window.setTimeout(wake, pending ? 0 : active ? 85 : 320)
          pending = false
        }
      }
    }
    const off = window.wails.Events?.On('argus:live', wake)
    wake()
    return () => {
      closed = true
      focusedSession = ''
      off?.()
      window.clearTimeout(timer)
    }
  },
}

export type LiveQuestion = {
  Execution?: { Command: string; Cwd: string; Reason: string; Extra: string }
  IsSecret?: boolean
  ID: string
  Header: string
  Question: string
  IsOther: boolean
  Options: { Label: string; Description: string }[] | null
}
export type LiveDecision = {
  Access?: SessionAccess
  Permission?: boolean
  Origin?: string
  WaitingSince?: number
  ID: string
  SessionID: string
  ExecutionID: string
  Turn: string
  Revision: number
  Kind: string
  State: string
  Scope: string
  Blocking: boolean
  Questions: LiveQuestion[]
  Answers: Record<string, string> | null
}
export async function resolveDecision(d: LiveDecision, Answers: Record<string, string>) {
  const ID = crypto.randomUUID()
  try {
    return await call<string>('ResolveDecision', {
      ID,
      Session: d.SessionID,
      ExecutionID: d.ExecutionID,
      RequestID: d.ID,
      Scope: d.Scope,
      Revision: d.Revision,
      Answers,
    })
  } catch (error) {
    const id = await call<string>('LookupOperation', ID).catch(() => null)
    if (id) return id
    throw error
  }
}

export type CheckRun = {
  Command: string
  Output: string
  Exit: number
  Passed: number
  Failed: string[] | null
  Complete: boolean
}
export type ChangeRecord = {
  Commit: string
  Tests?: {
    Name: string
    Note: string
    Baseline: CheckRun
    Related: CheckRun
    Full: CheckRun
    Existing: string[] | null
    Added: string[] | null
  }
  ExecutionID: string
  CommandID: string
  Turn: string
  Path: string
  Branch: string
  Base: string
  Before: string
  After: string
  Summary: string
  Check: string
  State: string
  Version: number
  Program: string
  Args: string[] | null
  Output: string
  Exit: number | null
}

export type ExecutionRecord = {
  ExecutionID: string
  CommandID: string
  Revision: number
  State: string
  Reconciliation: string
  Result: null | {
    ResultID: string
    BotRole?: 'controller' | 'review' | 'worker'
    ThreadUsage?: {
      InputTokens: number | null
      CachedInputTokens: number | null
      OutputTokens: number | null
      TotalTokens: number | null
    }
    FinishedAt: string
    Agent: string
    Model: string
    Thread: string
    Turns: string[] | null
    Requests: string[] | null
    Messages: string[] | null
    ChangeID: string
    Check: string
    Exit: number | null
    Path: string
    Version: number
    Base: string
    Target: string
    Branch: string
  }
}
export const executionHistory = (session: string) =>
  call<ExecutionRecord[]>('ExecutionHistory', session)
export const compareFile = (session: string, execution: string) =>
  call<string>('CompareFile', session, execution)
