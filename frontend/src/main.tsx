import './ui/window.css'
import { DisplayProvider } from './ui/Display.js'
import { createRoot } from 'react-dom/client'
import { nextRecovery } from './client/pool.js'
import { desktop } from './client/desktop.js'
import { openWorkspace } from './client/workspace.js'
import { createSync } from './client/sync.js'
import { projects } from './mock/fixture.js'
import { Workbench } from './ui/Workbench.js'

const root = createRoot(document.getElementById('root')!)
function unavailable() {
  const controls = window.wails?.Window
  root.render(
    <div className="startup recovery" role="alert">
      <strong>Argus · Mock · 模拟数据</strong>
      <h1>未能恢复本地工作区</h1>
      <p>
        请检查磁盘空间和用户目录权限后重新加载。
        <br />
        如果仍然无法打开，请退出并保留原有数据和备份。
      </p>
      <div>
        {controls ? (
          <button onClick={() => controls.Close()}>退出 Argus</button>
        ) : (
          <span>按 Alt + F4 关闭窗口</span>
        )}
        <button className="primary" onClick={() => location.reload()}>
          重新加载
        </button>
      </div>
    </div>,
  )
}
async function start() {
  const { local, controls } = await desktop()
  const [workspace, display] = await Promise.all([openWorkspace(local), local.LoadDisplay()])
  // Only the Mock driver advances a submitted analysis. Opening a view never sends a command.
  const clocks = new Map<string, number>()
  let wake: number | undefined
  let stopped = false
  function stop() {
    if (stopped) return
    stopped = true
    window.clearTimeout(wake)
    for (const timer of clocks.values()) clearTimeout(timer)
    clocks.clear()
    sync.disconnect()
  }
  function failed() {
    if (stopped) return
    stop()
    unavailable()
  }
  const sync = createSync(workspace.port, ({ transport, snapshot }) => {
    if (stopped) return
    if (!snapshot) {
      if (transport === 'offline') failed()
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
          else void workspace.expireLimits().catch(failed)
        }
        checkDeadline()
      }
      for (const s of snapshot.sessions) {
        if (s.status !== 'running' || !s.turnId || clocks.has(s.turnId)) continue
        const turnId = s.turnId
        const timer = window.setTimeout(() => {
          clocks.delete(turnId)
          void workspace.tick(s.id, turnId).catch(failed)
        }, 1250)
        clocks.set(turnId, timer)
      }
    }
    root.render(
      <DisplayProvider initial={display} local={local}>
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
        />
      </DisplayProvider>,
    )
  })
  window.addEventListener('pagehide', stop, { once: true })
  await sync.connect().catch(failed)
}
void start().catch(unavailable)
