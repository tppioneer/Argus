import './ui/window.css'
import { createRoot } from 'react-dom/client'
import { nextRecovery } from './client/pool.js'
import { desktop } from './client/desktop.js'
import { openWorkspace } from './client/workspace.js'
import { createSync } from './client/sync.js'
import { projects } from './mock/fixture.js'
import { Workbench } from './ui/Workbench.js'

const root = createRoot(document.getElementById('root')!)
function unavailable() {
  root.render(
    <div className="startup" role="alert">
      <strong>Argus · Mock · 模拟数据</strong>未能打开本地工作区
      <button className="primary" onClick={() => location.reload()}>
        重新加载
      </button>
    </div>,
  )
}
async function start() {
  const { local, controls } = await desktop()
  const workspace = await openWorkspace(local)
  // Only the Mock driver advances a submitted analysis. Opening a view never sends a command.
  const clocks = new Map<string, number>()
  let wake: number | undefined
  const sync = createSync(workspace.port, ({ transport, snapshot }) => {
    if (!snapshot) {
      if (transport === 'offline') unavailable()
      return
    }
    window.clearTimeout(wake)
    if (transport === 'online') {
      const next = nextRecovery(snapshot)
      if (Number.isFinite(next)) {
        const checkDeadline = () => {
          const remaining = next - Date.now()
          if (remaining > 0)
            wake = window.setTimeout(checkDeadline, Math.min(remaining, 2_147_483_647))
          else void workspace.expireLimits().catch(unavailable)
        }
        checkDeadline()
      }
      for (const s of snapshot.sessions) {
        if (s.status !== 'running' || !s.turnId || clocks.has(s.turnId)) continue
        const turnId = s.turnId
        const timer = window.setTimeout(() => {
          clocks.delete(turnId)
          void workspace.tick(s.id, turnId).catch(unavailable)
        }, 1250)
        clocks.set(turnId, timer)
      }
    }
    root.render(
      <Workbench
        workspace={workspace}
        covers={sync.covers}
        controls={controls}
        state={snapshot}
        transport={transport}
        candidates={projects}
        reconnect={() => {
          sync.disconnect()
          void sync.connect()
        }}
      />,
    )
  })
  window.addEventListener(
    'pagehide',
    () => {
      window.clearTimeout(wake)
      for (const timer of clocks.values()) clearTimeout(timer)
      sync.disconnect()
    },
    { once: true },
  )
  await sync.connect()
}
void start().catch(unavailable)
