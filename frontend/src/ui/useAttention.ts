import { useEffect, useRef } from 'react'
import type { LiveDecision, Snapshot } from '../client/live.js'

function windows(method: string, ...args: unknown[]) {
  return window.wails?.Call?.ByName(
    'argus.local/desktop/internal/attention.Service.' + method,
    ...args,
  )?.catch(() => {})
}

let locating = ''
export function confirmLocation(initial: string | undefined, selected: string | undefined) {
  if (initial && initial === locating) {
    locating = ''
    void windows('Located', selected === initial)
  }
}

type Rule = { Title: string; Directory: string; Decisions: LiveDecision[] }
export function useAttention(
  count: number,
  snapshot: Snapshot | undefined,
  rules: Rule[] | undefined,
  visit: (id: string) => void,
) {
  const seen = useRef(new Set<string>())
  const seeded = useRef({ sessions: false, rules: false })
  const target = useRef(visit)
  target.current = visit
  const active = useRef(new Set<string>())
  useEffect(() => {
    const off = window.wails?.Events?.On('argus:decision', ({ data }) => {
      const id = Array.isArray(data) ? data[0] : data
      if (typeof id !== 'string' || !active.current.has(id)) {
        void windows('Located', false)
        return
      }
      locating = id
      target.current(id)
    })
    return () => {
      off?.()
      void windows('Badge', 0)
    }
  }, [])
  useEffect(() => {
    void windows('Badge', count)
  }, [count])
  useEffect(() => {
    if (!snapshot) return
    const pending = new Set<string>()
    function accept(d: LiveDecision, project: string, title: string, seeded: boolean, bot = false) {
      if (d.State !== 'pending') return
      pending.add(d.ID)
      if (seen.current.has(d.ID)) return
      seen.current.add(d.ID)
      const kind = bot ? 'bot' : !d.Permission && d.Kind === 'question' ? 'question' : 'approval'
      const foreground = !document.hidden && document.hasFocus()
      void windows(
        'Pending',
        d.ID,
        seeded && !foreground ? project : '',
        seeded && !foreground ? title : '',
        kind,
        !seeded,
        foreground,
      )
    }
    for (const s of snapshot.Sessions) {
      if (s.Archived || !s.Decisions?.length) continue
      for (const d of s.Decisions) {
        if (d.State !== 'pending') continue
        const project = snapshot.Projects.find((p) => p.ID === s.ProjectID)?.Name || 'Argus'
        // An automatically generated title can be a verbatim user prompt.
        const source = s.Messages?.find((m) => m.Role === 'user')?.Text
        const title =
          s.SummaryOnly || source?.startsWith(s.Title) ? '会话 · ' + s.Installation.Agent : s.Title
        accept(d, project, title, seeded.current.sessions)
      }
    }
    seeded.current.sessions = true
    if (rules) {
      for (const r of rules)
        for (const d of r.Decisions) {
          const name = snapshot.Projects.find((p) => p.Directory === r.Directory)?.Name || 'Argus'
          accept(d, name, r.Title || 'Bot 会话', seeded.current.rules, true)
        }
      seeded.current.rules = true
    }
    active.current = pending
  }, [snapshot, rules])
}
