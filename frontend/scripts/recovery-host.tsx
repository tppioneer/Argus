// Vite-only demo for the browser walkthrough. No production entry imports this host.
import '../src/ui/window.css'
import { delayedDelivery } from './delivery-demo.js'
import { createRoot } from 'react-dom/client'
import { Workbench } from '../src/ui/Workbench.js'
import { createMock, projects } from '../src/mock/index.js'
import { createSync } from '../src/client/sync.js'
import { previewData } from '../src/client/preview.js'
import { openWorkspace } from '../src/client/workspace.js'
import type { Command, FailureCode } from '../src/contracts/argus.js'

const root = createRoot(document.getElementById('root')!)
const display = location.search === '?display'
const delayed = display || location.search === '?delivery'
const checkpoint = await previewData.LoadWorkspace()
const service = createMock({
  checkpoint: checkpoint || undefined,
  agentStatus: delayed ? 'connected' : 'missing',
  verification: delayed ? 'passed' : 'failed',
})
const counts: Record<string, number> = {}
const once = new Map<Command['type'], { code: FailureCode; message: string }>([
  ['connect', { code: 'NOT_CONNECTED', message: '模拟连接失败，请重新检测。' }],
  ['send', { code: 'NOT_CONNECTED', message: '模拟执行者暂未收到消息，请重新发送。' }],
])
let awaitingRead = false
const workspace = await openWorkspace({
  ...previewData,
  async LoadWorkspace() {
    if (awaitingRead) {
      awaitingRead = false
      throw Error('模拟回执暂不可读取')
    }
    return previewData.LoadWorkspace()
  },
})
const delivery = delayedDelivery(
  service,
  () => previewData.SaveWorkspace(service.dump()),
  () => sync.disconnect(),
)
workspace.port = delayed
  ? delivery.port
  : {
      ...service.port,
      async dispatch(input) {
        counts[input.type] = (counts[input.type] ?? 0) + 1
        const error = once.get(input.type)
        if (error) {
          once.delete(input.type)
          return { ok: false, error }
        }
        return service.port.dispatch(input)
      },
    }
const expired = { ...projects[1]!, id: 'expired', path: 'D:\\Previous\\nova-api' }
const sync = createSync(workspace.port, ({ snapshot, transport }) => {
  if (!snapshot) return
  root.render(
    <Workbench
      workspace={workspace}
      state={snapshot}
      transport={transport}
      controls={undefined}
      covers={sync.covers}
      candidates={display ? projects.slice(0, 2) : [projects[0]!, expired]}
      reconnect={() => {
        sync.disconnect()
        void sync.connect()
      }}
    />,
  )
})
await sync.connect()
export const driver = {
  ...delivery.driver,
  postponeRead: () => {
    awaitingRead = true
  },
  save: () => previewData.SaveWorkspace(service.dump()),
  signedOut: () => service.setAgent('signedOut'),
  available: () => service.setAgent('available'),
  updateModels: () => service.setAgent('connected', ['GPT-5.3-Codex']),
  noPath: () => service.setPathAvailable(false),
  async advance() {
    const result = await service.port.snapshot()
    if (result.ok) {
      const source = result.value.sessions[0]!
      service.tick(source.id, source.turnId!)
    }
  },
  async pause() {
    const result = await service.port.snapshot()
    if (result.ok) {
      const source = result.value.sessions[0]!
      service.failRun(
        source.id,
        source.preparingReport ? '本轮报告生成中断。' : '模拟分析中断，请重试。',
      )
    }
  },
  async state() {
    const result = await service.port.snapshot()
    if (result.ok) return { counts, snapshot: result.value }
  },
}
