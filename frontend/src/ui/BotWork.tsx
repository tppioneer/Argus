import { useState, useEffect } from 'react'
import {
  Activity,
  ChevronDown,
  Clock3,
  ShieldCheck,
  RotateCcw,
  ChevronRight,
  CheckCircle2,
  LoaderCircle,
  Layers,
  FolderGit2,
  Database,
  X,
} from 'lucide-react'
import type { ProjectBot, BotToolService, Batch } from '../client/projectBots.js'
import { agentNames } from '../client/extensions.js'
import { AgentIcon } from './Agent.js'
import { useBotPort } from './BotPort.js'
import { Dropdown } from './Dropdown.js'
import { taskState } from './BotJournal.js'
import './work.css'

export const template =
  '自动处理新指派给我的 DTS 问题单，修复并验证后提交 MR，跟进检视意见直到合入。遇到需要我决定的问题再问我。'
export const defaultWork = {
  Server: '',
  Source: '',
  Branch: 'main',
  Minutes: 15,
  Instruction: template,
  Level: 'mr',
}
export type Config = typeof defaultWork
export type Scope = Config & {
  Key: string
  Account: string
  Remote: string
  Readers: string[]
  Reply: string
  Worker: string
  Model: string
}
export type Work = {
  Topic?: string
  State: string
  Checking: boolean
  Revision: number
  Due: number
  Scope: Scope
  History?: { Started: number; Finished: number; State: string; Detail: string }[]
}

export function Recipient({
  agent,
  model,
  click,
}: {
  agent: string
  model?: string
  click: () => void
}) {
  return (
    <button
      type="button"
      className="work-model"
      onClick={click}
      title={(agentNames[agent] || agent) + ' · ' + (model || '默认模型')}
    >
      <AgentIcon id={agent} size={16} />
      {agentNames[agent] || agent}
      <i />
      <span>{model || '默认模型'}</span>
      <ChevronDown size={13} />
    </button>
  )
}
export function WorkForm({
  project,
  form,
  value,
  set,
  auto,
  toggle,
  services,
  busy,
  manage,
}: {
  project?: React.ReactNode
  form: ProjectBot
  value: Config
  set: (v: Config) => void
  auto: boolean
  toggle: (v: boolean) => void
  services?: () => void
  busy: boolean
  manage?: boolean
}) {
  const call = useBotPort()
  const [catalog, update] = useState<BotToolService[]>([])
  const [branches, list] = useState<string[]>([])
  const [problem, error] = useState('')
  useEffect(() => {
    let live = true
    update([])
    error('')
    call<string[]>('BotWorkBranches', form.ProjectID)
      .then((x) => {
        if (live) {
          list(x || [])
          if (!manage && x?.length && !x.includes(value.Branch)) set({ ...value, Branch: x[0]! })
        }
      })
      .catch(() => {
        if (live) list([])
      })
    if (form.Program)
      call<BotToolService[]>(
        'BotToolCatalog',
        form.ProjectID,
        form.HostAgent || 'codex',
        form.Program,
        '',
      )
        .then((x) => {
          if (live) update(x || [])
        })
        .catch(() => {
          if (live) error('无法读取主控可用服务')
        })
    return () => {
      live = false
    }
  }, [form.ProjectID, form.Program, call])
  return (
    <>
      <div className="work-field">
        {project ? '工作项目与基线分支' : '基线分支'}
        <div className="bot-pair">
          {project && <div>{project}</div>}
          <div>
            <Dropdown
              label="基线分支"
              heading="本地分支"
              value={value.Branch}
              prefix={<FolderGit2 size={15} />}
              options={(branches.length ? branches : [value.Branch]).map((label) => ({
                label,
                value: label,
              }))}
              busy={busy}
              select={(Branch) => set({ ...value, Branch })}
            />
          </div>
        </div>
      </div>
      <div className="work-field">
        事件源（MCP）
        {catalog.length ? (
          <Dropdown
            label="事件源（MCP）"
            heading="主控可见的服务"
            prefix={<Database size={15} />}
            value={value.Source}
            options={[
              ...(!auto ? [{ label: '不绑定服务', value: '' }] : []),
              ...catalog.map((t) => ({
                label: t.Server,
                value: t.Source,
                description: t.Scope + ' · ' + t.Transport,
              })),
            ]}
            triggerLabel={value.Server || '选择已有服务'}
            busy={busy || !!manage}
            select={(Source) =>
              set({
                ...value,
                Source,
                Server: catalog.find((t) => t.Source === Source)?.Server || '',
              })
            }
          />
        ) : (
          <div className="work-none">
            {problem || '暂无可用服务'}
            {services && (
              <button className="guide" onClick={services}>
                前往 MCP 服务
              </button>
            )}
          </div>
        )}
      </div>
      <div className="work-line">
        <strong>工作指令</strong>
        <button
          className="guide"
          onClick={() =>
            set({
              ...value,
              Instruction: auto ? template : '按问题拆分任务，委派子 Agent 并汇总结果。',
            })
          }
        >
          <RotateCcw size={13} />
          恢复默认
        </button>
      </div>
      <textarea
        rows={3}
        aria-label="工作指令"
        value={value.Instruction}
        onChange={(e) => set({ ...value, Instruction: e.target.value })}
      />
      <div className="work-line">
        <Clock3 size={16} />
        <strong>主动工作</strong>
        {auto && (
          <Dropdown
            label="检查频率"
            heading="客户端运行期间"
            value={String(value.Minutes)}
            options={[5, 15, 30, 60].map((v) => ({
              label: v === 60 ? '每 1 小时' : '每 ' + v + ' 分钟',
              value: String(v),
            }))}
            busy={busy}
            select={(v) => set({ ...value, Minutes: Number(v) })}
          />
        )}
        {!manage && (
          <button
            type="button"
            className="work-toggle"
            role="switch"
            aria-checked={auto}
            aria-label="主动工作"
            onClick={() => toggle(!auto)}
          >
            <i />
          </button>
        )}
      </div>
      <small>
        {auto
          ? '客户端运行期间定时检查，首次只记录存量。'
          : '只在你发消息时工作，可一次安排多项任务。'}
      </small>
    </>
  )
}
export function ScopeCard({ scope, project }: { scope: Scope; project: string }) {
  return (
    <div className="work-scope">
      <section>
        <strong>
          {project}　/　{scope.Branch}
        </strong>
        <p>{scope.Instruction}</p>
        <small>
          {scope.Server} · {scope.Account}　/　{agentNames[scope.Worker] || scope.Worker} ·{' '}
          {scope.Model || '默认模型'}
        </small>
      </section>
      <b>
        <CheckCircle2 size={18} />
        主控只读查询
      </b>
      <p>{scope.Readers.join('、')}</p>
      <b>
        <CheckCircle2 size={18} />
        {scope.Level === 'read' ? '委派只读分析' : '委派独立工作树修复与验证'}
      </b>
      {scope.Level === 'mr' && (
        <>
          <b>
            <CheckCircle2 size={18} />
            提交 MR，跟进原分支
          </b>
          <p>
            {scope.Remote} → {scope.Branch}
            <br />
            {scope.Reply ? '可回复检视意见并回读。' : '服务未声明受控回复和回读，回复需人工处理。'}
          </p>
        </>
      )}
      <section>
        <b>
          <ShieldCheck size={17} />
          仍由你决定
        </b>
        合入 MR、直接写目标分支、关闭问题单或跨仓操作。
      </section>
    </div>
  )
}
const stamp = (n: number) =>
  new Date(n).toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
export function WorkPanel({
  work,
  close,
  action,
  edit,
}: {
  work: Work
  close: () => void
  action: (a: string) => void
  edit: () => void
}) {
  const w = work.Scope
  const unchanged = (h: NonNullable<Work['History']>[number]) =>
    h.State === 'complete' && h.Detail.endsWith('变化 0 项')
  const quiet = work.History?.filter(unchanged) ?? []
  return (
    <section className="work-panel" aria-label="主动工作">
      <header>
        <b>主动工作</b>
        <button aria-label="关闭记录" onClick={close}>
          <X size={16} />
        </button>
      </header>
      <div className="work-line">
        <strong>
          {work.Checking
            ? '正在检查'
            : work.State === 'active'
              ? '主动工作中'
              : work.State === 'paused'
                ? '已暂停'
                : '待核对'}
        </strong>
        <button onClick={edit}>编辑指令</button>
      </div>
      <small>
        {w.Server} · {w.Branch}　每 {w.Minutes} 分钟
      </small>
      <p>{w.Instruction}</p>
      {work.State === 'review' && <p>执行环境已发生变化，请编辑指令并重新核对工作范围。</p>}
      <div className="work-line">
        <button
          disabled={work.State === 'review'}
          onClick={() => action(work.State === 'active' ? 'pause' : 'resume')}
        >
          {work.State === 'active' ? '暂停检查' : '恢复检查'}
        </button>
        <button disabled={work.State !== 'active' || work.Checking} onClick={() => action('check')}>
          立即检查
        </button>
        <button onClick={() => action('revoke')}>撤销授权</button>
      </div>
      {work.State === 'active' && <small>下次检查　{stamp(work.Due)}</small>}
      <details>
        <summary>查看工作范围</summary>
        <ScopeCard scope={w} project={w.Remote || '当前项目'} />
      </details>
      <h3>工作记忆与活动</h3>
      {quiet.length > 0 && (
        <details>
          <summary>无变化检查 · {quiet.length} 次</summary>
          {quiet.map((h, i) => (
            <p key={i}>
              {stamp(h.Started)}　{h.Detail}
            </p>
          ))}
        </details>
      )}
      {work.History?.filter((h) => !unchanged(h)).map((h) => (
        <div className="work-log" key={h.Started}>
          <Activity size={15} />
          <div>
            <small>
              {stamp(h.Started)}　
              {h.Finished > 0 && ((h.Finished - h.Started) / 1000).toFixed(1) + ' 秒'}
            </small>
            <p>{h.Detail || (h.State === 'checking' ? '正在查询' : '检查中断')}</p>
          </div>
        </div>
      ))}
    </section>
  )
}
export function WorkCard({
  batch,
  project,
  open,
  limit,
}: {
  batch: Batch
  project: string
  open: (id?: string) => void
  limit: number
}) {
  const tasks = batch.Tasks || []
  const running = tasks.filter((t) => t.State === 'running' && !t.QueuePosition).length
  const queued = tasks.filter(
    (t) => t.QueuePosition || t.State === 'ready' || t.State === 'queued',
  ).length
  const count = tasks.filter(
    (t) =>
      t.Ticket?.State === 'completed' ||
      (['analyzed', 'verified'].includes(t.State) && t.Ticket?.Goal !== 'merge'),
  ).length
  return (
    <section className="work-card">
      <header>
        <Layers size={19} />
        <div>
          <strong>
            {tasks.length > 1
              ? tasks.length + (batch.Mode === 'read' ? ' 项联合排查' : ' 项任务')
              : tasks[0]?.Title}
          </strong>
          <small>
            {project}　·　{batch.Mode === 'read' ? '仅分析' : '任务授权'}　·　并发上限 {limit}
          </small>
        </div>
        <em>
          {running || queued
            ? running + ' 执行中 · ' + queued + ' 排队'
            : count + ' / ' + tasks.length + ' 已完成'}
        </em>
      </header>
      {tasks.map((t) => {
        const label = t.Ticket?.Waiting
          ? '待处理'
          : t.Ticket?.State === 'completed'
            ? '已完成'
            : t.State === 'running' && !t.QueuePosition
              ? '执行中'
              : t.State === 'ready'
                ? '排队中'
                : taskState(t)
        const content = t.Ticket?.Waiting || t.Summary || t.Checks?.[0] || '等待执行'
        const ref = batch.Sources?.[(t.Sources?.[0] || 1) - 1]?.match(/\d{5,}/)?.[0]
        return (
          <button key={t.ID} onClick={() => open(t.SessionID)} title={content}>
            <span>
              {label === '已完成' ? (
                <CheckCircle2 size={17} />
              ) : label === '执行中' ? (
                <LoaderCircle size={17} />
              ) : (
                <Clock3 size={17} />
              )}
            </span>
            <div>
              <strong>{t.Title}</strong>
              <small>{content}</small>
            </div>
            <small>{ref}</small>
            <em data-state={label}>{label}</em>
            <ChevronRight size={14} />
          </button>
        )
      })}
      <footer>
        <ShieldCheck size={14} />
        {batch.Mode === 'read' ? '仅本批次，不修改代码或提交 MR。' : '按本次确认的工作范围执行。'}
        <button onClick={() => open()}>项目任务 ›</button>
      </footer>
    </section>
  )
}
