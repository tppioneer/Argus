import { useCallback, useEffect, useRef, useState } from 'react'

export type Features = Partial<
  Record<
    | 'ComposerPredictions'
    | 'ReviewInput'
    | 'CompactInput'
    | 'SkillInput'
    | 'MentionInput'
    | 'Worktree'
    | 'Effort'
    | 'NativeProjects'
    | 'ModelSwitch'
    | 'Image'
    | 'ProjectRead'
    | 'Propose'
    | 'Apply'
    | 'Verify'
    | 'SessionAccess'
    | 'Permission',
    boolean
  >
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
  MissingModel?: boolean
  SupportsVariant?: boolean
  ContextWindows?: Record<string, number>
  Reasoning?: Record<string, string[]>
  AccessModes?: string[]
  AccessIssue?: string
  SessionModels?: boolean
  SetupStage?: 'cli' | 'profile' | 'protocol' | 'session' | 'models' | 'ready'
  LoginAction?: 'unified' | 'profile'
  Protocol?: string
  Account?: string
  ModelSource?: string
  ModelIssue?: string
  NativeEffort?: string
  ModelProbe?: {
    Config: string
    List: string
    ConfigMs: number
    ListMs: number
    TotalMs: number
    Cached: boolean
  }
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
  scan(agent: string, pinned: string, force: boolean): Promise<Installation[]>
}
const service = 'argus.local/desktop/internal/live.Service.'
export const nativeAgents: AgentDiscovery = {
  discover: () => window.wails.Call.ByName(service + 'DiscoverAgents'),
  reveal: (id, path) => window.wails.Call.ByName(service + 'RevealAgent', id, path),
  scan: (id, pinned, force) => window.wails.Call.ByName(service + 'ScanAgent', id, pinned, force),
}

export function usable(i: Installation) {
  return !!i.Version && !i.Reason && i.Features.Text && i.Features.ReadOnly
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
  const autoRetry = useRef(false)
  const waitingForLogin = useRef(false)
  const scan = useCallback(
    async (force = false, background = false) => {
      const ticket = ++generation.current
      waitingForLogin.current = false
      if (!background) start(true)
      report('')
      try {
        const candidates = await port.scan(agent, pinned, force)
        if (ticket !== generation.current) return
        setList(candidates)
        // Only an explicit dropdown choice overrides automatic selection.
        // Rechecking restores source priority, including a newly saved path.
        const requested = force && !background ? '' : selected.current
        const explicit = candidates.find((i) => i.Path === requested && usable(i))
        selected.current = explicit?.Path ?? ''
        const chosen = explicit ?? candidates[0]
        waitingForLogin.current = !!chosen?.LoginAction
        setCurrent(chosen)
        if (!chosen) {
          report(
            pinned
              ? '请恢复原安装后重新检测，本地历史仍可查看。'
              : '未发现本机程序。安装后可重新检测。',
          )
        } else if (
          !explicit &&
          usable(chosen) &&
          candidates.some((i) => i.Source === '手动指定' && !usable(i))
        ) {
          report('指定的程序暂不可用，已自动选择兼容版本。原路径仍保留。')
        }
      } catch {
        if (!background && ticket === generation.current) {
          setList([])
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
    autoRetry.current = false
    selected.current = ''
    setList([])
    setCurrent(undefined)
  }, [agent, pinned])
  useEffect(() => {
    if (!enabled) return
    void scan()
    const refresh = () => {
      void scan(waitingForLogin.current)
    }
    window.addEventListener('focus', refresh)
    return () => {
      generation.current++
      window.removeEventListener('focus', refresh)
    }
  }, [scan, enabled])
  useEffect(() => {
    if (!enabled || agent !== 'codex' || !current || loading) return
    if (!current.ModelIssue) {
      autoRetry.current = false
      return
    }
    if (autoRetry.current || !usable(current)) return
    const timer = window.setTimeout(() => {
      autoRetry.current = true
      void scan(false, true)
    }, 2300)
    return () => window.clearTimeout(timer)
  }, [agent, enabled, current, loading, scan])
  return {
    list,
    info: current?.Agent === agent && (!pinned || current.Path === pinned) ? current : undefined,
    loading,
    error,
    scan,
    select(path: string) {
      const item = list.find((i) => i.Path === path)
      if (!item || pinned || loading) return
      selected.current = path
      waitingForLogin.current = !!item.LoginAction
      setCurrent(item)
      report('')
    },
  }
}
