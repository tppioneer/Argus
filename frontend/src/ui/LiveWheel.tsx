import { useState } from 'react'
import { GitForm, submit, describe, type Scope } from './GitDelivery.js'
import { ArrowRightLeft, Zap, History, GitCommitHorizontal } from 'lucide-react'
import { Dialog } from './Controls.js'
import { host } from '../client/projectBots.js'
import { livePort, type LiveSession } from '../client/live.js'
import type { Installation } from '../client/capabilities.js'
import { useDirectory } from '../client/directory.js'

import { Dropdown } from './Dropdown.js'
import './actions.css'
import { HandoffTabs } from './Handoff.js'
type Preview = { Source: string; Revision: number; Target: string; Scope: string; Prompt: string }
export function LiveWheel({
  session: s,
  sessions,
  pick,
  settings,
}: {
  sessions: LiveSession[]
  session: LiveSession
  pick: (id: string) => void
  settings: () => void
}) {
  const {labels: programNames} = useDirectory()
  const [open, toggle] = useState(false),
    [dialog, show] = useState(''),
    [busy, lock] = useState(false)
  const [summary, set] = useState<Preview>(),
    [note, edit] = useState(''),
    [error, report] = useState('')
  const [targets, options] = useState<Installation[]>([])
  const [idx, choose] = useState(0)
  const target = targets[idx]
  const [existing, setExisting] = useState(false)
  const [chosen, selectSession] = useState<LiveSession>()
  const available = sessions.filter(
    (x) =>
      x.ID !== s.ID &&
      target &&
      x.Program === target.Path &&
      x.Installation?.Agent === target.Agent &&
      x.ProjectID === s.ProjectID &&
      x.Directory === s.Directory &&
      x.State === 'ready' &&
      !x.Queue?.length &&
      !x.Paused &&
      !x.TaskID &&
      !x.ExecutionID &&
      !x.Imported &&
      !x.Archived &&
      !x.Workspace &&
      !x.Isolated &&
      !x.PendingNative &&
      !x.Decisions?.some((d) => d.State === 'pending'),
  )
  const destination = existing
    ? available.find((x) => x.ID === chosen?.ID && x.Seq === chosen.Seq)
    : undefined
  async function select(items: Installation[], i: number) {
    set(undefined)
    choose(i)
    selectSession(undefined)
    report('')
    lock(true)
    try {
      const t = items[i]
      if (t) set(await host<Preview>('HandoffFor', s.ID, t.Agent, t.Path))
      else set(await host<Preview>('HandoffPreview', s.ID))
    } catch (e) {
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
    setExisting(false)
    selectSession(undefined)
    set(undefined)
    report('')
    try {
      edit('')
      options([])
      lock(true)
      const list = (await host<Installation[] | null>('HandoffTargets', s.ID)) ?? []
      options(list)
      await select(list, 0)
    } catch (e) {
      report(String(e))
      lock(false)
    }
  }
  async function confirm() {
    if (!summary || !target || busy || (existing && !destination)) return
    lock(true)
    try {
      const id = await livePort.dispatch({
        ID: crypto.randomUUID(),
        Action: destination ? 'send' : 'new',
        TargetRevision: destination?.Seq,
        ProjectID: s.ProjectID,
        Directory: s.Directory,
        Program: target.Path,
        Agent: target.Agent,
        Text: summary.Prompt + '下一步 · ' + (note.trim() || '请核对现有进度，继续分析。'),
        Session: destination?.ID || '',
        Target: '',
        Turn: '',
        Origin: s.ID,
        TransferScope: summary.Scope,
      })
      show('')
      pick(id)
    } catch (e) {
      report(String(e))
    } finally {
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
        <Dialog title="切换 Agent" close={() => show('')} busy={busy}>
          <div className="transfer-review">
            <HandoffTabs existing={existing} setExisting={setExisting} />
            {target ? (
              <Dropdown
                label="接手 Agent"
                heading="同项目可用程序"
                options={targets.map((x, i) => ({
                  value: String(i),
                  label: programNames[x.Agent] || x.Agent,
                  description: x.Path,
                }))}
                value={String(idx)}
                select={(v) => void select(targets, Number(v))}
                busy={busy}
              />
            ) : busy ? (
              <small>核对本机程序…</small>
            ) : null}
            <small>{s.Directory}</small>
            {existing && (
              <div className="handoff-rows">
                {available.length ? (
                  available.map((x) => (
                    <button
                      key={x.ID}
                      className="handoff-option"
                      aria-pressed={destination === x}
                      disabled={busy}
                      onClick={() => selectSession(x)}
                    >
                      {x.Title}
                      <small>{x.Model} · 空闲</small>
                    </button>
                  ))
                ) : (
                  <p>该项目下没有空闲且已连接的接手会话。</p>
                )}
              </div>
            )}
            <p>仅发送下方内容。未发草稿、队列和旧权限留在原会话。</p>
            {summary && <pre>{summary.Prompt}</pre>}
            <textarea
              placeholder="补充约束或下一步…"
              value={note}
              onChange={(e) => edit(e.target.value)}
            />
            {error && <p role="alert">{error}</p>}
            {!busy && !target && (
              <button
                className="guide"
                onClick={() => {
                  show('')
                  settings()
                }}
              >
                暂无可用目标 · 检查接入和默认模型
              </button>
            )}
            <div className="review-actions">
              <button onClick={() => show('')}>取消</button>
              <button
                className="primary"
                disabled={busy || !summary || !target || (existing && !destination)}
                onClick={confirm}
              >
                确认交接并发送
              </button>
            </div>
          </div>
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
