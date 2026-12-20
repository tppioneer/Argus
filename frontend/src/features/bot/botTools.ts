import { type BotRole, type BotPreferences, renderPrompt } from './botPreferences'

type Task = {
  project: string
  id: string
  title: string
  detail?: string
  type?: string
  readOnly?: boolean
}
type Tool = {
  id: string
  name: string
  details: string
  methods: [name: string, description: string][]
}

export const toolCatalog: Tool[] = [
  {
    id: 'dts',
    name: 'DTS MCP',
    details: '查询问题单和处理状态',
    methods: [['list_defects', '按单号、处理人或优先级查找问题单']],
  },
  {
    id: 'gitlab',
    name: 'GitLab MCP',
    details: '读取合并请求和 Issue',
    methods: [
      ['list_merge_requests', '查询待检视的 MR'],
      ['list_issues', '查询 Issue 列表'],
    ],
  },
  {
    id: 'github',
    name: 'GitHub MCP',
    details: '读取 Pull Request 和 Issue',
    methods: [
      ['list_pull_requests', '查询待检视的 PR'],
      ['list_issues', '查询 Issue 列表'],
    ],
  },
  {
    id: 'jira',
    name: 'Jira MCP',
    details: '检索项目需求和缺陷',
    methods: [['search_issues', '按条件搜索任务']],
  },
]
export const toolList = (prefs: BotPreferences, role: BotRole) =>
  toolCatalog
    .filter((t) => prefs.tools[t.id][role])
    .map((t) => t.name)
    .join('、') || '无'
export const taskValues = (row: Task) => ({
  project: row.project,
  id: row.id,
  title: row.title,
  detail: (row.detail || row.title).replace(/[。，]+$/u, ''),
  action:
    row.type === 'mr'
      ? '只读检视，不发布评论'
      : row.readOnly
        ? '只读排查，不修改文件'
        : '复现问题并在独立工作区修复',
})
export const childText = (settings: BotPreferences, row: Task) =>
  renderPrompt(settings.workerPrompt, taskValues(row))
export const leadText = (settings: BotPreferences, request: string) =>
  renderPrompt(settings.leadPrompt, { request, tools: toolList(settings, 'lead') })
export function requiredTool(kind: string, text: string) {
  if (kind === 'dts' || kind === 'query' || (/追加|加上|再加/.test(text) && /\d/.test(text)))
    return 'dts'
  if (kind === 'mr') return /github|\bpr\b/i.test(text) ? 'github' : 'gitlab'
  if (kind === 'issue')
    return /jira/i.test(text) ? 'jira' : /gitlab/i.test(text) ? 'gitlab' : 'github'
}
