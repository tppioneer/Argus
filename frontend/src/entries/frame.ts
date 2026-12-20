import './common'
import { isNativeWindow } from '../services/window'
import './frame.css'

const shell = document.createElement('iframe')
shell.dataset.argusApp = ''
shell.title = 'Argus'
function loadThread() {
  const dest = 'argus-workbench.html' + location.search + location.hash
  if (isNativeWindow()) {
    location.replace(dest)
    return
  }
  shell.src = dest
}
let theme: MutationObserver | undefined
shell.addEventListener('load', () => {
  const root = shell.contentDocument?.documentElement
  if (!root) return
  const sync = () => {
    document.body.classList.toggle('dark', root.dataset.theme === 'dark')
  }
  theme?.disconnect()
  theme = new MutationObserver(sync)
  theme.observe(root, { attributes: true, attributeFilter: ['data-theme'] })
  sync()
})
loadThread()
if (!isNativeWindow()) {
  document.body.append(shell)
  window.addEventListener('hashchange', () => location.reload())
}
