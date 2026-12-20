import './ui/window.css'
import { createRoot } from 'react-dom/client'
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
  const sync = createSync(workspace.port, ({ transport, snapshot }) => {
    if (!snapshot) {
      if (transport === 'offline') unavailable()
      return
    }
    if (transport === 'online') {
      for (const s of snapshot.sessions) {
        if (s.status !== 'running' || s.phase !== 'analysis' || clocks.has(s.id)) continue
        const timer = window.setTimeout(() => {
          clocks.delete(s.id)
          void workspace.tick(s.id).catch(unavailable)
        }, 320)
        clocks.set(s.id, timer)
      }
    }
    root.render(
      <Workbench
        workspace={workspace}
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
      for (const timer of clocks.values()) clearTimeout(timer)
      sync.disconnect()
    },
    { once: true },
  )
  await sync.connect()
}
void start().catch(unavailable)
