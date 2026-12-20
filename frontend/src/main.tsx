import { createRoot } from 'react-dom/client'
import { desktop } from './client/desktop.js'
import { openWorkspace } from './client/workspace.js'
import { createSync } from './client/sync.js'
import { projects } from './mock/fixture.js'
import { Workbench } from './ui/Workbench.js'
import './ui/window.css'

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
  const sync = createSync(workspace.port, ({ transport, snapshot }) => {
    if (!snapshot) {
      if (transport === 'offline') unavailable()
      return
    }
    root.render(
      <Workbench
        workspace={workspace}
        controls={controls}
        state={snapshot}
        transport={transport}
        candidates={projects}
        reconnect={() => void sync.connect()}
      />,
    )
  })
  window.addEventListener('pagehide', () => sync.disconnect(), { once: true })
  await sync.connect()
}
void start().catch(unavailable)
