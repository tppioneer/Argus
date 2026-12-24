import { useEffect, useLayoutEffect, useState } from 'react'
import type { LiveSession } from '../client/live.js'

// Keep read cursors in the workspace, including while the rail is collapsed.
// Restoring the initial snapshot or importing history is not a new reply.
export function useUnreadReplies(sessions: LiveSession[] | undefined, displayed: string) {
  const [visible, setVisible] = useState(!document.hidden)
  const [read, setRead] = useState<Map<string, string>>()
  useEffect(() => {
    const changed = () => setVisible(!document.hidden)
    document.addEventListener('visibilitychange', changed)
    return () => document.removeEventListener('visibilitychange', changed)
  }, [])
  const current = visible ? displayed : ''
  useLayoutEffect(() => {
    if (!sessions) return
    if (!read) {
      setRead(new Map(sessions.map((s) => [s.ID, s.LatestReply || ''])))
      return
    }
    if (!current) return
    const reply = sessions.find((s) => s.ID === current)?.LatestReply
    if (reply && read.get(current) !== reply) setRead(new Map(read).set(current, reply))
  }, [sessions, read, current])
  return new Set(
    (sessions || [])
      .filter((s) => read && s.ID !== current && s.LatestReply && s.LatestReply !== read.get(s.ID))
      .map((s) => s.ID),
  )
}
