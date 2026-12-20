import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { CheckCircle2, ChevronRight, Minus, Moon, PanelLeft, Square, Undo2, X } from 'lucide-react'
import mark from '../../assets/brand/Argus.svg'
import { isNativeWindow, windowAction } from '../../services/window'
import { Preview } from './Preview'
import { ProjectTree } from './ProjectTree'
import { SessionList } from './SessionList'
import { go, useHistory } from './useHistory'
import { projects } from './model'
import './history.css'

function WindowIcons({ toggle }: { toggle: () => void }) {
  const native = isNativeWindow()
  return (
    <div className="windowIcons">
      {native ? (
        <button aria-label="最小化" onClick={() => windowAction('minimize')}>
          <Minus />
        </button>
      ) : (
        <Minus />
      )}
      <button aria-label="最大化或还原" onClick={native ? () => windowAction('maximize') : toggle}>
        <Square />
      </button>
      {native ? (
        <button aria-label="关闭窗口" onClick={() => windowAction('close')}>
          <X />
        </button>
      ) : (
        <X />
      )}
    </div>
  )
}

function App({ hash }: { hash: string }) {
  const c = useHistory(hash)
  const [sidebar, showSide] = useState(true)
  const [max, full] = useState(false)
  const { project, history } = c.view
  return (
    <div className={'desk ' + (max ? 'max' : '')} onClick={() => c.setMenu(null)}>
      <div className={'win ' + (sidebar ? '' : 'hideSide')}>
        <header>
          <div className="brand">
            <img src={mark} alt="" />
            Argus
            <button title="切换侧栏" aria-expanded={sidebar} onClick={() => showSide(!sidebar)}>
              <PanelLeft />
            </button>
          </div>
          <div className="crumb">
            项目 <ChevronRight />
            {projects[project]}
            <ChevronRight />
            <b>{history ? '历史会话' : '项目会话'}</b>
          </div>
          <button
            className={'focus ' + (c.focus ? 'on' : '')}
            aria-pressed={c.focus}
            onClick={() => c.setFocus(!c.focus)}
          >
            <Moon />
            {c.focus ? '专注中' : '专注模式'}
          </button>
          <WindowIcons toggle={() => full(!max)} />
        </header>
        {sidebar && <ProjectTree controller={c} />}
        <main>
          <SessionList controller={c} />
          {c.detail !== -1 && <Preview key={c.detail} controller={c} />}
          {c.message && (
            <div className="toast" role="status">
              <CheckCircle2 />
              {c.message}
              {c.undo && (
                <button onClick={c.undoLast}>
                  <Undo2 />
                  撤销
                </button>
              )}
              <button title="关闭提示" onClick={() => c.notify()}>
                <X />
              </button>
            </div>
          )}
        </main>
      </div>
    </div>
  )
}
const root = createRoot(document.getElementById('root')!)
const render = () => {
  if (location.hash === '#new-session') return go('modes.html#select')
  root.render(<App key={location.hash} hash={location.hash} />)
}
render()
window.addEventListener('hashchange', render)
