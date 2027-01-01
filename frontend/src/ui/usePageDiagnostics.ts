import { useEffect, useLayoutEffect, useRef } from 'react'
import type { LiveSession } from '../client/live.js'

// Only answer host requests. No page timers or document scans in disabled mode.
export function usePageDiagnostics(id: string, sessions: LiveSession[], offset: number) {
  const current = useRef({ id, sessions, offset, switched: 0, history: 0, recording: false })
  useLayoutEffect(() => {
    const last = current.current
    if (last.recording) {
      if (last.id !== id) last.switched++
      else if (offset < last.offset) last.history++
    }
    last.id = id
    last.sessions = sessions
    last.offset = offset
  })
  useEffect(() => {
    let observer: PerformanceObserver | undefined
    let expiry = 0
    let tasks = 0
    let duration = 0
    function reset() {
      observer?.disconnect()
      observer = undefined
      clearTimeout(expiry)
      tasks = duration = 0
    }
    function details(root: Element | null) {
      const memory = (performance as Performance & {
        memory?: { usedJSHeapSize: number; totalJSHeapSize: number }
      }).memory
      const result = {
        Elements: root?.getElementsByTagName('*').length ?? 0,
        CodeBlocks: root?.querySelectorAll('.message-block').length ?? 0,
        Tables: root?.getElementsByTagName('table').length ?? 0,
        Images: root?.getElementsByTagName('img').length ?? 0,
        Diagrams: root?.querySelectorAll('.message-block .inline-figure').length ?? 0,
        HeapUsedBytes: memory?.usedJSHeapSize,
        HeapTotalBytes: memory?.totalJSHeapSize,
        LongTasks: observer ? tasks : undefined,
        LongTaskMS: observer ? Math.round(duration) : undefined,
      }
      tasks = duration = 0
      if (!observer && window.PerformanceObserver?.supportedEntryTypes?.includes('longtask')) {
        observer = new PerformanceObserver((list) => {
          for (const task of list.getEntries()) {
            tasks++
            duration += task.duration
          }
        })
        observer.observe({ type: 'longtask' })
      }
      clearTimeout(expiry)
      expiry = window.setTimeout(reset, 12000)
      return result
    }
    const off = window.wails?.Events?.On('argus:performance', ({ data }) => {
      const request = (Array.isArray(data) ? data[0] : data) as { serial: number; detail: boolean }
      if (!request.detail) reset()
      const state = current.current
      state.recording = !!request.serial
      if (!request.serial) {
        state.switched = state.history = 0
        return
      }
      const root = document.querySelector('.live-reader > .live-stream')
      const selected = state.sessions.find((s) => s.ID === state.id)
      const page = {
        LoadedMessages: selected?.Messages?.length ?? 0,
        MountedMessages: root?.querySelectorAll(':scope > [data-role]').length ?? 0,
        BackgroundSessions: state.sessions.filter((s) => s.ID !== state.id).length,
        CachedMessages: state.sessions.reduce((sum, s) =>
          s.ID === state.id ? sum : sum + (s.Messages?.length ?? 0), 0),
        Streaming: selected?.Messages?.at(-1)?.State === 'streaming',
        Switched: state.switched,
        HistoryLoads: state.history,
        Detail: request.detail ? details(root) : undefined,
      }
      state.switched = state.history = 0
      void window.wails.Call.ByName('argus.local/desktop/internal/performance.Service.PageSample',
        request.serial, page).catch(() => {})
    })
    return () => {
      off?.()
      reset()
    }
  }, [])
}
