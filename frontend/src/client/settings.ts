import { defaults } from './actions.js'
import { openCodeModels, type Agent } from './agents.js'
import { optionsFor, poolFor } from './pool.js'
import type {
  Command,
  DesktopSettings,
  PoolSettings,
  Snapshot,
  OpenWith,
} from '../contracts/argus.js'
import type { Preferences } from '../contracts/local.js'

export type SettingsCommand = Extract<
  Command,
  { type: 'poolSave' | 'openWith' | 'desktopSettings' | 'connectOpenCode' | 'connect' }
>
export type SettingsDraft = {
  theme: Preferences['theme']
  continuousSummary: boolean
  desktop: DesktopSettings
  apps: OpenWith
  connected: boolean
  codex: PoolSettings
  opencode?: PoolSettings
}
export function desktopDefaults(index = false): DesktopSettings {
  return {
    displayName: 'Alex Chen',
    startup: 'resume',
    minimize: false,
    historyExpanded: false,
    isolated: false,
    merge: true,
    completed: false,
    defaultModel: '',
    history: { codex: index ? 'all' : 'off', opencode: index ? 'all' : 'off' },
  }
}
export function settingsDraft(state: Snapshot, prefs: Preferences): SettingsDraft {
  function pool(agent: Agent) {
    const enabled = optionsFor(state, agent)
    return {
      enabled,
      limit: Math.min(enabled.length, poolFor(state, agent)?.limit ?? enabled.length),
    }
  }
  return {
    theme: prefs.theme,
    continuousSummary: !!prefs.continuousSummary,
    desktop: state.desktop ?? desktopDefaults(state.openCode?.indexHistory),
    apps: state.openWith ?? defaults,
    connected: state.codex.status === 'connected',
    codex: pool('codex'),
    opencode: state.openCode ? pool('opencode') : undefined,
  }
}
export const openCodePool = () => ({ enabled: [...openCodeModels], limit: openCodeModels.length })
export function settingsChanges(before: SettingsDraft, after: SettingsDraft): SettingsCommand[] {
  const commands: SettingsCommand[] = []
  const changed = (key: keyof SettingsDraft) =>
    JSON.stringify(before[key]) !== JSON.stringify(after[key])
  if (!before.connected && after.connected)
    commands.push({ type: 'connect', commandId: crypto.randomUUID() })
  if (!before.opencode && after.opencode)
    commands.push({ type: 'connectOpenCode', indexHistory: false, commandId: crypto.randomUUID() })
  if (changed('apps'))
    commands.push({ type: 'openWith', apps: after.apps, commandId: crypto.randomUUID() })
  if (changed('codex') || changed('opencode'))
    commands.push({
      type: 'poolSave',
      ...after.codex,
      openCode: after.opencode,
      commandId: crypto.randomUUID(),
    })
  if (changed('desktop'))
    commands.push({
      type: 'desktopSettings',
      value: { ...after.desktop, displayName: after.desktop.displayName.trim() },
      commandId: crypto.randomUUID(),
    })
  return commands
}
