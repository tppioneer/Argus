import { useCallback, useEffect, useRef, useState } from 'react'

export type Features = Partial<
  Record<'ProjectRead' | 'Propose' | 'Apply' | 'Verify' | 'Permission', boolean>
> &
  Record<
    | 'Text'
    | 'Stream'
    | 'Queue'
    | 'Steer'
    | 'Interrupt'
    | 'Resume'
    | 'Pagination'
    | 'Questions'
    | 'StructuredEdit'
    | 'ReadOnly',
    boolean
  >
export type Installation = {
  Protocol?: string
  Account?: string
  DefaultModel?: string
  Models?: string[] | null
  Reply?: string
  Tools?: string
  Agent: string
  Path: string
  Source: string
  Version: string
  Transport: string
  Features: Features
  DeclaresQuestions: boolean
  Reason: string
}
export interface AgentDiscovery {
  discover(): Promise<Installation[]>
  reveal(agent: string, program: string): Promise<void>
  inspect(agent: string, program: string, force: boolean): Promise<Installation>
}
const service = 'argus.local/desktop/internal/live.Service.'
export const nativeAgents: AgentDiscovery = {
  discover: () => window.wails.Call.ByName(service + 'DiscoverAgents'),
  reveal: (id, path) => window.wails.Call.ByName(service + 'RevealAgent', id, path),
  inspect: (id, path, force) => window.wails.Call.ByName(service + 'InspectAgent', id, path, force),
}

// A session pins its original path. When the CLI is replaced on disk, only a
// future connection can adopt the new declaration. Ignore replies to stale scans.
export function useInstallation(agent: string, pinned = '', enabled = true, port = nativeAgents) {
  const [list, setList] = useState<Installation[]>([])
  const [current, setCurrent] = useState<Installation>()
  const [loading, start] = useState(enabled)
  const [error, report] = useState('')
  const generation = useRef(0)
  const selected = useRef('')
  const scan = useCallback(
    async (force = false, path = '') => {
      const ticket = ++generation.current
      start(true)
      report('')
      try {
        const candidates = (await port.discover()).filter((i) => i.Agent === agent)
        if (ticket !== generation.current) return
        setList(candidates)
        const previous = candidates.find((i) => i.Path === selected.current)
        const chosen = pinned || path || previous?.Path || candidates[0]?.Path
        if (!chosen || !candidates.some((x) => x.Path === chosen)) {
          setCurrent(undefined)
          if (pinned) report('请恢复原安装后重新检测，本地历史仍可查看。')
          else if (candidates.length) {
            selected.current = ''
            report('原安装已变化，请重新选择本机程序。')
          } else report('未发现本机程序。安装后可重新检测。')
          return
        }
        if (!pinned) selected.current = chosen
        const info = await port.inspect(agent, chosen, force)
        if (ticket === generation.current) setCurrent(info)
      } catch {
        if (ticket === generation.current) {
          setCurrent(undefined)
          report('读取本机安装信息失败，请重新检测。')
        }
      } finally {
        if (ticket === generation.current) start(false)
      }
    },
    [agent, pinned, port],
  )
  useEffect(() => {
    selected.current = ''
    setList([])
    setCurrent(undefined)
  }, [agent, pinned])
  useEffect(() => {
    if (!enabled) return
    void scan()
    const refresh = () => {
      void scan()
    }
    window.addEventListener('focus', refresh)
    return () => {
      generation.current++
      window.removeEventListener('focus', refresh)
    }
  }, [scan, enabled])
  return {
    list,
    info: current?.Agent === agent && (!pinned || current.Path === pinned) ? current : undefined,
    loading,
    error,
    scan,
  }
}
