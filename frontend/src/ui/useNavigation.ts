import { useRef, useState } from 'react'
import type { openWorkspace } from '../client/workspace.js'
import type { Project, Session, Snapshot, Command } from '../contracts/argus.js'
import type { Preferences } from '../contracts/local.js'

type Workspace = Awaited<ReturnType<typeof openWorkspace>>
type Draft = { text: string; model: string }
type Panel = 'settings' | 'picker' | 'inbox' | null
class Rejected extends Error {}

export function useNavigation(workspace: Workspace, state: Snapshot, online: boolean) {
  const [prefs, setPrefs] = useState(() => workspace.preferences)
  const [setup, setSetup] = useState(
    () => state.codex.status !== 'connected' && !state.projects.length,
  )
  const [panel, show] = useState<Panel>(null)
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(false)
  const [drafting, setDrafting] = useState(
    () => !prefs.lastSessionId && !state.sessions.some((s) => s.projectId === prefs.lastProjectId),
  )
  const [drafts, setDrafts] = useState<Record<string, Draft>>({})
  const [folded, fold] = useState<Set<string>>(
    () => new Set(state.projects.filter((p) => p.id !== prefs.lastProjectId).map((p) => p.id)),
  )
  const project = state.projects.find((p) => p.id === prefs.lastProjectId) ?? state.projects[0]
  const sessions = state.sessions.filter((s) => s.projectId === project?.id)
  const session = sessions.find(
    (s) => s.id === prefs.lastSessionId && s.projectId === prefs.lastProjectId,
  )
  const key = session?.id ?? project?.id ?? ''
  const { models, status } = state.codex
  const connected = status === 'connected'
  const model = session?.modelId ?? drafts[key]?.model ?? (prefs.lastModelId || models[0] || '')
  const text = drafts[key]?.text ?? ''
  const blocked = !connected
    ? '请先接入 Codex'
    : !models.length
      ? 'Codex 暂无可用模型'
      : !models.includes(model)
        ? '原模型不可用'
        : !online
          ? '等待连接恢复'
          : ''
  const disabled = busy || reload
  const canSend =
    !disabled &&
    !blocked &&
    !!text.trim() &&
    !!project &&
    (!session || (!session.turnId && session.status === 'idle'))
  const close = () => show(null)
  const pick = () => show('picker')
  const agent = () => {
    if (!disabled) {
      setError('')
      setSetup(true)
    }
  }
  function toggle(id: string) {
    fold((old) => {
      const next = new Set(old)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }
  function expand(id: string) {
    fold((old) => {
      const next = new Set(old)
      next.delete(id)
      return next
    })
  }

  async function change(work: () => Promise<void>) {
    if (lock.current || reload) return
    lock.current = true
    setBusy(true)
    setError('')
    try {
      await work()
      close()
    } catch (cause) {
      if (cause instanceof Rejected) {
        setError(cause.message)
        if (panel === 'picker') return
      } else {
        setReload(true)
        setError('未能确认本地保存结果，请重新加载工作区核对。')
      }
      close()
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  async function dispatch(input: Command) {
    const result = await workspace.port.dispatch(input)
    if (result.ok) return result.value
    if (result.error.code === 'STORAGE_UNAVAILABLE') throw new Error()
    throw new Rejected(result.error.message)
  }
  async function save(patch: Partial<Preferences>) {
    await workspace.savePreferences({ ...workspace.preferences, ...patch })
    setPrefs(workspace.preferences)
  }
  function connect(lastModelId: string) {
    void change(async () => {
      await dispatch({ type: 'connect', commandId: crypto.randomUUID() })
      if (!prefs.lastModelId || (!project && !session)) await save({ lastModelId })
      setSetup(false)
    })
  }
  function choose(p: Project, draft = false) {
    void change(async () => {
      const opened = await dispatch({
        type: 'openProject',
        path: p.path,
        commandId: crypto.randomUUID(),
      })
      if (opened.projectId !== p.id) throw new Rejected('目录已变化，请重新选择。')
      await save({
        lastProjectId: p.id,
        lastSessionId: '',
        lastModelId: drafts[p.id]?.model ?? (prefs.lastModelId || models[0] || ''),
      })
      expand(p.id)
      setDrafting(draft)
    })
  }
  function locate(s: Session) {
    void change(async () => {
      if (!state.projects.some((p) => p.id === s.projectId)) throw new Rejected('未找到所属项目。')
      await save({ lastProjectId: s.projectId, lastSessionId: s.id, lastModelId: s.modelId })
      expand(s.projectId)
      setDrafting(false)
    })
  }
  function newDraft(p = project) {
    if (!p) return pick()
    if (project?.id === p.id && drafting && !session) {
      document.querySelector('textarea')?.focus()
      return
    }
    choose(p, true)
  }
  function edit(value: string) {
    setDrafts((old) => ({ ...old, [key]: { text: value, model } }))
  }
  function select(next: string) {
    if (session) return
    void change(async () => {
      await save({ lastModelId: next })
      setDrafts((old) => ({ ...old, [key]: { text, model: next } }))
    })
  }
  function send() {
    if (!canSend || !project) return
    void change(async () => {
      let id = session?.id
      if (!id) {
        const created = await dispatch({
          type: 'createSession',
          commandId: crypto.randomUUID(),
          projectId: project.id,
          modelId: model,
        })
        if (!created.sessionId || created.projectId !== project.id) throw new Error()
        id = created.sessionId
        await save({ lastProjectId: project.id, lastSessionId: id, lastModelId: model })
        const target = id
        setDrafts((old) => ({ ...old, [key]: { text: '', model }, [target]: { text, model } }))
        setDrafting(false)
        expand(project.id)
      }
      const sessionId = id
      await dispatch({
        type: 'send',
        commandId: crypto.randomUUID(),
        sessionId,
        previousTurnId: null,
        text: text.trim(),
      })
      setDrafts((old) => {
        const next = { ...old }
        delete next[sessionId]
        return next
      })
    })
  }
  return {
    prefs,
    project,
    session,
    sessions,
    setup,
    panel,
    show,
    busy,
    disabled,
    error,
    reload,
    connected,
    blocked,
    model,
    text,
    canSend,
    folded,
    drafting,
    close,
    pick,
    agent,
    toggle,
    connect,
    choose,
    locate,
    newDraft,
    edit,
    select,
    send,
    leaveSetup: () => {
      setSetup(false)
      if (!reload) setError('')
    },
    configure: (patch: Partial<Preferences>) => void change(() => save(patch)),
  }
}
export type Navigation = ReturnType<typeof useNavigation>
