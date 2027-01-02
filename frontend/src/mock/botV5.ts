import type { Config, Work } from '../ui/BotWork.js'
import { sampleToolCatalog } from '../client/extensions.js'
import {
  newBot,
  type Conversation,
  type Batch,
  type BotMessage,
  type BotTask,
  type ProjectBot,
} from '../client/projectBots.js'
import type { LiveDecision, LiveSession } from '../client/live.js'

// Design fixtures only. This module has no transport, filesystem or process access.
export const scenes = [
  '创建助手',
  '对话首页',
  '讨论材料',
  '分工建议',
  '暂缓两项',
  '三项并行',
  '澄清归属',
  '原会话补充',
  '满额排队',
  '释放补位',
  '转交主控',
  '等待决定',
  '跨对话待答',
  '活动记录',
  '待核实',
  '汇总结果',
  '修改确认',
  '测试结果',
  '交付确认',
  '部分交付',
  '等待 DSH',
  '恢复委派',
  '分析依据',
  '历史对话',
  '角色权限',
]
const titles = [
  '返回列表后搜索条件丢失',
  '大文件上传超时',
  '翻页后数据重复',
  '退款审批规则',
  '订单重复提交',
  '登录超时后无法重试',
  '导出超时',
]
const summaries = [
  '返回列表时路由恢复筛选条件和页码。',
  '按答复建议自动重试一次，尚未改动。',
  '同一时间的记录按唯一 ID 二次排序。',
  '',
  '',
  '缺少超时日志，建议先补充信息。',
  '导出接口的请求超时早于服务端返回，建议核对超时配置。',
]
const codes = [
  '25761001',
  '25761002',
  '25761003',
  '25761004',
  '25761005',
  '25761006',
  '25761007',
  '25761008',
]
export const sampleProject = {
  ID: 'orbit',
  Name: 'orbit-web',
  Directory: 'D:\\Projects\\orbit-web',
  Branch: 'main',
  Available: true,
}
export function botFixture(scene: number) {
  let defaults: Record<string, unknown> = { Revision: 0 }
  const bot = { ...newBot('orbit', 'sample-codex'), ID: 'demo', Name: '巡检助手', Limit: 3 }
  const bots: ProjectBot[] = scene === 1 || scene === 25 ? [] : [bot]
  const messages: BotMessage[] = []
  const policies = new Map<string, Work>()
  function scope(c: Config, owner: ProjectBot = bot) {
    return {
      ...c,
      Key: 'sample',
      Remote: 'origin',
      Account: '模拟体验',
      Readers: ['query_dts_list', 'query_dts_detail'],
      Agent: owner.HostAgent || 'codex',
      Worker: owner.Binding?.Agent || owner.HostAgent || 'codex',
      Model: owner.HostModel || '',
      Concurrency: owner.Limit || 3,
      WorkerModels:
        owner.Binding?.Policy === 'fixed'
          ? [owner.Binding.Fixed]
          : Object.values(owner.WorkerPools || {}).flat(),
      Reply: '',
    }
  }
  const batches: Batch[] = []
  const threads: Conversation[] = [
    {
      ID: 'main',
      BotID: bot.ID,
      Title: scene <= 2 ? '新对话' : 'DTS 排查与修复',
      Revision: 1,
      Draft: '',
      Messages: messages,
      Batches: [],
    },
  ]
  let seq = 0
  function post(Kind: string, Body: string, Ref = '', items = messages) {
    items.push({ ID: 'm' + ++seq, Stamp: Math.floor(Date.now() / 1000) + seq, Kind, Body, Ref })
  }
  function task(i: number, State: string): BotTask {
    const Sources = i === 0 ? [1, 6] : [i >= 5 ? i + 2 : i + 1]
    const issued = ['running', 'analyzed', 'checking', 'verified', 'decision'].includes(State)
    const received = ['verified', 'analyzed'].includes(State)
    return {
      ID: 'T-' + (i + 1),
      Title: titles[i]!,
      State,
      Sources,
      Mode: State === 'verified' ? 'verify' : 'read',
      Agent: ['codex', 'dsh', 'opencode-acp', 'codex', 'dsh', 'codex', 'dsh'][i]!,
      Program: 'mock',
      Branch:
        'fix/' + ['search-state', 'upload', 'page-order', 'policy', 'order', 'login', 'export'][i],
      Summary: received ? summaries[i]! : '',
      Checks: Sources.map((n) => '核对 ' + codes[n - 1] + ' 的复现与验收条件'),
      Reason: '按问题描述与复现路径分组',
      Depends: i === 4 ? [4] : [],
      SessionID: issued ? '会话-' + (i + 1) : '',
      ExecutionID: issued ? '运行-' + (i + 1) : '',
      ResultID: received ? '回执-' + (i + 1) : '',
      Attempt: issued ? '模拟绑定-' + (i + 1) : '',
      Workspace: State === 'verified' ? 'orbit-web-worktrees/' + i : '',
      Previous: null,
      Results: null,
      Rule: null,
      ScopeCount: Sources.length,
      ScopeRevision: 1,
      ReviewedUntil: 0,
      RelatedTask: '',
      Question: '',
    }
  }
  const tasks = titles
    .slice(0, scene >= 9 ? 6 : 5)
    .map((_, i) =>
      task(
        i,
        scene < 6
          ? 'candidate'
          : i === 3 || i === 4
            ? 'deferred'
            : scene >= 18 && [0, 2].includes(i)
              ? 'verified'
              : scene >= 16 ||
                  (i === 2 && scene >= 10) ||
                  (i === 0 && scene >= 13) ||
                  (scene === 15 && i === 1)
                ? 'analyzed'
                : i === 5 && scene === 9
                  ? 'ready'
                  : i === 1 && scene >= 12 && scene <= 13
                    ? 'decision'
                    : scene === 15
                      ? 'checking'
                      : 'running',
      ),
    )
  if (scene === 7) tasks[0]!.Checks.push('翻页后返回列表的筛选条件')
  if (scene === 9) tasks[5]!.QueuePosition = 1
  if (scene >= 8)
    tasks[0]!.Follows = [
      {
        ID: 'note',
        Source: 'main',
        SessionID: '会话-1',
        ExecutionID: '运行-1',
        State: 'delivered',
      },
    ]
  const sources = codes.map(
    (v, i) => v + ' ' + (i === 5 ? '从详情返回筛选条件丢失' : titles[i > 5 ? i - 1 : i]),
  )
  const batch: Batch = {
    Contract: scene >= 4 && scene <= 16 ? 1 : 0,
    ID: 'DTS',
    BotID: 'demo',
    ProjectID: 'orbit',
    Revision: 1,
    Version: scene < 5 ? 1 : 2,
    RevisionNote: '',
    Program: bot.Program,
    Worker: 'codex',
    Authorization: scene >= 6 ? '模拟只读' : '',
    Notice: '',
    Sources: sources.slice(0, scene >= 9 ? 7 : 6),
    Tasks: tasks,
    State: scene >= 16 ? 'done' : scene >= 6 ? 'running' : 'review',
    Mode: 'read',
    Target: '',
    Active: tasks.filter((t) => t.State === 'running').length,
  }
  const question: LiveDecision = {
    ID: 'ask',
    State: 'pending',
    SessionID: batch.ID,
    ExecutionID: 'T-2',
    Revision: 1,
    Turn: '',
    Kind: 'business',
    Scope: 'mock',
    Blocking: true,
    Answers: null,
    Questions: [
      {
        ID: 'rule',
        Header: '大文件上传超时',
        Question: '上传超时后怎么处理？',
        IsOther: true,
        Options: [
          { Label: '自动重试一次（推荐）', Description: '仅重试当前文件' },
          { Label: '提示手动重试', Description: '保留已上传内容' },
        ],
      },
    ],
  }
  if (scene >= 3 && scene !== 25) {
    post('user', '先看看这 6 张 DTS 有没有重复，暂时别派任务。')
    post(
      'discussion',
      scene === 3
        ? "## 两张单可以合并排查\n\n共同点是**从详情返回列表**后，原有的筛选条件丢失。\n\n| 问题单 | 复现路径 | 需要核对 |\n| --- | --- | --- |\n| 25761001 | 查看详情后返回 | 筛选条件是否恢复 |\n| 25761006 | 搜索后进入详情再返回 | 搜索词是否保留 |\n\n### 建议先看这两处\n\n1. 进入详情前，记录列表的 `filter` 和 `page`。\n2. 返回列表后，对比地址栏参数与首次请求的参数。\n\n> 两张单的现象相似，是否同一根因还需要验证。\n\n```ts\nconst query = new URLSearchParams(location.search)\nconst filter = query.get('filter')\n```"
        : '25761001 和 25761006 都提到从详情返回后筛选条件丢失，描述相似。还没有启动子 Agent。',
    )
    if (scene >= 4) {
      threads[0]!.Batches = [batch.ID]
      batches.push(batch)
      post('user', '那就合并这两张，帮我安排一下分工。')
      post(
        'discussion',
        '建议合并排查两张搜索问题单，各自保留验收点。订单重复提交等退款规则明确后再看。',
      )
    }
    if (scene >= 5) post('user', '退款与订单先放一放，先分析前三项。', batch.ID)
    if (scene === 6) {
      post('user', '上次上传的结论是什么？')
      post('query', '上次记录了请求超时，尚未确认根因。当前三个子会话仍在独立分析。')
    }
    if (scene === 7) {
      post('user', '翻页也看一下')
      post('clarify', '补充到哪项任务？尚未投递。')
    }
    if (scene === 8) post('follow', '已关联 25761001，复现步骤已送达原会话。')
    if (scene === 9) post('discussion', '三个执行名额都在使用。登录排查排在下一位。')
    if (scene === 10) post('discussion', '分页分析已返回。登录排查已在新的子会话开始。')
    if (scene === 11)
      post('proposal', '来自搜索子会话的请求超出任务授权，未执行。\n重构整个筛选组件。', batch.ID)
    if (scene >= 13) {
      const follow: Conversation = {
        ...threads[0]!,
        ID: 'follow',
        Title: '上传策略跟进',
        Messages: [],
        Batches: [],
      }
      post('user', '刚才那批 DTS 还有什么在等我？', '', follow.Messages!)
      post('query', '只有大文件上传超时的处理策略需要你决定。', batch.ID, follow.Messages!)
      if (scene === 13) threads.unshift(follow)
      else threads.push(follow)
    }
    if (scene >= 14) {
      post('activity', '上传策略已答复 · 唤醒调度')
      post('activity', '决定已消费 · 主控待机')
    }
    if (scene === 15) post('discussion', '已收到四份回复，其中三份已核实。登录任务仍在核对回执。')
    if (scene >= 16)
      post(
        'summary',
        '已核对 4 项执行回执，另有 2 项未执行。' +
          tasks
            .filter((t) => t.ResultID)
            .map((t) => '\n• ' + t.Title + ' · ' + t.Agent + '\n' + t.Summary)
            .join(''),
        batch.ID,
      )
    if (scene >= 18) post('discussion', '搜索和分页已分别通过相关测试。两项尚未合并验证。')
    if (scene >= 20) post('discussion', '搜索分支已创建模拟 MR，等待人工检视。分页分支仍在本地。')
    if (scene >= 21) {
      const single = task(6, scene === 21 ? 'unavailable' : scene === 22 ? 'running' : 'analyzed')
      single.Sources = [1]
      batches.unshift({
        ...batch,
        ID: 'export',
        Worker: 'dsh',
        Tasks: [single],
        Sources: [sources[7]!],
        State: scene < 23 ? 'running' : 'done',
        Active: scene === 22 ? 1 : 0,
      })
      threads[0]!.Batches!.push('export')
      post('user', '请安排子 Agent 排查 25761008 的导出超时。', 'export')
      if (scene >= 23) post('query', single.Summary, 'export')
    }
    if (scene === 24)
      threads.push({ ...threads[0]!, ID: 'chat', Title: '讨论筛选策略', Batches: [], Messages: [] })
  }
  const sessions = tasks
    .filter((t) => t.State === 'verified')
    .map((t) => {
      const first = t.ID === 'T-1'
      const run = {
        Command: 'node --test',
        Output: '样例输出',
        Exit: 0,
        Passed: first ? 12 : 8,
        Failed: [],
        Complete: true,
      }
      const change = {
        State: 'verified',
        CommandID: t.ID,
        Turn: 'sample',
        Base: 'main',
        Before: '',
        After: '',
        Summary: '模拟修改',
        Check: 'node --test',
        Version: 1,
        Program: 'node',
        Output: '模拟通过',
        ExecutionID: t.ExecutionID,
        Path: first ? 'src/Search.ts' : 'src/Page.ts',
        Branch: t.Branch,
        Commit: 'c3ade703',
        Exit: 0,
        Args: ['--test'],
        Tests: {
          Name: 'node --test',
          Existing: [],
          Added: [],
          Note: '独立分支通过 ' + run.Passed + ' 项',
          Baseline: run,
          Related: run,
          Full: run,
        },
      }
      return {
        ID: t.SessionID,
        TaskBranch: t.Branch,
        ProjectID: sampleProject.ID,
        ExecutionID: t.ExecutionID,
        TaskID: t.ID,
        BotOwner: bot.ID,
        GroupState: t.Agent === 'codex' ? 'project' : 'local',
        Workspace: t.Workspace,
        Title: t.Title,
        Directory: sampleProject.Directory,
        Installation: {
          Agent: t.Agent,
          Source: 'sample',
          Path: '',
          Version: '',
          Transport: 'mock',
          Features: {
            Text: true,
            Stream: false,
            Queue: false,
            Steer: false,
            Interrupt: false,
            Resume: false,
            Pagination: false,
            Questions: false,
            StructuredEdit: false,
            ReadOnly: true,
          },
          DeclaresQuestions: false,
          Reason: '',
        },
        SubmitPlan: null,
        Archived: false,
        Cleaned: false,
        Origin: 'bot',
        LimitReason: '',
        Snapshots: null,
        Imported: false,
        Promoted: false,
        Decisions: null,
        Program: t.Program,
        Model: 'Mock',
        Provider: 'sample',
        Version: '',
        Thread: 'sample',
        Turn: 'sample',
        State: 'ready',
        Notice: '',
        Paused: false,
        Messages: null,
        Queue: null,
        Seq: 1,
        Changes: [change],
        Ship:
          scene >= 20 && first
            ? {
                Note: '模拟提交',
                Commit: 'ce48ac39',
                Push: t.Branch,
                MR: 'MR !128',
                Stage: 'done',
                Plan: { Method: 'mr', Target: 'main', Sync: false },
              }
            : null,
      } satisfies LiveSession
    })
  return {
    bots,
    batches,
    threads,
    question,
    sessions,
    async call<T>(method: string, ...args: unknown[]): Promise<T> {
      const input = args[0] as Record<string, string>
      const b = batches.find((x) => x.ID === input?.BatchID) ?? batch
      let result: unknown
      switch (method) {
        case 'BotHosts':
          result = ['zcode', 'opencode-acp', 'agy', 'dsh'].map((Agent) => ({
            Agent,
            Path: 'sample-' + Agent,
          }))
          break
        case 'BotModelChoices':
          result =
            args[0] === 'codex'
              ? ['GPT-5.4', 'GPT-5.3-Codex', 'GPT-5.4 mini']
              : ['small', 'medium', 'large'].map((m) => args[0] + '-' + m)
          break
        case 'PreviewBotExecution':
        case 'ApplyBotExecution': {
          const x = args[0] as Partial<ProjectBot> & {
            BotID: string
            Pools: ProjectBot['WorkerPools']
          }
          const owner = bots.find((v) => v.ID === x.BotID)!
          const next = {
            ...owner,
            Execution: x.Execution ?? owner.Execution,
            HostModel: x.HostModel,
            Revision: (owner.Revision || 0) + 1,
          }
          if (x.Binding)
            Object.assign(next, { Binding: x.Binding, WorkerPools: x.Pools, Limit: x.Limit })
          const w = policies.get(x.BotID)
          const nextScope = w ? scope(w.Scope, next) : undefined
          if (method === 'PreviewBotExecution')
            result = {
              Bot: next,
              Scope: nextScope,
              TrustKey: x.Execution?.Autonomous ? 'mock-project' : '',
            }
          else {
            if (w && nextScope) {
              w.Scope = nextScope
              w.Revision++
            }
            Object.assign(owner, next)
            result = next
          }
          break
        }
        case 'SaveBotTools': {
          const bot = bots.find((b) => b.ID === args[0])!
          bot.Tools = args[2] as ProjectBot['Tools']
          bot.Revision++
          result = { ...bot }
          break
        }
        case 'BotToolCatalog':
          result = sampleToolCatalog()
          break
        case 'WorkerPrograms':
          result = ['dsh', 'opencode-acp'].map((Agent) => ({ Agent }))
          break
        case 'ProjectBots':
          result = [...bots]
          break
        case 'BotCounts':
          result = Object.fromEntries(
            bots.map((b) => {
              const group = batches.filter((x) => x.BotID === b.ID)
              const tasks = [
                ...new Map(group.flatMap((x) => x.Tasks || []).map((t) => [t.ID, t])).values(),
              ]
              const count = (...states: string[]) =>
                tasks.filter((t) => states.includes(t.State)).length
              const Running = count('running', 'checking'),
                Done = count('verified', 'analyzed', 'scoped')
              const Queued = count('ready'),
                Failed = count('failed', 'interrupted', 'unavailable', 'unconfirmed')
              return [
                b.ID,
                {
                  Work: policies.get(b.ID)?.State,
                  Conversations: threads.filter((x) => x.BotID === b.ID).length,
                  Used: Running,
                  Done,
                  Running,
                  Queued,
                  Failed,
                  Active: group.some((x) => ['running', 'paused'].includes(x.State)),
                  Pending: tasks.length - Running - Done - Queued - Failed,
                },
              ]
            }),
          )
          break
        case 'PreviewBotCleanup':
          result = { Count: 0, Skipped: 0, Token: '', Block: '' }
          break
        case 'DeleteBot': {
          const i = bots.findIndex((b) => b.ID === args[1])
          if (batches.some((b) => b.BotID === args[1] && !['done', 'cancelled'].includes(b.State)))
            throw new Error('请先结束活动任务')
          if (i >= 0) bots.splice(i, 1)
          for (const c of threads) if (c.BotID === args[1]) c.Draft = ''
          break
        }
        case 'BotBatches':
          result = batches
          break
        case 'InitialBotConversation':
          result = threads.find((c) => c.BotID === args[0]) || { ID: '' }
          break
        case 'DeleteBotConversation': {
          const i = threads.findIndex((c) => c.BotID === args[1] && c.ID === args[2])
          if (i >= 0) threads.splice(i, 1)
          break
        }
        case 'OpenBotReference': {
          const { Ref } = args[0] as import('../client/projectBots.js').BotReference
          if (/^(https?:|localhost:|[0-9.]+:)|\.md(?:$|#)/i.test(Ref))
            throw new Error('本地演示不会启动外部应用，可复制链接。')
          result = {
            Path: Ref.split('#')[0],
            Text: '// 模拟预览 · 未读取本机文件\nexport const ready = true',
            Line: 2,
          }
          break
        }
        case 'BotConversations':
          result = threads.filter((c) => c.BotID === args[0])
          break
        case 'BotWorkBranches':
          result = ['main', 'develop', 'release']
          break
        case 'PreviewBotWork':
          result = scope(args[1] as Config, args[0] as ProjectBot)
          break
        case 'BotWork':
          result = policies.get(String(args[0])) ?? { State: 'manual' }
          break
        case 'ControlBotWork': {
          const work = policies.get(String(args[0]))!
          work.Revision++
          work.State = args[2] === 'pause' ? 'paused' : args[2] === 'revoke' ? 'revoked' : 'active'
          if (args[2] === 'check')
            work.History?.unshift({
              Started: Date.now() - 1320,
              Finished: Date.now(),
              State: 'done',
              Detail: '已检查 · 暂无新增问题单',
            })
          break
        }
        case 'CreateWorkingBot':
        case 'UpdateBotWork':
        case 'SaveBot': {
          const { Bot, Config } = args[0] as { Bot?: ProjectBot; Config?: Config }
          const entry = Bot ?? (args[0] as ProjectBot)
          const saved = { ...entry, ID: entry.ID || crypto.randomUUID() }
          if (Config)
            policies.set(saved.ID, {
              Scope: scope(Config, saved),
              State: 'active',
              Checking: false,
              Revision: 1,
              Due: Date.now() + Config.Minutes * 60000,
              History: [
                {
                  Started: Date.now() - 2200,
                  Finished: Date.now(),
                  State: 'done',
                  Detail: '已记录 3 张存量问题单，本次未派发。',
                },
              ],
            })
          if (!entry.ID) {
            bots.unshift(saved)
            const thread = crypto.randomUUID()
            const work = policies.get(saved.ID)
            if (work) work.Topic = thread
            threads.unshift({
              ID: thread,
              BotID: saved.ID,
              Revision: 1,
              Title: work ? '主动工作' : '新对话',
              Batches: [],
              Messages: work
                ? [
                    {
                      ID: crypto.randomUUID(),
                      Stamp: Math.round(Date.now() / 1000),
                      Kind: 'discussion',
                      Body: '首次检查完成，已记住 3 项存量。后续只处理新变化。',
                      Ref: '',
                    },
                  ]
                : [],
              Draft: '',
            })
            if (work && saved.Binding?.Agent) {
              const active = {
                ...task(0, 'running'),
                Sources: [1],
                Title: 'DTS 25761008 · 订单列表筛选条件丢失',
                Mode: work.Scope.Level,
                Agent: work.Scope.Worker,
                Summary: '正在核对筛选状态恢复逻辑',
                Attempt: crypto.randomUUID(),
                Context: {
                  SessionID: '会话-1',
                  Thread: '模拟',
                  ExecutionID: '运行-1',
                  Model: work.Scope.WorkerModels?.[0] || '默认模型',
                  MandateID: '模拟',
                },
              }
              const next = {
                ...batch,
                Contract: 1,
                Claim: '模拟认领',
                ID: crypto.randomUUID(),
                BotID: saved.ID,
                Authorization: '模拟',
                Target: work.Scope.Branch,
                Mode: active.Mode,
                State: 'running',
                Tasks: [active],
                Active: 1,
                Sources: [active.Title],
              }
              batches.unshift(next)
              threads[0]!.Batches = [next.ID]
              post(
                'discussion',
                '刚刚发现一张新指派的问题单，已按执行配置交给子任务处理。',
                '',
                threads[0]!.Messages!,
              )
            }
          } else
            bots.splice(
              bots.findIndex((b) => b.ID === entry.ID),
              1,
              saved,
            )
          result = saved
          break
        }
        case 'BotLimit':
          result = Object.assign(bots.find((b) => b.ID === args[0])!, { Limit: Number(args[1]) })
          break
        case 'SaveBotDraft': {
          const c = threads.find((x) => x.ID === args[1])!
          c.Draft = String(args[2])
          result = ++c.Revision
          break
        }
        case 'OpenBotConversation': {
          const c: Conversation = {
            ID: crypto.randomUUID(),
            BotID: String(args[0]),
            Revision: 1,
            Title: '新对话',
            Batches: [],
            Messages: [],
            Draft: '',
          }
          threads.unshift(c)
          result = c
          break
        }
        case 'PrepareTaskTransfer':
        case 'PreviewTaskTransfer':
        case 'DecideTaskTransfer': {
          const t = b.Tasks!.find((x) => x.ID === input.TaskID)!
          if (method === 'PrepareTaskTransfer') {
            t.Handoff = {
              ID: crypto.randomUUID(),
              Stage: 'review',
              Session: t.SessionID,
              From: t.Agent,
              OldModel: t.Context?.Model || '',
              Agent: input.Agent!,
              Model: input.Model!,
              Note: input.Note!,
              Record: t.Summary,
            }
            t.State = 'interrupted'
            b.Revision++
          } else if (method === 'PreviewTaskTransfer') {
            result = {
              Key: t.Handoff!.ID,
              Content: [
                t.Title,
                t.Summary,
                t.Handoff!.Note,
                '仅分析，核对验收条件后回报，不修改代码。',
              ].join('\n'),
              Directory: sampleProject.Directory,
            }
          } else {
            const h = t.Handoff!
            t.Previous = [...(t.Previous || []), t.SessionID]
            t.Results = [...(t.Results || []), '模拟停止回执']
            t.SessionID = crypto.randomUUID()
            t.ExecutionID = crypto.randomUUID()
            t.Attempt = crypto.randomUUID()
            if (!input.Restore) t.Agent = h.Agent
            t.Context = {
              SessionID: t.SessionID,
              ExecutionID: t.ExecutionID,
              Thread: '模拟线程',
              Model: input.Restore ? h.OldModel : h.Model || '默认模型',
              MandateID: '模拟',
            }
            h.Stage = input.Restore ? 'restored' : 'transferred'
            t.State = 'running'
            t.Summary = input.Restore ? '原执行者继续分析' : '已接手，核对已有证据'
            b.Revision++
            if (b.Tasks?.length === 4) {
              const attempt = t.Attempt
              window.setTimeout(() => {
                if (t.Attempt !== attempt || t.State !== 'running') return
                b.Tasks?.forEach((row, i) => {
                  if (!row.SessionID) {
                    row.SessionID = '模拟补位'
                    row.ExecutionID = '模拟补位执行'
                  }
                  row.State = 'analyzed'
                  row.ResultID = '模拟回执-' + i
                  row.Summary = [
                    '返回列表时未恢复筛选条件',
                    '回调重试耗尽',
                    '游标重复',
                    '导出锁未释放',
                  ][i]!
                })
                b.State = 'done'
                b.Active = 0
                b.Revision++
                const topic = threads.find((c) => c.Batches?.includes(b.ID))
                if (topic)
                  post(
                    'summary',
                    '已收齐 4 项分析。建议先恢复列表筛选条件并核对分页游标，再分别检查回调重试与导出锁释放。仅分析，未修改代码。',
                    b.ID,
                    topic.Messages!,
                  )
              }, 12000)
            }
          }
          break
        }
        case 'PostBotMessage': {
          const c = threads.find((x) => x.ID === input.ConversationID)!
          post('user', input.Text!, '', c.Messages!)
          c.Draft = ''
          if (c.Title === '新对话') c.Title = input.Text!.slice(0, 16)
          const owner = bots.find((v) => v.ID === c.BotID)!
          const worker = owner.Binding?.Agent || owner.HostAgent || 'codex'
          if (
            input.Text!.includes('Codex') &&
            input.Text!.includes('25761008') &&
            !input.Text!.includes('25761042')
          ) {
            const t = {
              ...task(0, 'candidate'),
              ID: crypto.randomUUID(),
              Title: 'DTS 25761008 · 导出异常排查',
              Sources: [1],
              Agent: worker,
              Once: { Agent: 'codex', IntentRef: input.ID!, Quote: input.Text!, Confirmed: false },
            }
            const one = {
              ...batch,
              ID: crypto.randomUUID(),
              Worker: worker,
              Contract: 1,
              BotID: c.BotID,
              State: 'review',
              Authorization: '',
              Tasks: [t],
              Sources: [input.Text!],
            }
            batches.unshift(one)
            c.Batches = [...(c.Batches || []), one.ID]
            post('discussion', '要把这张问题单的详情交给 Codex 分析吗？', '', c.Messages!)
            result = one.ID
            break
          }
          if (input.Text!.includes('25761042') && !c.Batches?.length) {
            const ids = ['25761008', '25761021', '25761036', '25761042']
            const tasks = ids.map((_, i) => ({
              ...task(i, i === 3 ? 'ready' : 'running'),
              Agent: worker,
              Attempt: crypto.randomUUID(),
              Title: ['订单列表筛选条件丢失', '登录回调偶发超时', '分页结果重复', '导出任务卡住'][
                i
              ]!,
              Sources: [i + 1],
              Summary: [
                '追踪列表状态恢复逻辑',
                '检查回调超时与重试策略',
                '核对分页游标',
                '等待空闲执行槽',
              ][i]!,
            }))
            const sample = {
              ...batch,
              ID: crypto.randomUUID(),
              BotID: c.BotID,
              Contract: 1,
              State: 'review',
              Authorization: '',
              Tasks: tasks.map((t) => ({
                ...t,
                State: 'candidate',
                SessionID: '',
                ExecutionID: '',
                Attempt: '',
              })),
              Active: 0,
              Sources: ids,
            }
            if (input.Text!.includes('并行')) {
              sample.State = 'running'
              sample.Authorization = '模拟只读'
              sample.Active = Math.min(owner.Limit || 3, tasks.length)
              sample.Worker = worker
              const models = Object.values(owner.WorkerPools || {}).flat()
              sample.Tasks = tasks.map((t, i) => ({
                ...t,
                State: i < sample.Active ? 'running' : 'ready',
                Context:
                  i < sample.Active
                    ? {
                        SessionID: t.SessionID,
                        Thread: '模拟',
                        ExecutionID: t.ExecutionID,
                        Model: owner.Binding?.Fixed || models[i] || '默认模型',
                        MandateID: '模拟',
                      }
                    : undefined,
              }))
            }
            batches.unshift(sample)
            c.Batches = [sample.ID]
            post(
              'discussion',
              sample.Authorization
                ? '已将 4 张问题单分开分析。每项独立跟进，全部完成后一起汇总。'
                : '已拆成 4 项独立分析，确认后最多同时执行 3 项。',
              '',
              c.Messages!,
            )
            result = sample.ID
            break
          }
          if (input.Text!.includes('分工') && !batches.length) {
            batches.push(batch)
            c.Batches = [batch.ID]
          }
          post(
            'discussion',
            '模拟演练 · 可从场景菜单选择下一项，不会启动本机 Agent。',
            '',
            c.Messages!,
          )
          result = c.Batches?.at(-1) || ''
          break
        }
        case 'GetBotDeliveryDefaults':
          result = defaults
          break
        case 'SaveBotDeliveryDefaults':
          defaults = { ...(args[2] as Record<string, unknown>), Revision: Number(args[1]) + 1 }
          result = defaults
          break
        case 'PlanDelivery':
          result = {
            Root: sampleProject.Directory,
            Remote: 'team/orbit-web',
            Head: 'c3ade703',
            Token: 'sample',
          }
          break
        case 'ApprovePlan':
          b.Authorization = '模拟'
          b.Mode = String(input.Mode)
          b.Target = String(input.Target ?? '')
          b.State = input.Start ? 'running' : 'approved'
          b.Tasks?.forEach((t) => {
            t.State = (input.Deferred as unknown as string[])?.includes(t.ID)
              ? 'deferred'
              : 'running'
          })
          for (const t of b.Tasks || [])
            if (t.Once) {
              t.Agent = (input.Workers as unknown as Record<string, string>)[t.ID] || b.Worker
              t.Once.Confirmed = t.Agent === t.Once.Agent
              t.Attempt = crypto.randomUUID()
              t.SessionID = '模拟分析'
              t.ExecutionID = '模拟执行'
              t.Summary = '核对导出记录'
              b.Active = 1
            }
          if (b.Sources.includes('25761042')) {
            let assigned = 0
            b.Tasks?.forEach((t) => {
              if (t.State === 'running') {
                if (++assigned > 3) t.State = 'ready'
                else {
                  t.SessionID = '模拟会话-' + assigned
                  t.ExecutionID = '模拟执行-' + assigned
                }
              }
            })
            b.Active = Math.min(3, assigned)
          }
          result = b
          break
        case 'BatchReport':
          result = tasks.map((t) => t.Title + ' · ' + t.Summary).join('\n')
          break
        case 'ControlBatch':
          b.State = input.Action === 'pause' ? 'paused' : 'running'
          result = b
          break
        case 'PreviewBotChanges':
          result = {
            Repository: sampleProject.Directory,
            Token: 'mock',
            Items: Object.entries(input.Paths!).map(([id, File]) => ({
              TaskID: id,
              File,
              Head: 'c3ade703',
              Test: 'node --test',
            })),
          }
          break
        case 'GitPreview':
          result = {
            Branch: tasks.find((t) => t.SessionID === args[0])?.Branch,
            Session: args[0],
            Directory: sampleProject.Directory,
            Owned: 1,
            Remote: 'team/orbit-web',
            Branches: ['main'],
            Token: 'sample',
          }
          break
        default:
          throw new Error('模拟体验只显示样例，不执行外部操作。')
      }
      return structuredClone(result) as T
    },
  }
}
