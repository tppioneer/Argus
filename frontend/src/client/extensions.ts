import { host } from './projectBots.js'

export type ToolTarget = {
  ID: string
  Agent: string
  Source: string
  Channel: string
  Scope: 'user' | 'project'
  Version: string
  Config: string
  Skills: string
  Shared: string
  Guide: string
  Commands: string[]
}

export const nativeTools = {
  targets: (project = '') => host<ToolTarget[]>('ListToolTargets', project),
  check: (project: string, id: string) => host<ToolTarget>('CheckToolTarget', project, id),
}

export type ToolItem = {
  ID: string
  Group: string
  TargetID: string
  Kind: string
  Name: string
  Detail: string
  Provider: string
  State: string
}
export type Catalog = {
  Targets: ToolTarget[]
  Items: ToolItem[]
  Revision: string
  Checked: number
  Warnings: string[]
}
export const readCatalog = (project: string) => host<Catalog>('ReadNativeCatalog', project)
export const agentNames: Record<string, string> = {
  codex: 'Codex',
  zcode: 'ZCode',
  opencode: 'OpenCode',
  'opencode-acp': 'OpenCode ACP',
  agy: 'Antigravity',
  dsh: 'DSH',
}
export function demoTools(): Catalog {
  const Targets = Object.keys(agentNames).map((Agent) => ({
    ID: Agent,
    Agent,
    Source: 'Mock',
    Channel: '模拟',
    Scope: 'user' as const,
    Config: '模拟配置',
    Skills: '模拟目录',
    Shared: '模拟共享目录',
    Guide: '仅模拟，未调用本机 Agent',
    Version: '',
    Commands: [],
  }))
  const Items: ToolItem[] = []
  ;[
    ['DTS 问题单', 'GitLab', '企业知识库', 'Context7', '测试数据库'],
    ['问题单分析', '合并请求检视', '前端界面设计', '单元测试生成'],
    ['文档助手', '项目工具'],
  ].forEach((names, index) =>
    names.forEach((Name, i) =>
      Items.push({
        ID: index + '-' + i,
        Group: index + '-' + i,
        TargetID:
          index === 0 && i === 1 ? 'codex' : ['codex', 'zcode', 'dsh', 'opencode', 'agy'][i]!,
        Name,
        Kind: ['mcp', 'skill', 'plugin'][index]!,
        Detail:
          index === 0
            ? i < 3
              ? '远程 · HTTP'
              : '本地 · stdio'
            : index === 1
              ? 'SKILL.md'
              : '原生插件',
        Provider: i === 3 ? '插件提供' : '原生配置',
        State: '模拟',
      }),
    ),
  )
  for (const row of Items.filter((item) => item.Group === '1-0' || item.Group === '0-0')) {
    Items.push({ ...row, ID: row.ID + '-open', TargetID: 'opencode' })
  }
  return { Targets, Items, Checked: Date.now() / 1000, Revision: 'mock', Warnings: [] }
}
export type ToolRequest = {
  Previous?: string
  Target: string
  Name: string
  Kind: string
  Mode: string
  Action: string
  Source: string
  Project: string
}
export type ToolPlan = {
  ID: string
  Revision: string
  Name: string
  Mode: string
  Action: string
  Kind: string
  Summary: string
  Destination: string
  Route: string
  Notice: string
  Expires: number
}
export type ToolReceipt = {
  Owned?: boolean
  ID: string
  Target: string
  Name: string
  Status: string
  Action: string
  Kind: string
  Checked: number
}
export const changes = {
  clear: () => host<void>('ClearToolCache'),
  preview: (r: ToolRequest) => host<ToolPlan>('PreviewNativeChange', r),
  confirm: (p: ToolPlan) => host<ToolReceipt>('ConfirmNativeChange', p.ID, p.Revision),
  history: (id: string) => host<ToolReceipt[]>('ReadNativeOperation', id),
  check: (r: ToolReceipt) => host<ToolReceipt>('RecheckNativeChange', r.Target, r.ID),
}
export type Release = {
  Name: string
  Publisher: string
  Version: string
  Mode: string
  Source: string
  Notice: string
}
export type MarketPage = { Items: Release[]; Cached: boolean; Checked: number }
export function browse(market: string, q: string, id: string, project: string) {
  return host<MarketPage>('SearchToolSources', market, q, id, project)
}
export const advisor = {
  prompt: (id: string) => host<string>('BuildInstallPrompt', id),
  start: (id: string, executor: string) => host<string>('StartInstallSession', id, executor),
  reply: (session: string) => host<{ State: string; Text: string }>('ReadInstallAdvice', session),
}
export type ToolReference = {
  ID: string
  Name: string
  Kind: string
  Path: string
  Agent: string
  Scope: string
  Description: string
  Stamp: string
}
export const references = {
  list: (scope: InputScope, Trigger: string, Query: string) =>
    host<ToolReference[] | null>('InputCandidates', { ...scope, Trigger, Query }),
  status: (id: string) =>
    host<{ Name: string; State: string; Count: number }[]>('ReadSessionTools', id),
}

export type InputScope = { ProjectID: string; Session: string; Agent: string; Program: string }

export function sampleToolCatalog() {
  return [
    [
      'DTS 问题单',
      [
        ['查询问题单列表', 'query_dts_list', '按负责人、状态和时间筛选'],
        ['查看问题单详情', 'query_dts_detail', '按单号读取问题描述及处理进展'],
        ['关闭问题单', 'close_ticket', '关闭指定问题单并填写处理意见'],
      ],
    ],
    [
      'GitLab',
      [
        ['查询合并请求', 'list_merge_requests', '按项目和状态列出合并请求'],
        ['查看代码差异', 'get_merge_request_diff', '读取指定合并请求的文件差异'],
      ],
    ],
  ].map(([server, tools]) => ({
    Server: String(server),
    Source: 'sample-' + server,
    Scope: 'user',
    Transport: 'HTTP',
    Issue: '',
    Tools: (tools as [string, string, string][]).map(([Title, Name, Description]) => ({
      Title,
      Name,
      Description,
    })),
  }))
}

export type CopyChoice = {
  Target: string
  Agent: string
  Path: string
  Status: string
  Ticket: string
  Overwrite: boolean
  Shared: boolean
}
export type CopyPreview = {
  Source: string
  Different: boolean
  Sources: { ID: string; Target: string; Provider: string; Modified: number }[]
  Targets: CopyChoice[]
}
export type CopyResult = { OK: boolean; Status: string }
export const toolCopy = {
  preview: (Project: string, Destination: string, Group: string, Source: string, Auth: boolean) =>
    host<CopyPreview>('PreviewToolCopy', { Project, Destination, Group, Source, Auth }),
  confirm: (choice: CopyChoice) =>
    host<CopyResult>('ConfirmToolCopy', choice.Ticket, choice.Overwrite),
}

export function demoCopy(data: Catalog, group: string, selected: string): CopyPreview {
  const Sources = data.Items.filter((i) => i.Group === group).map((i, n) => ({
    ID: i.ID,
    Target: i.TargetID,
    Provider: i.Provider,
    Modified: Date.now() / 1000 - n * 86400,
  }))
  const Source = selected || (Sources.length === 1 ? Sources[0]!.ID : '')
  return {
    Source,
    Sources,
    Different: Sources.length > 1,
    Targets: Source
      ? data.Targets.filter(
          (t) =>
            t.ID !== Sources.find((s) => s.ID === Source)?.Target && t.Agent !== 'opencode-acp',
        ).map((t) => {
          const installed = Sources.some((s) => s.Target === t.ID)
          return {
            Target: t.ID,
            Agent: t.Agent,
            Path: '模拟目录',
            Status: installed ? '已安装' : '',
            Ticket: installed ? '' : t.ID,
            Overwrite: false,
            Shared: false,
          }
        })
      : [],
  }
}
