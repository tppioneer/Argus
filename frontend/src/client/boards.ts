import { host } from './projectBots.js'
import type { Snapshot } from '../contracts/argus.js'

export type Layout = 'auto' | 'full' | 'compact' | 'group' | 'list'
export type Board = {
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

export interface Boards {
  list(): Promise<Board[]>
  save(b: Board): Promise<Board>
  remove(b: Board): Promise<void>
  candidates(): Promise<Candidate[]>
}

export const liveBoards: Boards = {
  list: () => host('ListBoards'),
  save: (b) => host('SaveBoard', b),
  remove: (b) => host('DeleteBoard', b.ID, b.Revision),
  candidates: () => host('BoardCandidates'),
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
  return {
    list: async () => list(),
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
