import { useState } from 'react'
import { GitForm, submit, describe, type Scope } from './GitDelivery.js'
import {
  ArrowRightLeft,
  Zap,
  History,
  GitCommitHorizontal,
  ListChecks,
  Target,
  MessagesSquare,
  FileDiff,
  SquarePen,
  ShieldCheck,
} from 'lucide-react'
import { Dialog } from './Controls.js'
import { host } from '../client/projectBots.js'
import { livePort, type LiveSession } from '../client/live.js'
import type { Installation } from '../client/capabilities.js'
import { useDirectory } from '../client/directory.js'

import { Dropdown } from './Dropdown.js'
import './actions.css'
import { HandoffRoute, Moving } from './Handoff.js'
import { AgentIcon } from './Agent.js'

type Preview = {
  Source: string
  Revision: number
  Target: string
  Scope: string
  Prompt: string
  Intro: string
  Review: string
  Goal: string
  Progress: string
  Requirements: string
  Recent: string
  Attachments: number
  Clipped: boolean
}
export function LiveWheel({
  session: s,
  projectName,
  pick,
  settings,
}: {
  projectName?: string
  session: LiveSession
  pick: (id: string) => void
  settings: () => void
}) {
  const { labels: programNames } = useDirectory()
  const [open, toggle] = useState(false),
    [dialog, show] = useState(''),
    [busy, lock] = useState(false)
  const [summary, set] = useState<Preview>(),
    [note, edit] = useState(''),
    [error, report] = useState('')
  const [targets, options] = useState<Installation[]>([])
  const [idx, choose] = useState(0)
  const target = targets[idx]
  const [body, setBody] = useState('')
  const [editing, setEditing] = useState(false)
  const [review, setReview] = useState(false)
  const [sending, setSending] = useState(false)
  const [request, setRequest] = useState(() => crypto.randomUUID())
  const changed = summary && summary.Revision !== s.Seq
  const edited = summary && body !== summary.Prompt.slice(summary.Intro.length + 1).trim()
  async function select(items: Installation[], i: number, reset = false) {
    choose(i)
    report('')
    lock(true)
    try {
      const t = items[i]
      const result = t
        ? await host<Preview>('HandoffFor', s.ID, t.Agent, t.Path)
        : await host<Preview>('HandoffPreview', s.ID)
      if (reset || !summary || summary.Revision !== result.Revision) {
        setBody(result.Prompt.slice(result.Intro.length + 1).trim())
        setEditing(false)
      }
      set(result)
      setRequest(crypto.randomUUID())
    } catch (e) {
      set(undefined)
      report(String(e))
    } finally {
      lock(false)
    }
  }
  const [row, load] = useState<Scope>()
  const plan = s.SubmitPlan
  const shortcut = !s.TaskID && !s.Imported && !s.Archived
  async function submitChanges(force = false) {
    if (busy) return
    toggle(false)
    lock(true)
    report('')
    try {
      const info = await host<Scope>('GitPreview', s.ID)
      load(info)
      if (!force && info.Saved && !info.Reason && info.Owned && info.Origin) {
        await submit(info, info.Saved)
        show('')
      } else show('git')
    } catch (e) {
      report(String(e))
      show('failed')
    } finally {
      lock(false)
    }
  }
  async function transfer() {
    toggle(false)
    show('transfer')
    setReview(false)
    set(undefined)
    report('')
    try {
      edit('')
      options([])
      lock(true)
      const list = (await host<Installation[] | null>('HandoffTargets', s.ID)) ?? []
      options(list)
      await select(list, 0, true)
    } catch (e) {
      report(String(e))
      lock(false)
    }
  }
  async function confirm() {
    if (!summary || !target || busy || changed || !body.trim()) return
    setSending(true)
    lock(true)
    try {
      report('')
      const text = [
        summary.Intro,
        body.trim(),
        note.trim() ? '下一步 · ' + note.trim() : '',
        review ? summary.Review : '',
      ]
        .filter(Boolean)
        .join('\n')
      const scope = await host<string>(
        'ReviewHandoff',
        s.ID,
        target.Agent,
        target.Path,
        summary.Scope,
        text,
      )
      const id = await livePort.dispatch({
        ID: request,
        Action: 'new',
        ProjectID: s.ProjectID,
        Directory: s.Directory,
        Program: target.Path,
        Agent: target.Agent,
        Text: text,
        Session: '',
        Target: '',
        Turn: '',
        Origin: s.ID,
        TransferScope: scope,
      })
      show('')
      pick(id)
    } catch (e) {
      report(String(e))
    } finally {
      setSending(false)
      lock(false)
    }
  }
  return (
    <>
      <div
        className={'quick-wheel ' + (open ? 'expanded' : '')}
        onMouseEnter={() => toggle(true)}
        onMouseLeave={() => toggle(false)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') toggle(false)
        }}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) toggle(false)
        }}
      >
        <button
          className="wheel-hub"
          aria-label="会话操作"
          aria-expanded={open}
          title="Ctrl + 鼠标左键重新配置提交"
          onClick={(e) => (e.ctrlKey && shortcut ? submitChanges(true) : toggle(true))}
        >
          <Zap size={17} />
        </button>
        {open && (
          <div className="wheel-disc">
            <button disabled={!!s.ExecutionID} onClick={transfer}>
              <ArrowRightLeft size={16} />
              切换 Agent
            </button>
            {shortcut ? (
              <button
                disabled={busy || !!s.ExecutionID}
                title={(plan ? describe(plan) : '提交代码') + ' · Ctrl + 鼠标左键重新配置'}
                onClick={(e) => submitChanges(e.ctrlKey)}
              >
                <GitCommitHorizontal size={16} />
                {plan ? (plan.Method === 'mr' ? '提交并创建 MR' : '提交并推送') : '提交代码'}
              </button>
            ) : (
              <button
                onClick={() => {
                  toggle(false)
                  show('context')
                }}
              >
                <History size={16} />
                任务上下文
              </button>
            )}
          </div>
        )}
        {open && shortcut && !s.LimitReason && (
          <div className="submit-tip">
            <strong>{plan ? describe(plan) : '提交代码'}</strong>
            <span>Ctrl + 鼠标左键重新配置</span>
          </div>
        )}
        {open && s.LimitReason && (
          <div className="submit-tip">{s.LimitReason} · 选择其他可用 Agent</div>
        )}
      </div>
      {s.Origin && (
        <button className="guide origin-action" onClick={() => show('context')}>
          交接记录
        </button>
      )}
      {dialog === 'git' && row && <GitForm row={row} close={() => show('')} />}
      {dialog === 'failed' && (
        <Dialog title="提交未执行" close={() => show('')}>
          <p>{error}</p>
        </Dialog>
      )}
      {dialog === 'transfer' && (
        <Dialog title="移交 Agent" close={() => show('')} busy={busy}>
          <div className="handoff-body transfer-review">
            <HandoffRoute
              from={s.Installation.Agent}
              label={programNames[s.Installation.Agent] || s.Installation.Agent}
              project={projectName || s.Directory}
              title={s.Title}
              path={s.Directory}
            >
              {target ? (
                <Dropdown
                  label="接手 Agent"
                  heading="接手 Agent"
                  busy={busy}
                  value={String(idx)}
                  options={targets.map((x, i) => ({
                    value: String(i),
                    label: programNames[x.Agent] || x.Agent,
                    icon: <AgentIcon id={x.Agent} />,
                    description: x.Path,
                  }))}
                  select={(v) => void select(targets, Number(v))}
                />
              ) : (
                <small>{busy ? '正在检查接入…' : '无可用 Agent'}</small>
              )}
            </HandoffRoute>
            {s.Workspace && (
              <p className="handoff-warning">
                原工作树保留在原会话。接手会话使用项目目录 {s.Directory}。
              </p>
            )}
            {busy && !sending ? (
              <Moving text="正在读取对话和变更记录" />
            ) : (
              summary && (
                <>
                  <div className="handoff-label">
                    <strong>移交内容</strong>
                    <button disabled={busy} onClick={() => setEditing(!editing)}>
                      <SquarePen size={14} />
                      {editing ? '完成编辑' : '查看并编辑正文'}
                    </button>
                  </div>
                  <small>{summary.Intro}</small>
                  {editing ? (
                    <textarea
                      className="handoff-editor"
                      aria-label="移交正文"
                      value={body}
                      disabled={busy}
                      maxLength={42000}
                      onChange={(e) => setBody(e.target.value)}
                    />
                  ) : edited ? (
                    <pre>{body}</pre>
                  ) : (
                    <div className="handoff-sections">
                      {(
                        [
                          [Target, '任务目标', summary.Goal],
                          [ListChecks, '要求与决定', summary.Requirements],
                          [FileDiff, '进度与变更', summary.Progress],
                          [MessagesSquare, '最近对话', summary.Recent],
                        ] as const
                      ).map(
                        ([Icon, title, text]) =>
                          text && (
                            <div key={title}>
                              <Icon size={16} />
                              <b>{title}</b>
                              <pre>{text}</pre>
                            </div>
                          ),
                      )}
                    </div>
                  )}
                  {(summary.Clipped || summary.Attachments > 0) && (
                    <p className="handoff-warning">
                      {summary.Clipped ? '长对话已节选，请核对关键要求。' : ''}
                      {summary.Attachments > 0
                        ? '未附带原会话的 ' + summary.Attachments + ' 个附件。'
                        : ''}
                    </p>
                  )}
                  <label className="handoff-check">
                    <input
                      type="checkbox"
                      checked={review}
                      disabled={busy}
                      onChange={(e) => setReview(e.target.checked)}
                    />
                    由接手 Agent 先整理摘要，等我确认后再继续
                  </label>
                  {review && <small>{summary.Review} 此操作会使用接手模型的额度。</small>}
                </>
              )
            )}
            <label>
              下一步 <small>（选填）</small>
              <textarea
                aria-label="交接备注"
                value={note}
                maxLength={6000}
                disabled={sending}
                onChange={(e) => edit(e.target.value)}
                placeholder="补充希望接手 Agent 优先处理的事项…"
              />
            </label>
            <div className="handoff-privacy">
              <ShieldCheck size={15} />
              保留原会话。未发草稿、排队消息和原有授权不移交。
            </div>
            {error && (
              <p role="alert">
                {error}{' '}
                <button
                  className="guide"
                  disabled={busy}
                  onClick={() => void (targets.length ? select(targets, idx) : transfer())}
                >
                  重新核对
                </button>
              </p>
            )}
            {changed && !busy && (
              <button className="guide" onClick={() => void select(targets, idx, true)}>
                来源已更新，重新载入并核对正文
              </button>
            )}
            {!busy && !target && (
              <button
                className="guide"
                onClick={() => {
                  show('')
                  settings()
                }}
              >
                检查接入和默认模型
              </button>
            )}
          </div>
          <footer>
            <button disabled={busy} onClick={() => show('')}>
              取消
            </button>
            <button
              className="primary"
              disabled={busy || !summary || !target || changed || !body.trim()}
              onClick={confirm}
            >
              {sending ? (
                <Moving text="正在新建会话并发送" />
              ) : review ? (
                '新建会话并整理摘要'
              ) : (
                '新建会话并发送'
              )}
            </button>
          </footer>
        </Dialog>
      )}
      {dialog === 'context' && (
        <Dialog title="任务上下文" close={() => show('')}>
          <div className="transfer-review">
            <b>{s.Title}</b>
            <small>{s.Workspace || s.Directory}</small>
            {s.Origin ? (
              <button className="guide" onClick={() => pick(s.Origin)}>
                回到原会话
              </button>
            ) : (
              <p>当前为原始会话</p>
            )}
            {s.Snapshots?.map((x) => (
              <details key={x.CommandID}>
                <summary>
                  {x.Path} · 交接时 v{x.Version} · 只读
                </summary>
                <pre>{x.Before}</pre>
                <pre>{x.After}</pre>
              </details>
            ))}
          </div>
        </Dialog>
      )}
    </>
  )
}
