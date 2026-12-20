// Local UI demo only. The React workspace still uses the public Argus port.
// The provider can finish an operation before the UI receives its receipt.
import type { ArgusEvent, ArgusPort, Command } from '../src/contracts/argus.js'
import type { createMock } from '../src/mock/index.js'

export function delayedDelivery(
  service: ReturnType<typeof createMock>,
  persist: () => Promise<void>,
  disconnect: () => void,
) {
  const delivered: Partial<Record<Command['type'], number>> = {}
  let lastChunk: ArgusEvent | undefined
  let listener: ((event: ArgusEvent) => void) | undefined
  let pendingReceipt = false
  let revised = false
  let revisedDirectory = false
  let changedFiles = false
  let held: Command | undefined
  let lastAnswer: Command | undefined
  const port: ArgusPort = {
    async snapshot() {
      const result = await service.port.snapshot()
      if (result.ok && changedFiles) {
        const report = result.value.sessions[0]?.reports.at(-1)
        if (report) report.files = [...report.files, 'src/new-login.ts']
      }
      return result
    },
    subscribe(fn) {
      listener = fn
      const detach = service.port.subscribe((event) => {
        if (event.type === 'text.delta') lastChunk = event
        fn(event)
      })
      return () => {
        listener = undefined
        detach()
      }
    },
    async dispatch(input) {
      delivered[input.type] = (delivered[input.type] ?? 0) + 1
      if (input.type === 'answer') lastAnswer = structuredClone(input)
      if (revised && input.type === 'decideProposal') {
        revised = false
        service.reviseProposal(input.sessionId)
      }
      if (revisedDirectory && input.type === 'decideCommand') {
        revisedDirectory = false
        service.reviseCommand(input.sessionId, 'D:\\Projects\\orbit-web\\verification')
      }
      if (pendingReceipt) {
        pendingReceipt = false
        held = structuredClone(input)
        // Apply synchronously, then detach before the queued events or receipt arrive.
        const accepted = service.port.dispatch(input)
        disconnect()
        const result = await accepted
        if (result.ok) await persist()
        throw Error('Mock 已接收，回执未送达')
      }
      return service.port.dispatch(input)
    },
  }
  const active = async () => {
    const result = await service.port.snapshot()
    if (!result.ok) throw Error('Sample not ready')
    return result.value.sessions[0]!
  }
  return {
    port,
    driver: {
      offline: disconnect,
      lateChunk: () => {
        if (lastChunk?.type === 'text.delta')
          listener?.({ ...lastChunk, seq: lastChunk.seq + 1, text: '需要先确定账号关联规则。' })
      },
      async gap() {
        const result = await service.port.snapshot()
        if (result.ok) listener?.({ type: 'state.changed', seq: result.value.seq + 2 })
      },
      announceModels: () => service.setAgent('connected'),
      onlineChunk: () => {
        if (lastChunk) listener?.(lastChunk)
      },
      delayReceipt: () => {
        pendingReceipt = true
      },
      revise: () => {
        revised = true
      },
      move: () => {
        revisedDirectory = true
      },
      async changeFiles() {
        changedFiles = true
        service.setAgent('connected')
      },
      async changeBase() {
        changedFiles = false
        service.changeBase((await active()).projectId)
      },
      async replay() {
        if (!held) throw Error('No pending delivery')
        const original = service.receiptFor(held)
        const reply = await service.port.dispatch(structuredClone(held))
        return { original, reply, delivered }
      },
      async delayedAnswer() {
        if (!lastAnswer) throw Error('No selected answer')
        return service.port.dispatch({ ...lastAnswer, commandId: crypto.randomUUID() })
      },
    },
  }
}
