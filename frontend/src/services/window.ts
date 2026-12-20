type NativeAction = 'minimize' | 'maximize' | 'close'
interface NativeWindow {
  Minimise(): void
  ToggleMaximise(): void
  Close(): void
}
type DesktopWindow = Window & { wails?: { Window?: NativeWindow } }
export const isNativeWindow = () => document.documentElement.dataset.host === 'wails'
export function windowAction(action: NativeAction): void {
  if (!isNativeWindow()) return
  const host = (window as DesktopWindow).wails?.Window
  if (!host) return
  if (action === 'minimize') host.Minimise()
  else if (action === 'maximize') host.ToggleMaximise()
  else if (action === 'close') host.Close()
}
