import { ProjectAssistant, useHelperBadges } from './ProjectAssistant.js'
import { LiveDirectory } from './LiveDirectory.js'
import { archiveReason } from '../client/space.js'
import { useBoards } from './Boards.js'
import { mockBoards } from '../client/boards.js'
import { MockReview } from './MockReview.js'
import { LiveWorkspace, liveMemory } from './LiveWorkspace.js'
import { SearchAll, ProjectName, ProjectManager } from './ProjectCatalog.js'
import { currentBot } from '../client/bots.js'
import './sessions.css'
import { Space } from './Space.js'
import { Relay } from './Relay.js'
import { useLayoutEffect, useState, useRef } from 'react'
import { InboxView } from './InboxView.js'
import { Thread } from './Thread.js'
import type { ClientState } from '../client/sync.js'
import type { openWorkspace } from '../client/workspace.js'
import type { Preferences } from '../contracts/local.js'
import type { Project, Snapshot } from '../contracts/argus.js'
import { SettingsCenter } from './SettingsCenter.js'
import { Dialog, DesktopFrame, type Controls } from './Controls.js'
import { Draft, ProjectList, Welcome } from './Workspace.js'

import { Sidebar } from './Sidebar.js'
import type { SetupLog } from './SetupProgress.js'
import { Setup, LocalSetup } from './Setup.js'
import { useNavigation } from './useNavigation.js'
import { ProjectPage } from './Sessions.js'

type Props = {
  workspace: Awaited<ReturnType<typeof openWorkspace>>
  state: Snapshot
  transport: ClientState['transport']
  reconnect: () => void
  covers: (seq: number) => Promise<boolean>
  controls: Controls
  candidates: readonly Project[]
}
function useTheme(theme: Preferences['theme']) {
  useLayoutEffect(() => {
    const system = matchMedia('(prefers-color-scheme:dark)')
    const update = () => {
      document.documentElement.dataset.theme =
        theme === 'system' ? (system.matches ? 'dark' : 'light') : theme
    }
    update()
    system.addEventListener('change', update)
    return () => system.removeEventListener('change', update)
  }, [theme])
}

export function Workbench({
  workspace,
  state,
  transport,
  reconnect,
  controls,
  candidates,
  covers,
}: Props) {
  const [review, setReview] = useState<Preferences['theme']>()
  const [live, switchSource] = useState(
    () => !!controls && localStorage.getItem('argus-source') !== 'mock',
  )
  const [intro, showIntro] = useState(() => !localStorage.getItem('argus-agents'))
  const pendingSetup = useRef<SetupLog | undefined>(undefined)
  useLayoutEffect(() => {
    if (live && !intro && pendingSetup.current) {
      pendingSetup.current('workspace', 'shown')
      pendingSetup.current = undefined
    }
  }, [live, intro])
  function setLive(next: boolean) {
    localStorage.setItem('argus-source', next ? 'live' : 'mock')
    switchSource(next)
  }
  const [memory] = useState(liveMemory)
  const nav = useNavigation(workspace, state, transport === 'online', covers)
  const {
    prefs,
    project,
    session,
    setup,
    connected,
    disabled,
    configure,
    busy,
    pick,
    panel,
    close,
    agent,
    error,
    reload,
  } = nav
  const [pa, setPA] = useState(''),
    [paFrom, fromPA] = useState(''),
    [editingPA, editPA] = useState(false)
  const helperMemory = useRef(new Map<string, { text: string; top: number }>()).current
  function leaveHelper() {
    setPA('')
    fromPA('')
    editPA(false)
  }
  const badges = useHelperBadges(true)
  const paProject = state.projects.find((p) => p.id === pa && badges[pa])
  const latest = useRef(state)
  latest.current = state
  const [port] = useState(() => mockBoards(() => latest.current))
  const wb = useBoards({
    port,
    disabled: nav.disabled,
    enter: () => {
      leaveHelper()
      nav.close()
      nav.openBot(false)
    },
    prepareArchive: async (c, board) => {
      const target = state.sessions.find((s) => s.id === c.Session)
      if (!target) throw Error('会话不可用')
      return {
        block: target.history ? '请先移入项目' : archiveReason(target) || undefined,
        scope: '将在模拟工作区归档',
        apply: async () => {
          await nav.archiveBoardCard(target.projectId, target.id)
          await port.save({ ...board, Members: board.Members.filter((k) => k !== c.Key) })
        },
      }
    },
    visit: async (c) => {
      const target = state.sessions.find((s) => s.id === c.Session)
      if (!target) throw Error('会话不可用')
      return () => nav.locate(target)
    },
  })
  function openHelper(id: string) {
    wb.leave()
    nav.close()
    nav.openBot(false)
    setPA(id)
    fromPA('')
  }
  const railNav = {
    ...nav,
    choose: (p: Project, draft?: boolean) => {
      leaveHelper()
      wb.leave()
      nav.choose(p, draft)
    },
    locate: (s: Snapshot['sessions'][number]) => {
      leaveHelper()
      wb.leaveForThread()
      nav.locate(s)
    },
    newDraft: (p?: Project) => {
      leaveHelper()
      wb.leaveForThread()
      nav.newDraft(p)
    },
    openBot: (on: React.SetStateAction<boolean>) => {
      leaveHelper()
      wb.leave()
      nav.openBot(on)
    },
    show: (p: Parameters<typeof nav.show>[0]) => {
      if (p === 'projects' || p === 'picker') wb.leave()
      nav.show(p)
    },
  }
  const [positions] = useState(() => new Map<string, number>())
  const [queries] = useState(() => new Map<string, string>())
  const [preview, setPreview] = useState<Preferences['theme']>()
  const settings = panel === 'settings' || panel === 'profile'
  useTheme(review ?? (settings ? (preview ?? prefs.theme) : prefs.theme))
  useLayoutEffect(() => {
    if (!settings) setPreview(undefined)
  }, [settings])
  const inbox = panel === 'inbox'
  const focus = useRef<HTMLElement | null>(null)
  useLayoutEffect(() => {
    if (!inbox) return
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        nav.close()
      }
    }
    window.addEventListener('keydown', escape)
    return () => {
      window.removeEventListener('keydown', escape)
      const el = focus.current
      requestAnimationFrame(() => {
        if (el?.isConnected) el.focus({ preventScroll: true })
      })
    }
  }, [inbox, nav.show])
  const offline = transport === 'offline'
  const missing = prefs.lastSessionId && !session
  const page = !project
    ? '打开项目'
    : (session?.title ??
      (nav.drafting ? '新建会话' : nav.historyProject === project.id ? '历史会话' : '项目会话'))
  const action = nav.unverified
  const source =
    action && 'sessionId' in action
      ? state.sessions.find((s) => s.id === action.sessionId)
      : undefined
  const owner = source && state.projects.find((p) => p.id === source.projectId)
  const operation =
    action?.type === 'revisePlan'
      ? '调整方案'
      : action?.type === 'decideProposal'
        ? '方案审批'
        : action?.type === 'decideCommand'
          ? '命令许可'
          : action?.type === 'answer'
            ? '问题答复'
            : '会话操作'
  const notice = (error || offline || missing) && (
    <div className="notice" role="alert">
      <span>
        {source && owner && (
          <strong>
            {owner.name} · {source.title} · {operation}　
          </strong>
        )}
        {offline
          ? nav.unverified
            ? '连接中断，操作结果待核实。重连不会重发决定。'
            : '工作区连接中断，当前显示上次的记录。'
          : error || '会话已不可用。'}
      </span>
      {reload ? (
        <button onClick={() => location.reload()}>重新加载</button>
      ) : offline ? (
        <button disabled={busy} onClick={reconnect}>
          重新连接
        </button>
      ) : nav.unverified ? (
        <button disabled={busy || !nav.online} onClick={nav.inspect}>
          核对结果
        </button>
      ) : missing ? (
        <button onClick={overview}>返回列表</button>
      ) : null}
    </div>
  )
  function overview() {
    if (project) nav.choose(project)
  }
  if (live && controls)
    return (
      <LiveDirectory>
        {intro ? (
          <DesktopFrame
            controls={controls}
            setup
            busy={false}
            page="接入本机 Agent"
            live
            minimize={false}
            collapsed={false}
            reminder={false}
            setReminder={() => {}}
            toggle={() => {}}
            pick={() => {}}
            overview={() => {}}
            switchMode={() => setLive(false)}
          >
            <LocalSetup
              finish={(ids, project, trace) => {
                pendingSetup.current = trace
                if (project) {
                  memory.project = project
                  memory.catalog = true
                }
                localStorage.setItem('argus-agents', JSON.stringify(ids))
                showIntro(false)
              }}
            />
          </DesktopFrame>
        ) : (
          <LiveWorkspace
            controls={controls}
            memory={memory}
            theme={prefs.theme}
            setTheme={(theme) => configure({ theme })}
            leave={() => setLive(false)}
          />
        )}
      </LiveDirectory>
    )
  return (
    <>
      <DesktopFrame
        obscured={!!review}
        rehearsal={() => setReview(prefs.theme)}
        assistantBack={paProject ? leaveHelper : undefined}
        boardPage={inbox || panel === 'space' ? undefined : wb.page}
        switchMode={() => setLive(true)}
        minimize={!!state.desktop?.minimize}
        reminder={prefs.continuousSummary}
        setReminder={(continuousSummary) => configure({ continuousSummary })}
        controls={controls}
        page={
          panel === 'space'
            ? '回收空间'
            : inbox
              ? '待处理'
              : nav.bot
                ? '我的 Bot · ' + currentBot(state).name
                : paProject
                  ? '项目助手'
                  : page
        }
        project={inbox || nav.bot ? undefined : (paProject?.name ?? project?.name)}
        search={() => nav.show('search')}
        collapsed={prefs.sidebarCollapsed}
        busy={busy}
        toggle={() => configure({ sidebarCollapsed: !prefs.sidebarCollapsed })}
        pick={pick}
        overview={overview}
        setup={setup}
      >
        {setup ? (
          <Setup codex={state.codex} nav={nav} refresh={reconnect} offline={offline} />
        ) : (
          <div className="body">
            <Sidebar
              rail={{ badges, active: pa, open: openHelper }}
              boardRail={wb.rail}
              boardActive={!!wb.page || !!paProject}
              nav={railNav}
              state={state}
            />
            {wb.modal}
            {wb.page && !inbox && panel !== 'space' ? (
              wb.body
            ) : paProject && !inbox && panel !== 'space' ? (
              <ProjectAssistant
                key={pa}
                id={pa}
                name={paProject.name}
                mock={state.sessions}
                simulate={async (target) => {
                  const reply = await workspace.port.dispatch({
                    type: 'send',
                    commandId: crypto.randomUUID(),
                    sessionId: target.id,
                    previousTurnId: target.turnId,
                    text: '项目助手 · 经你确认，补充原任务验证。',
                  })
                  if (!reply.ok || !(await covers(reply.value.seq)))
                    throw Error('请前往原会话核对进度')
                }}
                memory={helperMemory}
                settings={() => editPA(true)}
                back={leaveHelper}
                visit={(sid) => {
                  const t = state.sessions.find((s) => s.id === sid)
                  if (t) {
                    railNav.locate(t)
                    fromPA(pa)
                  }
                }}
              />
            ) : (
              <main>
                <div
                  className="work-content"
                  inert={inbox}
                  onFocus={(e) => {
                    if (!e.currentTarget.contains(e.target)) return
                    // Tabbing through the model picker on the way to the inbox
                    // should preserve the draft and its selection as the return target.
                    const draft = focus.current
                    if (
                      draft instanceof HTMLTextAreaElement &&
                      e.target.closest('.model-control') &&
                      e.target.closest('.composer')?.contains(draft)
                    )
                      return
                    focus.current = e.target
                  }}
                >
                  {!inbox && notice}
                  {nav.bot ? (
                    <Relay key={currentBot(state).id} nav={nav} />
                  ) : !project ? (
                    <Welcome connected={connected} pick={pick} agent={agent} />
                  ) : session?.turnId || session?.assignment ? (
                    <Thread
                      back={
                        paFrom && badges[paFrom] ? (
                          <button className="pa-link" onClick={() => openHelper(paFrom)}>
                            ← 返回项目助手
                          </button>
                        ) : (
                          wb.back
                        )
                      }
                      key={session.id}
                      session={session}
                      project={session.workspace ?? project}
                      positions={positions}
                      nav={nav}
                    />
                  ) : session || nav.drafting ? (
                    <Draft state={state} project={project} nav={nav} />
                  ) : (
                    <ProjectPage
                      key={project.id}
                      project={project}
                      nav={nav}
                      positions={positions}
                      queries={queries}
                      offline={offline}
                    />
                  )}
                </div>
                {inbox && <InboxView nav={nav} state={state} notice={notice} />}
              </main>
            )}
            {panel === 'space' && <Space nav={nav} />}
          </div>
        )}

        {panel === 'projects' && <ProjectManager nav={nav} />}
        {editingPA && paProject && (
          <ProjectName nav={nav} project={paProject} back={() => editPA(false)} />
        )}
        {panel === 'search' && <SearchAll nav={railNav} />}
        {(panel === 'projectName' || panel === 'rename') && (
          <ProjectName nav={nav} project={panel === 'rename' ? project : undefined} />
        )}
        {settings && <SettingsCenter nav={nav} preview={setPreview} />}
        {panel === 'picker' && (
          <Dialog title="打开项目" close={close} busy={busy}>
            {error && <p role="alert">{error}</p>}
            <ProjectList
              candidates={[
                ...candidates.map((p) => state.projects.find((s) => s.id === p.id) ?? p),
                ...state.projects.filter((s) => !candidates.some((p) => p.id === s.id)),
              ]}
              choose={nav.choose}
              active={project?.id}
              busy={disabled || transport !== 'online'}
            />
            <button className="new-project" onClick={() => nav.show('projectName')}>
              新建模拟项目
            </button>
          </Dialog>
        )}
      </DesktopFrame>
      {review && (
        <MockReview
          theme={review}
          setTheme={setReview}
          controls={controls}
          exit={() => setReview(undefined)}
        />
      )}
    </>
  )
}
