import { readOpenTools } from '../../services/openWith'
import type { Preferences } from '../thread/store'
import { catalogById, readProfile, demoProfile, defaultRoute, extraKey } from './agentProfile'
import { guardrailsEnabled } from '../guardrails/config'

const personalKey = 'argus-v2-focus-settings'
export const managedPreview = () =>
  guardrailsEnabled || location.pathname.endsWith('/argus-guardrails.html')
export const defaults = {
  ...readOpenTools(),
  name: 'Alex Chen',
  theme: 'light' as Preferences['theme'],
  focus: true,
  startup: '继续上次的会话',
  close: '最小化到系统托盘',
  agent: 'codex',
  route: '自动轮询',
  mode: '单个 Agent',
  history: '默认折叠',
  worktree: true,
  fold: true,
  finish: false,
}
export type Values = typeof defaults
export type Apply = (change: Partial<Values>) => void

function read<T>(key: string): T | undefined {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') ?? undefined
  } catch {
    return undefined
  }
}

export function connections() {
  const profile = readProfile() ?? demoProfile()
  return profile.connected.map((id) => ({ ...catalogById[id], models: profile.prefs[id].models }))
}

export function getValues(): Values {
  const own = read<Preferences>(personalKey)
  const other = read<Partial<Values>>(extraKey)
  return {
    ...readOpenTools(other),
    startup: other?.startup ?? defaults.startup,
    close: other?.close ?? defaults.close,
    mode: other?.mode ?? defaults.mode,
    history: other?.history ?? defaults.history,
    worktree: other?.worktree ?? defaults.worktree,
    fold: other?.fold ?? defaults.fold,
    finish: other?.finish ?? defaults.finish,
    name: (typeof own?.name === 'string' && own.name.trim()) || defaults.name,
    theme: own?.theme === 'dark' || own?.theme === 'auto' ? own.theme : 'light',
    focus: own?.focus !== false,
    agent: (readProfile() ?? demoProfile()).defaultId ?? '',
    route: defaultRoute() === 'fixed' ? '使用默认模型' : '自动轮询',
  }
}
export function saveValues(values: Values, initial: Values) {
  const { name, theme, focus, agent: _agent, ...extras } = values
  const personal = { name: name.trim() || initial.name, theme, focus }
  try {
    localStorage.setItem(personalKey, JSON.stringify(personal))
    localStorage.setItem(extraKey, JSON.stringify(extras))
  } catch {
    /* Can still preview these personal preferences in memory. */
  }
  window.dispatchEvent(new CustomEvent('argus:preferences', { detail: personal }))
}
