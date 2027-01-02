import { useState, useEffect } from 'react'
import {
  Activity,
  ArrowRightLeft,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  FileText,
  ShieldCheck,
  X,
} from 'lucide-react'
import type { Batch, BotTask } from '../client/projectBots.js'
import { agentNames } from '../client/extensions.js'
import { AgentIcon } from './Agent.js'
import { Dialog } from './Controls.js'
import { Dropdown } from './Dropdown.js'
import { useBotPort } from './BotPort.js'
import { useChoices } from './BotModels.js'
import { useDirectory } from '../client/directory.js'

const title = (id: string) => agentNames[id] || id
type Preview = { Directory: string; Content: string; Key: string }
export function TaskDetail({
  batch,
  task: t,
  root,
  channels,
  change,
}: {
  batch: Batch
  task: BotTask
  root: string
  channels: string[]
  change: (id: string) => void
}) {
  const host = useBotPort(),
    { supports } = useDirectory()
  const list = batch.Tasks || [],
    i = list.indexOf(t)
  const agents = [...new Set(channels)].filter(
    (id) =>
      id !== t.Agent &&
      (t.Mode === 'read' || supports(id, 'changes') || supports(id, 'contractChanges')),
  )
  const [edit, setEdit] = useState(false),
    [agent, choose] = useState(agents[0] || ''),
    [model, pin] = useState(''),
    [note, type] = useState('')
  const models = useChoices(edit ? agent : '', '')
  const [busy, lock] = useState(false),
    [error, report] = useState(''),
    [view, preview] = useState<Preview>()
  const h = t.Handoff,
    review = h?.Stage === 'review',
    pending = h?.Stage === 'stopping'
  const req = { BatchID: batch.ID, TaskID: t.ID, Attempt: t.Attempt, ID: h?.ID }
  const mode = t.MaterialOnly
    ? '仅材料分析'
    : t.Mode === 'read'
      ? '只读分析'
      : { verify: '本地修复与验证', commit: '修复并提交', push: '修复并推送', mr: '提交 MR' }[
          t.Mode
        ] || t.Mode
  const state = review
    ? '待确认移交'
    : pending
      ? '暂停中'
      : t.QueuePosition || t.State === 'ready'
        ? '排队中'
        : t.State === 'running'
          ? '执行中'
          : t.Ticket?.State === 'completed'
            ? '已完成'
            : t.Stage || t.Ticket?.Waiting || '查看记录'
  const ticket = batch.Sources[(t.Sources[0] || 1) - 1]?.match(/\d{5,}/)?.[0]
  const close = () => change('')
  useEffect(() => {
    let live = true
    if (review)
      host<Preview>('PreviewTaskTransfer', req)
        .then((v) => {
          if (live) preview(v)
        })
        .catch((e) => {
          if (live) report(String(e))
        })
    return () => {
      live = false
    }
  }, [review, h?.ID, host])
  async function submit(restore = false) {
    lock(true)
    report('')
    try {
      if (review && view) {
        await host('DecideTaskTransfer', { ...req, Key: view.Key, Restore: restore })
        close()
      } else if (edit) {
        await host('PrepareTaskTransfer', { ...req, Agent: agent, Model: model, Note: note })
        setEdit(false)
      }
    } catch (e) {
      report(String(e))
    } finally {
      lock(false)
    }
  }
  const actual = (
    <>
      <AgentIcon id={t.Agent} /> {title(t.Agent)}　{t.Context?.Model || t.Routing?.Fixed || ''}
    </>
  )
  const heading = (
    <div className="exec-line">
      <div>
        <strong>{t.Title}</strong>
        <small>
          {ticket && 'DTS ' + ticket + '　'}
          {actual}
        </small>
      </div>
      <em>{state}</em>
    </div>
  )
  const alert = error && <p role="alert">{error}</p>
  if (review && view && h) {
    const hasTitle = view.Content.startsWith(t.Title + '\n')
    const content = hasTitle ? view.Content.slice(t.Title.length + 1) : view.Content
    return (
      <Dialog title="确认移交" busy={busy} close={close}>
        <div className="exec-form exec-modal exec-confirm">
          <div className="exec-safe" role="status">
            <CircleCheck size={16} aria-hidden />
            <span>
              原执行者已停止，{t.Workspace ? '工作树已保留' : '原会话已保留'}。尚未向 {title(h.Agent)} 发送。
            </span>
          </div>
          <dl className="exec-fields">
            <dt>原执行者</dt>
            <dd>
              <AgentIcon id={t.Agent} />
              <span>{title(t.Agent)}</span>
              <span>{t.Context?.Model || t.Routing?.Fixed || h.OldModel || '沿用 Agent 设置'}</span>
            </dd>
            <dt>接手方</dt>
            <dd>
              <AgentIcon id={h.Agent} />
              <span>{title(h.Agent)}</span>
              <span>{h.Model || '沿用 Agent 设置'}</span>
            </dd>
            <dt>{t.Workspace ? '保留工作树' : t.MaterialOnly ? '可用材料' : '工作目录'}</dt>
            <dd>
              {view.Directory}
              {t.Workspace && t.Branch && '　/　' + t.Branch}
            </dd>
            <dt>本次授权</dt>
            <dd>
              仅本任务 · {mode}
              {batch.Target && ' · ' + batch.Target}
            </dd>
          </dl>
          <section>
            <div className="exec-heading">
              <FileText size={17} aria-hidden />
              <b>即将发送的交接内容</b>
              {ticket && <small>DTS {ticket}</small>}
            </div>
            <div className="exec-preview" tabIndex={0} aria-label="交接内容" role="region">
              {hasTitle && <strong>{t.Title}</strong>}
              <div>{content}</div>
              {t.Mode === 'read' && (
                <small>只做分析，结果回传原任务。禁止修改文件、提交代码和创建 MR。</small>
              )}
            </div>
          </section>
          <small>原会话的完整消息、草稿、凭据和已有授权不会转交。</small>
          {alert}
        </div>
        <div className="exec-actions">
          <button disabled={busy} onClick={() => submit(true)}>
            恢复原执行者
          </button>
          <button className="primary" disabled={busy} onClick={() => submit()}>
            确认移交并继续
          </button>
        </div>
      </Dialog>
    )
  }
  if (edit && t.State === 'running' && !pending)
    return (
      <Dialog title="移交子任务" close={() => setEdit(false)} busy={busy}>
        <div className="exec-form">
          {heading}
          <div className="bot-pair">
            <div>
              接手 Agent
              <Dropdown
                heading="本次任务"
                label="接手 Agent"
                busy={busy}
                options={agents.map((value) => ({ value, label: title(value) }))}
                prefix={<AgentIcon id={agent} />}
                value={agent}
                select={(v) => {
                  choose(v)
                  pin('')
                }}
              />
            </div>
            <div>
              接手模型
              <Dropdown
                heading="本次任务"
                label="接手模型"
                busy={busy || !models}
                options={[
                  { value: '', label: '沿用 Agent 设置' },
                  ...(models || []).map((value) => ({ value, label: value })),
                ]}
                value={model}
                select={pin}
              />
            </div>
          </div>
          <label>
            给接手方的补充说明　<small>可选</small>
            <textarea
              aria-label="补充说明"
              placeholder="例如，重点核对最后一页的数据。"
              value={note}
              maxLength={1000}
              onChange={(e) => type(e.target.value)}
            />
          </label>
          <p>
            将先暂停这项任务，等待原执行者停止并保存进度。核对后才会向 {title(agent)}{' '}
            发送内容。其他任务继续执行。
          </p>
          {alert}
        </div>
        <div className="review-actions">
          <button disabled={busy} onClick={() => setEdit(false)}>
            取消
          </button>
          <button disabled={busy || !agent || !models} className="primary" onClick={() => submit()}>
            暂停并查看交接内容
          </button>
        </div>
      </Dialog>
    )
  return (
    <Dialog drawer custom title="子任务详情" close={close} busy={busy}>
      <header className="exec-title">
        <h2>子任务详情</h2>
        <button aria-label="上一项" disabled={!i} onClick={() => change(list[i - 1]!.ID)}>
          <ChevronLeft size={16} />
        </button>
        <button
          aria-label="下一项"
          disabled={i + 1 >= list.length}
          onClick={() => change(list[i + 1]!.ID)}
        >
          <ChevronRight size={16} />
        </button>
        <button aria-label="关闭" onClick={close}>
          <X size={16} />
        </button>
      </header>
      <div className="exec-form">
        {heading}
        <dl className="exec-fields">
          <dt>执行者</dt>
          <dd>{actual}</dd>
          <dt>{t.Workspace ? '工作树' : '范围'}</dt>
          <dd>
            {t.MaterialOnly ? '仅任务材料' : t.Workspace ? t.Branch + ' · ' + t.Workspace : root}
          </dd>
          <dt>本次权限</dt>
          <dd>{mode}</dd>
        </dl>
        <div className="exec-heading">
          <Activity size={16} />
          执行记录
        </div>
        {h && (
          <div className="exec-event">
            {title(h.From)} {h.OldModel}　
            {{
              queued: '等待接手',
              restoring: '等待恢复',
              restored: '已恢复',
              transferred: '已移交至 ' + title(h.Agent),
              stopping: '等待停止回执',
              review: '已停止',
              notStopped: '未移交',
            }[h.Stage] || ''}
            <small>{h.Record}</small>
          </div>
        )}
        <div className="exec-event">
          {state}　{t.Summary || t.Checks[0]}
          <small>{t.Context?.Model}</small>
        </div>
        {t.Previous?.length ? (
          <details>
            <summary>此前尝试 · {t.Previous.length}</summary>
            {t.Previous.map((s, j) => (
              <p key={s + j}>
                {s} · {t.Results?.[j]}
              </p>
            ))}
          </details>
        ) : null}
        <p>
          <ShieldCheck size={15} />
          　移交只影响这项任务。主控、其他子任务和默认模型保持不变。
        </p>
        {alert}
      </div>
      <div className="review-actions">
        <button onClick={close}>返回对话</button>
        {t.State === 'running' &&
          batch.State === 'running' &&
          !pending &&
          !t.Readback &&
          !t.Continuation &&
          t.CanTransfer !== false &&
          t.Attempt &&
          batch.Contract === 1 &&
          agents.length > 0 && (
            <button className="primary" onClick={() => setEdit(true)}>
              <ArrowRightLeft size={15} /> 移交子任务
            </button>
          )}
      </div>
    </Dialog>
  )
}
