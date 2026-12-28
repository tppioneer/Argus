import { displayDefaults, type LocalData, type Preferences } from '../contracts/local.js'

// Vite development preview only. Never bundled into the Windows client.
const defaults: Preferences = {
  theme: 'system',
  continuousSummary: false,
  sidebarCollapsed: false,
  lastProjectId: '',
  lastSessionId: '',
  lastModelId: '',
}
export const previewData: LocalData = {
  async LoadDisplay() {
    const value = localStorage.getItem('argus.preview.display')
    return value ? { ...displayDefaults, ...JSON.parse(value) } : displayDefaults
  },
  async SaveDisplay(value) {
    localStorage.setItem('argus.preview.display', JSON.stringify(value))
  },
  async LoadPreferences() {
    const value = localStorage.getItem('argus.preview.settings')
    return value ? { ...defaults, ...JSON.parse(value) } : defaults
  },
  async SavePreferences(value) {
    localStorage.setItem('argus.preview.settings', JSON.stringify(value))
  },
  async LoadWorkspace() {
    return localStorage.getItem('argus.preview.snapshot') ?? ''
  },
  async SaveSettings(prefs, checkpoint) {
    localStorage.setItem('argus.preview.settings', JSON.stringify(prefs))
    localStorage.setItem('argus.preview.snapshot', checkpoint)
  },
  async SaveWorkspace(value) {
    localStorage.setItem('argus.preview.snapshot', value)
  },
}
