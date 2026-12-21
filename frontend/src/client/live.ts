import type { Installation } from './capabilities.js'
export type LiveProject = {
  ID: string
  Directory: string
  Name: string
  Branch: string
  Available: boolean
}
export type LiveItem = {
  ExecutionID: string
  ID: string
  Turn: string
  Role: string
  Text: string
  State: string
}
export type LiveSession = {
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
  Messages: LiveItem[] | null
  Queue: LiveItem[] | null
}
type Snapshot = {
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
  | 'remove'
  | 'stop'
  | 'close'
  | 'review'
type Command = {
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
export const livePort = {
  snapshot: () => call<Snapshot>('Snapshot'),
  choose: () => call<string>('ChooseDirectory'),
  async dispatch(c: Command) {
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
  subscribe(update: (data: Snapshot) => void, failed: () => void) {
    let timer = 0,
      closed = false,
      cursor = -1
    const sessions = new Map<string, LiveSession>()
    async function read() {
      try {
        const snap: Snapshot =
          cursor < 0 ? await livePort.snapshot() : await call<Snapshot>('ReadEvents', cursor)
        if (closed) return
        if (cursor !== snap.Seq) {
          if (cursor > snap.Seq) sessions.clear()
          for (const s of snap.Sessions) sessions.set(s.ID, s)
          const list = [...sessions.values()].sort((a, b) => b.Seq - a.Seq)
          update({ ...snap, Sessions: list })
          cursor = snap.Seq
        }
        const active = [...sessions.values()].some(
          (s) => s.State !== 'offline' && s.State !== 'ready',
        )
        timer = window.setTimeout(read, active ? 85 : 320)
      } catch {
        if (!closed) failed()
      }
    }
    void read()
    return () => {
      closed = true
      window.clearTimeout(timer)
    }
  },
}
