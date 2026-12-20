import {
  contractVersion,
  type ArgusEvent,
  type ArgusPort,
  type Snapshot,
} from '../contracts/argus.js'

export interface ClientState {
  transport: 'offline' | 'syncing' | 'online'
  snapshot: Snapshot | null
}

interface Connection {
  unsubscribe?: () => void
  pending: Map<number, ArgusEvent>
  pull?: { done: Promise<void>; finish: () => void }
}

// Only the next fragment for an existing agent message can be reduced locally.
// Keep previously published snapshots intact for renderers holding old references.
function append(snapshot: Snapshot, event: ArgusEvent): Snapshot | null {
  if (event.type !== 'text.delta' || event.seq !== snapshot.seq + 1) return null
  const i = snapshot.sessions.findIndex((s) => s.id === event.sessionId)
  const session = snapshot.sessions[i]
  if (session?.status !== 'running' || session.turnId !== event.turnId) return null
  const j = session.messages.findIndex((m) => m.id === event.messageId)
  const message = session.messages[j]
  if (message?.role !== 'agent') return null

  const messages = [...session.messages]
  messages[j] = { ...message, text: message.text + event.text }
  const sessions = [...snapshot.sessions]
  sessions[i] = { ...session, messages }
  return { ...snapshot, seq: event.seq, sessions }
}

export function createSync(port: ArgusPort, onChange: (state: ClientState) => void) {
  let current: Connection | null = null
  let snapshot: Snapshot | null = null
  // Keep the highest observed sequence across reconnects, even if a pull was cancelled.
  let observed = -1

  function close(connection: Connection) {
    if (current !== connection) return
    current = null
    connection.pending.clear()
    connection.pull?.finish()
    try {
      connection.unsubscribe?.()
    } catch {
      // The listener is already invalidated, even if the transport failed to remove it.
    }
    if (!current) onChange({ transport: 'offline', snapshot })
  }

  function receive(connection: Connection, event: ArgusEvent) {
    if (current !== connection || event.seq <= (snapshot?.seq ?? -1)) return
    if (!Number.isSafeInteger(event.seq) || connection.pending.has(event.seq)) return
    observed = Math.max(observed, event.seq)
    if (connection.pull) {
      connection.pending.set(event.seq, event)
      return
    }
    const next = snapshot && append(snapshot, event)
    if (next) {
      snapshot = next
      onChange({ transport: 'online', snapshot })
      return
    }
    connection.pending.set(event.seq, event)
    start(connection)
  }

  async function reconcile(connection: Connection) {
    // A response can predate notifications delivered while the request was in flight.
    // Bound follow-up reads so a permanently stale service cannot spin the client.
    let floor = snapshot?.seq ?? -1
    for (let attempt = 0; attempt < 3 && current === connection; attempt++) {
      let result
      try {
        result = await port.snapshot()
      } catch {
        return close(connection)
      }
      if (current !== connection) return
      if (!result.ok) break
      const base = result.value
      if (base.version !== contractVersion || !Number.isSafeInteger(base.seq) || base.seq < 0) break
      if (base.seq < floor) continue
      let candidate: Snapshot = snapshot?.seq === base.seq ? snapshot : structuredClone(base)
      for (const seq of connection.pending.keys()) {
        if (seq <= candidate.seq) connection.pending.delete(seq)
      }
      while (candidate.seq < observed) {
        const event = connection.pending.get(candidate.seq + 1)
        if (!event) break
        const next = append(candidate, event)
        if (!next) break
        connection.pending.delete(event.seq)
        candidate = next
      }
      floor = candidate.seq
      if (candidate.seq < observed) continue

      snapshot = candidate
      observed = candidate.seq
      connection.pull?.finish()
      connection.pull = undefined
      onChange({ transport: 'online', snapshot })
      return
    }
    close(connection)
  }

  function start(connection: Connection) {
    // Publish the single-flight promise before subscribing. A port may deliver
    // events synchronously, and disconnect must settle even a hung snapshot read.
    let finish!: () => void
    const done = new Promise<void>((resolve) => {
      finish = resolve
    })
    connection.pull = { done, finish }
    onChange({ transport: 'syncing', snapshot })
    if (current !== connection) return done
    if (!connection.unsubscribe) {
      try {
        const unsubscribe = port.subscribe((event) => receive(connection, event))
        if (current !== connection) {
          unsubscribe()
          return done
        }
        connection.unsubscribe = unsubscribe
      } catch {
        close(connection)
        return done
      }
    }
    void reconcile(connection)
    return done
  }

  return {
    connect(): Promise<void> {
      if (current) return current.pull?.done ?? Promise.resolve()
      current = { pending: new Map() }
      return start(current)
    },
    async covers(seq: number): Promise<boolean> {
      const connection = current
      if (!connection) return false
      if ((snapshot?.seq ?? -1) < seq) {
        observed = Math.max(observed, seq)
        await (connection.pull?.done ?? start(connection))
      }
      return current === connection && (snapshot?.seq ?? -1) >= seq
    },
    disconnect(): void {
      if (current) close(current)
    },
  }
}
