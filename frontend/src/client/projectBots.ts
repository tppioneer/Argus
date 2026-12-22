export type Role = { Prompt: string; MCP: string }
export type Example = { Title: string; Text: string; Icon: string; Hidden: boolean }
export type ProjectBot = {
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
  ProjectID: project,
  Program: program,
  Revision: 0,
  Host: { MCP: '', Prompt: '只负责核对目标、拆分任务并收集结果。保留每个来源和验收要求。' },
  Worker: { MCP: '', Prompt: '先分析原因与验证路径，等待确认后再做修改。' },
  Examples: [
    emptyExample('按标题分析', '请逐项分析下面的问题，给出原因和验收点：'),
    { ...emptyExample('拆分问题单', '请按共同根因分组，说明依赖与拆分依据：'), Icon: '分析' },
    { ...emptyExample('核对报告', '请根据附加的分析报告列出待确认的修改方案：'), Icon: '资料' },
  ],
})
export type BotTask = {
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
