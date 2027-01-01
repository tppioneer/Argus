import { host } from './projectBots.js'
import type { Snapshot } from '../contracts/argus.js'

export type Layout = 'auto' | 'full' | 'compact' | 'group' | 'list'
export type BoardTopic = {
  ID: string
  Title: string
  Activity: number
  Total: number
  Done: number
  Waiting: number
  Running: number
  Deleted: boolean
}
export type BotBoardData = {
  Recent: BoardTopic[]
  Current?: BoardTopic | null
  Waiting: { Topic: string; Title: string; Key: string; Summary: string; Decision?: string }[]
  Cards: Card[]
}
export type Board = {
  BotID?: string
  ProjectName?: string
  ID: string
  Name: string
  View: Layout
  Revision: number
  Members: string[]
}
export type Candidate = {
  Key: string
  Project: string
  ProjectName: string
  Title: string
  Agent: string
  Session: string
  Index: string
  Activity: number
}

export type Group = 'run' | 'done' | 'wait' | 'other'
export type Counts = Record<string, Record<Group, number> & { recent?: number }>
export type Card = Candidate & {
  Ticket?: string
  Outcome?: import("./projectBots.js").BotTask["Ticket"]
  UnavailableReason?: string
  Group: Group
  Summary: string
  Decision?: string
  Phase: string
  Since: number
  Observed: number
  Source: 'index' | 'local' | 'unavailable'
  Request: string
  Queue: number
}
type Delta = {
  Reset: boolean
  Cursor: string
  Revision: number
  Total: number
  Upserts: Card[] | null
  Removed: string[] | null
}

export interface Boards {
  bot?: (id: string, topic: string) => Promise<BotBoardData>
  ensure?: (bot: string) => Promise<string>
  read(board: Board, cursor: string): Promise<Delta>
  list(): Promise<Board[]>
  counts(boards: Board[]): Promise<Counts>
  save(b: Board): Promise<Board>
  remove(b: Board): Promise<void>
  candidates(): Promise<Candidate[]>
}

export const liveBoards: Boards = {
  bot: (id, topic) => host('ReadBotBoard', id, topic),
  ensure: (bot) => host('EnsureBotBoard', bot),
  read: (b, cursor) => host('ReadBoard', b.ID, cursor),
  list: () => host('ListBoards'),
  counts: () => host('BoardCounts'),
  save: (b) => host('SaveBoard', b),
  remove: (b) => host('DeleteBoard', b.ID, b.Revision),
  candidates: () => host('BoardCandidates'),
}

function mockGroup(s?: Snapshot['sessions'][number]): Group {
  if (!s || s.archived) return 'other'
  if (s.pending) return 'wait'
  if (s.status === 'running') return 'run'
  if (s.status === 'completed' && !s.queue?.length) return 'done'
  return 'other'
}

// Browser rehearsal data never enters the native profile.
export function mockBoards(snapshot: () => Snapshot): Boards {
  const key = 'argus-mock-boards-v1'
  function list(): Board[] {
    return JSON.parse(localStorage.getItem(key) || '[]')
  }
  function change(b: Board, remove: boolean) {
    const boards = list()
    const i = boards.findIndex((row) => row.ID === b.ID)
    if (b.ID && boards[i]?.Revision !== b.Revision) throw Error('台面已更新，请重新打开')
    const next = { ...b, ID: b.ID || crypto.randomUUID(), Revision: b.Revision + 1 }
    if (remove) boards.splice(i, 1)
    else boards[i < 0 ? boards.length : i] = next
    localStorage.setItem(key, JSON.stringify(boards))
    return next
  }
  const waiting = new Map<string, number>()
  return {
    async read(board, cursor) {
      const state = snapshot()
      const next = board.Revision + '/' + state.seq
      const delta: Delta = {
        Cursor: next,
        Revision: board.Revision,
        Total: board.Members.length,
        Reset: cursor !== next,
        Upserts: [],
        Removed: [],
      }
      if (!delta.Reset) return delta
      const sessions = new Map(state.sessions.map((s) => [s.id, s]))
      const candidates = new Map((await this.candidates()).map((c) => [c.Key, c]))
      delta.Upserts = board.Members.map((Key) => {
        const s = sessions.get(Key)
        const c = candidates.get(Key)
        const base: Card = {
          Key,
          Title: '会话暂不可用',
          Project: '',
          ProjectName: '',
          Session: '',
          Agent: '',
          Index: '',
          Activity: 0,
          Group: 'other',
          Phase: '不可用',
          Summary: '',
          Since: 0,
          Observed: 0,
          Source: 'unavailable',
          Request: '',
          Queue: 0,
        }
        if (!s || !c) return base
        const item = { ...base, ...c, Group: mockGroup(s) }
        item.Source = 'local'
        item.Queue = s.queue?.length ?? 0
        item.Summary = s.messages.at(-1)?.text.slice(0, 120) ?? ''
        if (s.pending) {
          item.Request = s.pending.requestId
          if (!waiting.has(item.Request)) waiting.set(item.Request, Date.now())
          item.Since = waiting.get(item.Request)!
          item.Phase =
            s.pending.kind === 'question'
              ? '等待回复'
              : s.pending.kind === 'command'
                ? '等待许可'
                : '等待审批'
          if (s.pending.kind === 'question') item.Summary = s.pending.prompt
        } else if (s.status === 'running') {
          item.Phase = '进行中'
        } else if (item.Queue) {
          item.Phase = '排队中'
        } else if (s.status === 'completed') {
          item.Phase = '已完成'
        } else
          item.Phase =
            s.status === 'failed' ? '执行失败' : s.status === 'stopped' ? '已停止' : '空闲'
        return item
      })
      return delta
    },
    list: async () => list(),
    async counts(boards) {
      const sessions = new Map(snapshot().sessions.map((s) => [s.id, s]))
      const result: Counts = {}
      for (const b of boards) {
        const totals = { done: 0, run: 0, wait: 0, other: 0 }
        for (const key of b.Members) totals[mockGroup(sessions.get(key))]++
        result[b.ID] = totals
      }
      return result
    },
    save: async (b) => change(b, false),
    remove: async (b) => {
      change(b, true)
    },
    candidates: async () => {
      const state = snapshot()
      return state.sessions
        .filter((s) => !s.archived)
        .map((s) => {
          const Project = s.listProjectId || s.projectId
          return {
            Key: s.id,
            Project,
            ProjectName: state.projects.find((p) => p.id === Project)?.name || '',
            Title: s.title,
            Agent: s.agentId,
            Session: s.id,
            Index: '',
            Activity: 0,
          }
        })
    },
  }
}
