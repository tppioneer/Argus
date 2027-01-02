export type Role = { Prompt: string; MCP: string }
export type Example = { Title: string; Text: string; Icon: string; Hidden: boolean }
export type BotTool = { Server: string; Source: string; Name: string }
export type BotToolService = {
  Server: string
  Source: string
  Scope: string
  Transport: string
  Issue: string
  Tools: { Name: string; Title: string; Description: string }[]
}
export type WorkerBinding = { Agent: string; Program: string; Policy: string; Fixed: string }
export type ExecutionPolicy = {
  Autonomous: boolean
  MCP: string
  Instruction: string
  Tools: BotTool[]
}
export type ProjectBot = {
  Execution?: ExecutionPolicy
  Binding?: WorkerBinding
  NativeGroup?: boolean
  HostAgent?: string
  HostModel?: string
  WorkerPools?: Record<string, string[]>
  Tools?: BotTool[]
  BoardID?: string
  Limit?: number
  ID: string
  ProjectID: string
  Name: string
  Program: string
  Revision: number
  Examples: Example[]
  Host: Role
  Worker: Role
}
export function host<T>(method: string, ...args: unknown[]) {
  return window.wails.Call.ByName<T>('argus.local/desktop/internal/live.Service.' + method, ...args)
}
export const emptyExample = (Title = '', Text = ''): Example => ({
  Title,
  Text,
  Icon: '任务',
  Hidden: false,
})
export const newBot = (project: string, program: string): ProjectBot => ({
  ID: '',
  Name: '',
  Limit: 3,
  NativeGroup: true,
  ProjectID: project,
  Program: program,
  Revision: 0,
  Host: { MCP: '', Prompt: '只负责核对目标、拆分任务并收集结果。保留每个来源和验收要求。' },
  Worker: { MCP: '', Prompt: '依据本项授权处理，分别说明实际改动、验证结果和未验证内容。' },
  Examples: [
    emptyExample('拆分问题单', '并行分析 DTS 25761008、25761021、25761036、25761042，仅给建议。'),
    {
      ...emptyExample('批量检视', '分别检视 MR !128 和 !132，按风险排序，先不要提交意见。'),
      Icon: '分析',
    },
    {
      ...emptyExample('文档任务', '读取 docs/排查清单.md，按问题拆分任务并汇总结果。'),
      Icon: '资料',
    },
  ],
})
export type BotTask = {
  Goal?: { Message: string; Request: string }
  Outcome?: {
    Key: string
    Scope: string
    Result: string
    Verdict: 'met' | 'noted' | 'missing' | 'decision'
    Text: string
    Note: string
  }
  Supplement?: string
  CanTransfer?: boolean
  Continuation?: string
  Readback?: string
  MaterialOnly?: boolean
  Once?: { Agent: string; IntentRef: string; Quote: string; Confirmed: boolean }
  Handoff?: {
    ID: string
    Stage: string
    Session: string
    From: string
    OldModel: string
    Agent: string
    Model: string
    Note: string
    Record: string
  }
  Routing?: { Agent: string; Fixed?: string; Models?: string[] }
  Ticket?: {
    ID: string
    Goal: string
    State: string
    Waiting: string
    Evidence: string
    Revision: number
  }
  Stage?: string
  Review?: {
    Native?: boolean
    Effective?: string
    MCP?: string
    EvidenceSource?: string
    ReportedMR?: string
    Edited?: boolean
    Version: number
    Result: string
    Validation: string
    Delivery: string
    Pending: string
    Attempts: string[] | null
    Commit: string
    Push: string
    MR: string
    Note: string
  }
  Evidence?: {
    ExecutionID: string
    Tool: string
    Path: string
    Destination?: string
    Check: string
    Snapshot: string
    Exit: number
  }[]
  Lease?: {
    Owner: string
    State: 'preparing' | 'ready' | 'released'
    Path: string
    Branch: string
    Baseline: string
  }
  Mandate?: {
    ID: string
    Source: string
    IntentRef: string
    Outcome: 'analyze' | 'local' | 'commit' | 'push' | 'review'
    ScopeRevision: number
    Worker: string
    Branch: string
    Target: string
  }
  Context?: {
    ExecutionID: string
    SessionID: string
    MandateID: string
    Model: string
    Thread: string
  }
  Facts?: string[]
  IntentRef?: string
  Requirement?: string
  Follows?: { ID: string; Source: string; SessionID: string; ExecutionID: string; State: string }[]
  Attempt?: string
  QueuePosition?: number
  Integrated?: boolean
  Agent: string
  Program: string
  ScopeCount: number
  ScopeRevision: number
  ReviewedUntil: number
  RelatedTask: string
  Workspace: string
  Previous: string[] | null
  Results: string[] | null
  Rule: import('./live.js').LiveDecision | null
  Summary: string
  ExecutionID: string
  ResultID: string
  Mode: string
  ID: string
  Title: string
  Reason: string
  Question: string
  State: string
  SessionID: string
  Branch: string
  Sources: number[]
  Depends: number[] | null
  Checks: string[]
}
export type Batch = {
  Claim?: string
  WorkProgress?: {
    State: string
    Comment: string
    Comments: number
    Confirmed: number
    Unconfirmed: number
  }
  Contract?: number
  Preview?: string[]
  Active?: number
  Integrations?: {
    Note: string
    Revision: number
    Titles: string[]
    Commit: string
    Full: import('./live.js').CheckRun | null
  }[]
  Worker: string
  Authorization: string
  Notice: string
  Program: string
  ID: string
  BotID: string
  ProjectID: string
  State: string
  Sources: string[]
  Tasks: BotTask[] | null
  Mode: string
  Target: string
  Version: number
  Revision: number
  RevisionNote: string
}
type ReceiptSource = {
  SessionID: string
  Title: string
  TaskID: string
  ResultID: string
  ExecutionID: string
}
export type BotMessage = {
  ID: string
  Kind: string
  Body: string
  Ref: string
  Stamp: number
  ReportState?: string
  Sources?: ReceiptSource[]
  Findings?: {
    Kind: string
    Text: string
    Refs: ReceiptSource[]
  }[]
}
export type Conversation = {
  Turn?: string
  ID: string
  BotID: string
  Title: string
  Draft: string
  Revision: number
  Batches: string[] | null
  Messages: BotMessage[] | null
}

export type BotReference = {
  BotID: string
  ConversationID: string
  MessageID: string
  Part: 'body' | 'receipt' | 'finding'
  Index: number
  Ref: string
  SessionID: string
}
