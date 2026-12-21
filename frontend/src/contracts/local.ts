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
  LoadPreferences(): Promise<Preferences>
  SavePreferences(value: Preferences): Promise<void>
  LoadWorkspace(): Promise<string>
  SaveSettings(value: Preferences, checkpoint: string): Promise<void>
  SaveWorkspace(checkpoint: string): Promise<void>
}
