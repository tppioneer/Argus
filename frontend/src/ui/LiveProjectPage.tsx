import { useState } from 'react'
import { Pin, FolderInput } from 'lucide-react'
import { ProjectTable, Status } from './Sessions.js'
import { inHistory, listProject, source } from './LiveCatalog.js'
import { AgentIcon } from './Agent.js'
import { host } from '../client/projectBots.js'
import { Dialog } from './Controls.js'
import type { LiveProject, LiveSession } from '../client/live.js'

export function LiveProjectPage({
  project,
  sessions,
  pick,
  index,
  busy,
  rename,
  positions,
  queries,
}: {
  project: LiveProject
  sessions: LiveSession[]
  pick: (pid: string, id?: string) => void
  index: boolean
  busy: boolean
  rename: () => void
  positions: Map<string, number>
  queries: Map<string, string>
}) {
  const [past, tab] = useState(false)
  const [error, report] = useState('')
  const [saving, lock] = useState(false)
  const data = sessions
    .filter((s) => listProject(s) === project.ID && !s.Archived)
    .sort((a, b) => Number(b.Pinned) - Number(a.Pinned) || b.Seq - a.Seq)
  const agents = new Map(data.map((s) => [s.Installation?.Agent || 'codex', source(s)]))
  async function update(ids: string[], action: string, done?: () => void) {
    lock(true)
    report('')
    try {
      for (const id of ids) await host('OrganizeSession', id, action, '')
      done?.()
    } catch (e) {
      report(String(e))
    } finally {
      lock(false)
    }
  }
  return (
    <>
      {error && <p role="alert">{error}</p>}
      <ProjectTable
        project={{
          id: project.ID,
          name: project.Name,
          path: project.Directory,
          icon: project.Icon || 'orbit',
          branch: project.Branch,
        }}
        disabled={busy || saving}
        offline={!project.Available}
        positions={positions}
        queries={queries}
        past={past}
        showPast={tab}
        index={index}
        rename={rename}
        newDraft={() => pick(project.ID)}
        agents={Array.from(agents, ([value, label]) => ({ value, label }))}
        move={(ids, done) => void update(ids, 'list', done)}
        preview={(id, close) => {
          const s = data.find((x) => x.ID === id)
          if (!s) return null
          return (
            <Dialog drawer title="历史会话预览" close={close} busy={saving}>
              <h3>{s.Title}</h3>
              <div className="past-meta">
                <AgentIcon id={s.Installation?.Agent || 'codex'} />
                {source(s)} <small>{s.TaskBranch || project.Branch}</small>
                <span>{s.Model}</span>
              </div>
              <div className="past-detail">
                {s.Messages?.map((m) => (
                  <div key={m.ID} className={'past-' + (m.Role === 'assistant' ? 'agent' : m.Role)}>
                    <p>{m.Text}</p>
                  </div>
                ))}
              </div>
              <button
                className="past-move"
                disabled={saving}
                onClick={() =>
                  void update([s.ID], 'list', () => {
                    close()
                    tab(false)
                  })
                }
              >
                <FolderInput size={17} />
                移入项目会话
              </button>
              <button className="primary" onClick={() => pick(s.ProjectID, s.ID)}>
                打开完整会话
              </button>
              <small className="past-tip">{error || '预览不会启动 Agent 或修改原会话。'}</small>
            </Dialog>
          )
        }}
        sessions={data.map((s) => ({
          id: s.ID,
          title: s.Title,
          history: inHistory(s),
          agentId: s.Installation?.Agent || 'codex',
          agent: source(s),
          model: s.Model,
          body: s.Messages?.map((m) => m.Text) ?? [],
          open: () => pick(s.ProjectID, s.ID),
          prefix: s.ListProjectID ? s.Directory + ' · ' : '',
          status:
            s.State === 'offline' ? (
              <span className="status">本地历史</span>
            ) : (
              <Status
                status={
                  s.Decisions?.some((d) => d.State === 'pending')
                    ? 'waiting'
                    : s.ExecutionID
                      ? 'running'
                      : s.State === 'failed'
                        ? 'failed'
                        : 'idle'
                }
              />
            ),
          actions: (
            <>
              <button
                className="pin-session"
                aria-pressed={!!s.Pinned}
                aria-label={s.Pinned ? '取消置顶' : '置顶会话'}
                disabled={saving || busy}
                onClick={() => void update([s.ID], s.Pinned ? 'unpin' : 'pin')}
              >
                <Pin size={15} />
              </button>
              {s.Imported && (
                <button
                  className="move-history"
                  disabled={saving || busy}
                  onClick={() => void update([s.ID], 'history')}
                >
                  移回历史
                </button>
              )}
            </>
          ),
        }))}
      />
    </>
  )
}
