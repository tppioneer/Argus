import type { LocalData, Preferences, DisplayPreferences } from '../contracts/local.js'

interface Runtime {
  Events?: { On(name: string, callback: (event: { data: unknown }) => void): () => void }
  Clipboard: { SetText(text: string): Promise<void> }
  Call: { ByName<T>(method: string, ...args: unknown[]): Promise<T> }
  Window: {
    IsMaximised(): Promise<boolean>
    Minimise(): void
    ToggleMaximise(): void
    Close(): void
  }
}

declare global {
  interface Window {
    wails: Runtime
  }
}
export async function desktop() {
  if (import.meta.env.DEV) {
    const { previewData } = await import('./preview.js')
    return { local: previewData, controls: undefined }
  }
  // The bundled server provides the matching runtime. Never silently fall back
  // to browser storage if a desktop binding is missing.
  const runtime = '/wails/runtime.js'
  await import(/* @vite-ignore */ runtime)
  const { Call, Window } = window.wails
  const call = <T>(method: keyof LocalData, ...args: unknown[]) =>
    Call.ByName<T>('argus.local/desktop/internal/storage.LocalData.' + method, ...args)
  const local: LocalData = {
    LoadDisplay: () => call<DisplayPreferences>('LoadDisplay'),
    SaveDisplay: (value) => call<void>('SaveDisplay', value),
    LoadPreferences: () => call<Preferences>('LoadPreferences'),
    SavePreferences: (value) => call<void>('SavePreferences', value),
    LoadWorkspace: () => call<string>('LoadWorkspace'),
    SaveSettings: (prefs, checkpoint) => call<void>('SaveSettings', prefs, checkpoint),
    SaveWorkspace: (checkpoint) => call<void>('SaveWorkspace', checkpoint),
  }
  return { local, controls: Window }
}
