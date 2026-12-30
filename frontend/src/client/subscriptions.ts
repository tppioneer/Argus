import { useEffect, useState, useRef, useCallback } from 'react'
import { host } from './projectBots.js'
import { livePort, type Snapshot, type LiveSession } from './live.js'
export type SyncSource = {
  Token: string
  Agent: string
  Label: string
  Kind: string
  Origin?: string
  Count: number
  Selected: boolean
}
export const unassignedCodexLabel = '未关联 Codex 项目的会话'
export const unassignedCodexHint =
  '这些会话的工作目录是当前目录，但 Codex 未提供项目 ID。勾选后会同步到当前目录对应的 Argus 项目。'
export function showSourceGroups(agent: string, parts: SyncSource[]) {
  if (agent !== 'codex') return parts.length > 1
  const projects = new Set(
    parts.filter((s) => s.Kind === 'native').map((s) => s.Origin || s.Token),
  )
  return projects.size > 1
}
export type SyncProject = {
  ID: string
  Name: string
  Directory: string
  Auto: boolean
  Updated: number
  Issues: string[] | null
  Sources: SyncSource[] | null
}
export type IndexRow = {
  ID: string
  Session: string
  Agent: string
  Title: string
  Project: string
  Label: string
  Kind: string
  Updated: number
  Pinned?: boolean
  SourceArchived?: boolean
  LocalArchive?: boolean
  ListProjectID?: string
  Fresh: boolean
}
export type Preview = { Scan: string; Projects: SyncProject[] | null; Issues: string[] | null }
type State = { Past?: IndexRow[] | null; Projects: SyncProject[] | null; Rows: IndexRow[] | null }
export type Picker = {
  project?: string
  folder?: { Token: string; Directory: string }
  agents?: string[]
}
export const names: Record<string, string> = {
  codex: 'Codex',
  dsh: 'DSH',
  'opencode-acp': 'OpenCode',
  opencode: 'OpenCode',
  zcode: 'ZCode',
  agy: 'Antigravity',
}
export const ids = (rows: SyncSource[]) => [...new Set(rows.map((r) => r.Agent))]
export function relative(n: number) {
  if (!n) return '—'
  const m = Math.floor((Date.now() - n) / 60000)
  return m < 1
    ? '刚刚'
    : m < 60
      ? m + ' 分钟前'
      : m < 1440
        ? Math.floor(m / 60) + ' 小时前'
        : m < 2880
          ? '昨天'
          : new Date(n).toLocaleDateString('zh-CN')
}
export type Entry = {
  id: string
  title: string
  agent: string
  date: number
  local?: LiveSession
  meta?: IndexRow
}
export function projectEntries(project: string, all: LiveSession[], index: IndexRow[]) {
  const linked = new Map<string, IndexRow>()
  const byIndex = new Map<string, IndexRow>()
  for (const r of index) {
    if (r.Session) linked.set(r.Session, r)
    byIndex.set(r.ID, r)
  }
  const opened = new Set<string>()
  for (const s of all) {
    if (s.IndexID) opened.add(s.IndexID)
  }
  const rows: Entry[] = all
    .filter((s) => !s.Archived && (s.ListProjectID || s.ProjectID) === project)
    .map((s) => {
      const r = linked.get(s.ID) ?? (s.IndexID ? byIndex.get(s.IndexID) : undefined)
      return {
        id: s.ID,
        agent: s.Installation?.Agent || 'codex',
        title: s.Title,
        date: Math.max(s.Activity || 0, r?.Updated || 0),
        local: s,
        meta: r,
      }
    })
  for (const r of index)
    if (!r.Session && !opened.has(r.ID) && (r.ListProjectID || r.Project) === project)
      rows.push({ id: r.ID, title: r.Title, agent: r.Agent, date: r.Updated, meta: r })
  return rows.sort((a, b) => b.date - a.date || (b.local?.Seq || 0) - (a.local?.Seq || 0))
}
export function useSubscriptions(
  current: string,
  update: (value: Snapshot) => void,
  overview: (id: string) => void,
  pick: (id: string, sid?: string) => void,
  view: string,
) {
  const [state, set] = useState<State>({ Projects: [], Rows: [] })
  const [picker, edit] = useState<Picker>()
  const [message, warn] = useState('')
  const [syncing, setSyncing] = useState(false)
  const running = useRef(false)
  const focus = useRef(view)
  focus.current = view
  const read = useCallback(async () => {
    set(await host<State>('SubscriptionState'))
  }, [])
  const refresh = useCallback(
    async (project = '', manual = false) => {
      if (running.current) return
      running.current = true
      setSyncing(true)
      try {
        await host('RefreshSubscriptions', project, manual)
        await read()
        warn('')
      } catch (e) {
        if (manual || !String(e).includes('正在读取')) warn(String(e))
      } finally {
        running.current = false
        setSyncing(false)
      }
    },
    [read],
  )
  useEffect(() => {
    void read().catch((e) => warn(String(e)))
    void refresh()
  }, [refresh, read])
  useEffect(() => {
    if (!current || picker) return
    const t = setTimeout(() => void refresh(current), 600)
    const resume = () => {
      if (!document.hidden) void refresh(current)
    }
    document.addEventListener('visibilitychange', resume)
    const timer = setInterval(resume, 30000)
    return () => {
      document.removeEventListener('visibilitychange', resume)
      clearInterval(timer)
      clearTimeout(t)
    }
  }, [current, refresh, picker])
  useEffect(() => {
    if (picker) return
    const t = setInterval(() => void refresh(), 300000)
    return () => clearInterval(t)
  }, [refresh, picker])
  async function toggle(p: SyncProject) {
    try {
      await host('SetSyncPaused', p.ID, p.Auto)
      await read()
      if (!p.Auto) void refresh(p.ID)
    } catch (e) {
      warn(String(e))
    }
  }
  async function folder() {
    try {
      const c = await livePort.choose()
      if (c.Token) edit({ folder: c })
    } catch (e) {
      warn(String(e))
    }
  }
  async function complete(id: string) {
    const [next, sub] = await Promise.all([livePort.snapshot(), host<State>('SubscriptionState')])
    update(next)
    set(sub)
    edit(undefined)
    overview(id)
  }
  const [opening, loading] = useState('')
  const serial = useRef(0)
  async function open(e: Entry) {
    const meta = e.meta,
      s = e.local
    if (
      !meta ||
      (s &&
        (s.State !== 'offline' ||
          s.ExecutionID ||
          s.Queue?.length ||
          (s.Namespace && s.Installation.Agent === 'codex' && meta.Session === s.ID)))
    ) {
      if (s) pick(s.ProjectID, s.ID)
      return
    }
    const ticket = ++serial.current,
      from = focus.current
    loading(meta.ID)
    warn('')
    try {
      const id = await host<string>('OpenIndexed', meta.ID)
      const [next, sub] = await Promise.all([livePort.snapshot(), host<State>('SubscriptionState')])
      update(next)
      set(sub)
      if (serial.current === ticket && focus.current === from) pick(meta.Project, id)
    } catch (reason) {
      if (serial.current === ticket && focus.current === from) {
        if (s) pick(s.ProjectID, s.ID)
        warn((s ? '显示已保存的消息。' : '') + String(reason))
      }
    } finally {
      if (serial.current === ticket) loading('')
    }
  }
  async function organize(id: string, action: string, value: string, indexed: boolean) {
    await host(indexed ? 'OrganizeIndex' : 'OrganizeSession', id, action, value)
    if (!indexed && action === 'remove') update(await livePort.snapshot())
    await read()
  }
  async function renameBoth(
    id: string,
    indexed: boolean,
    title: string,
    token: string,
    agent: string,
  ) {
    const receipt = await host<{ Confirmed: boolean; Message: string }>(
      'RenameSession',
      id,
      indexed,
      title,
      token,
    )
    let message =
      'Argus 已保存 · ' + agent + (receipt.Confirmed ? ' 已同步。' : ' 未确认。') + receipt.Message
    try {
      await reload()
    } catch {
      message += ' 请刷新本地列表。'
    }
    warn(message)
  }
  async function reload() {
    const [next, sub] = await Promise.all([livePort.snapshot(), host<State>('SubscriptionState')])
    update(next)
    set(sub)
  }
  return {
    reload,
    organize,
    renameBoth,
    past: state.Past ?? [],
    picker,
    edit,
    folder,
    complete,
    refresh,
    toggle,
    open,
    opening,
    syncing,
    rows: state.Rows ?? [],
    configs: state.Projects ?? [],
    message,
    warn,
  }
}
export type SyncActions = ReturnType<typeof useSubscriptions>
