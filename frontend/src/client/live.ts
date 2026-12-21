import type { Installation } from './capabilities.js'
export type LiveItem = { ID: string; Turn: string; Role: string; Text: string; State: string }
export type LiveSession = {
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
  dispatch: (c: Command) => call<string>('Dispatch', { ...c, ID: crypto.randomUUID() }),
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
          const list = [...sessions.values()]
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
