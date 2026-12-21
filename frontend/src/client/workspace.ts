import type { ArgusEvent, ArgusPort, Command, Result, Receipt } from '../contracts/argus.js'
import type { LocalData, Preferences } from '../contracts/local.js'
import type { SettingsCommand } from './settings.js'
import { createMock } from '../mock/index.js'

// UI consumes only port, preferences and savePreferences. The scenario controller drives tick.
// Stage each change privately and publish after the corresponding SQLite commit.
export async function openWorkspace(local: LocalData) {
  let preferences = await local.LoadPreferences()
  const saved = await local.LoadWorkspace()
  let needsReload = false
  let current = createMock(saved ? { checkpoint: saved, pauseQueues: true } : {})
  if (saved) {
    const snapshot = await current.port.snapshot()
    if (snapshot.ok && snapshot.value.desktop?.startup === 'projects')
      preferences = { ...preferences, lastSessionId: '' }
  }
  let tail: Promise<void> = Promise.resolve()
  const listeners = new Set<(event: ArgusEvent) => void>()
  function enqueue<T>(work: () => Promise<T>): Promise<T> {
    const result = tail.then(work)
    tail = result.then(
      () => {},
      () => {},
    )
    return result
  }
  type Instance = ReturnType<typeof createMock>
  function commit<T>(change: (draft: Instance) => Promise<T>, prefs?: Preferences): Promise<T> {
    return enqueue(async () => {
      if (needsReload) throw new Error('重新加载本地工作区后再继续。')
      const before = current.dump()
      const draft = createMock({ checkpoint: before })
      const events: ArgusEvent[] = []
      const detach = draft.port.subscribe((event) => events.push(event))
      let result: T
      try {
        result = await change(draft)
        await Promise.resolve()
      } finally {
        detach()
      }
      const after = draft.dump()
      if (after !== before || prefs) {
        try {
          if (prefs) {
            await local.SaveSettings(prefs, after)
            preferences = prefs
          } else await local.SaveWorkspace(after)
        } catch (cause) {
          needsReload = true
          throw cause
        }
        current = draft
        for (const event of events) {
          for (const listener of listeners) {
            queueMicrotask(() => {
              if (listeners.has(listener)) listener(structuredClone(event))
            })
          }
        }
      }
      return result
    })
  }
  const port: ArgusPort = {
    snapshot: () => current.port.snapshot(),
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    async dispatch(command: Command): Promise<Result<Receipt>> {
      const input = structuredClone(command)
      try {
        return await commit((draft) => draft.port.dispatch(input))
      } catch {
        return {
          ok: false,
          error: {
            code: 'STORAGE_UNAVAILABLE',
            message: '未能确认本地保存结果，请重新打开工作台核对。',
          },
        }
      }
    },
  }
  return {
    port,
    // Read through the same serialized queue as commits. Never dispatch while reconciling.
    inspect(command: Command) {
      return enqueue(async () => {
        const data = await local.LoadWorkspace()
        const restored = createMock(data ? { checkpoint: data } : {})
        const result = await restored.port.snapshot()
        const before = await current.port.snapshot()
        if (!result.ok || !before.ok || result.value.seq < before.value.seq)
          throw new Error('尚未取得最新记录')
        const receipt = restored.receiptFor(command)
        if (receipt && receipt.seq > result.value.seq) throw new Error('等待同步完成')
        if (result.value.seq > before.value.seq) current = restored
        needsReload = false
        return { receipt, seq: result.value.seq }
      })
    },
    get preferences() {
      return structuredClone(preferences)
    },
    saveSettings(value: Preferences, commands: SettingsCommand[]) {
      const input = structuredClone(commands)
      return commit(async (draft) => {
        let seq = 0
        for (const command of input) {
          const result = await draft.port.dispatch(command)
          if (!result.ok) throw new Error(result.error.message)
          seq = result.value.seq
        }
        return seq
      }, structuredClone(value))
    },
    savePreferences(value: Preferences) {
      const copy = structuredClone(value)
      return enqueue(async () => {
        await local.SavePreferences(copy)
        preferences = copy
      })
    },
    expireLimits: () => commit(async (draft) => draft.expireLimits()),
    tick: (sessionId: string, turnId?: string) =>
      commit(async (draft) => draft.tick(sessionId, turnId)),
  }
}
