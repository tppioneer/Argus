// These methods map to the Go service. Only the host owns the storage location.
export interface Preferences {
  theme: 'system' | 'light' | 'dark'
  continuousSummary: boolean
  sidebarCollapsed: boolean
  lastProjectId: string
  lastSessionId: string
  lastModelId: string
}
export interface LocalData {
  LoadDisplay(): Promise<DisplayPreferences>
  SaveDisplay(value: DisplayPreferences): Promise<void>
  LoadPreferences(): Promise<Preferences>
  SavePreferences(value: Preferences): Promise<void>
  LoadWorkspace(): Promise<string>
  SaveSettings(value: Preferences, checkpoint: string): Promise<void>
  SaveWorkspace(checkpoint: string): Promise<void>
}

export type DisplayPreferences = {
  style: 'compact' | 'balanced' | 'large'
  zoom: 90 | 100 | 110 | 125
  rail: number
  open: 'last' | 'fixed' | 'max'
  width: number
  height: number
}

export const displayDefaults: DisplayPreferences = {
  style: 'balanced',
  zoom: 100,
  rail: 0,
  open: 'last',
  width: 1440,
  height: 900,
}
