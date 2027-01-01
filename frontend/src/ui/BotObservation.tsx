import { useEffect, useState } from 'react'
import { host as native, type Batch, type ProjectBot } from '../client/projectBots.js'
import { Dialog } from './Controls.js'
import { Dropdown } from './Dropdown.js'
import { useBotPort } from './BotPort.js'
import type { Source } from './EventSources.js'
type Rule = {
  Bot: string
  Project: string
  ID: string
  Instance: string
  SourceRevision: number
  Ticket: string
  Resource: string
  Actor: string
  Repo: string
  Revision: number
  Active: boolean
  Topic: string
  Priority: number
  Head: string
  Target: string
  Branch: string
  Goal: string
  Auto: string
  Assignee: string
  Worker: string
  BotRevision: number
  Budget: number
}
type Evidence = {
  Receipt: string
  Resource: string
  Repo: string
  Summary: string
  Head: string
  Type: string
}
type EffectTools = { Kind: string; ReadTool: string; WriteTool: string }
type Proof = EffectTools & {
  ID: string
  State: string
  Token: string
  Note: string
  Repo: string
  Remote: string
  Branch: string
  Target: string
  Before: string
  Base: string
  After: string
  Proof: string
  Server: string
  Account: string
  Resource: string
  Revision: string
}
type Entry = {
  CanPush: boolean
  Effects?: Proof[]
  Kind: string
  Receipt: string
  Resource: string
  Title: string
  Reason: string
  Instance: string
  Ticket: string
  Chosen: string
  State: string
}
type Data = { Rules: Rule[] | null; Recent: Entry[] | null }
type Conflict = {
  Receipt: string
  Title: string
  Resource: string
  Options: { ID: string; Name: string }[]
}
export function ConflictList() {
  const [rows, set] = useState<Conflict[]>([])
  const [note, report] = useState('')
  const [busy, lock] = useState(false)
  const load = () =>
    native<Conflict[]>('ObservationConflicts')
      .then(set)
      .catch(() => report('归属已变化，请刷新'))
  useEffect(() => {
    void load()
    const timer = setInterval(load, 10000)
    return () => clearInterval(timer)
  }, [])
  return (
    <>
      {rows.map((c) => (
        <article key={c.Receipt} className="event-conflict">
          <strong>归属待核对 · {c.Resource}</strong>
          <p>{c.Title}</p>
          <small>仅确认观察归属，不派发任务</small>
          {c.Options.map((o) => (
            <button
              disabled={busy}
              key={o.ID}
              onClick={async () => {
                lock(true)
                try {
                  await native('ResolveObservation', c.Receipt, o.ID)
                  await load()
                } catch {
                  report('请重新核对订阅')
                } finally {
                  lock(false)
                }
              }}
            >
              {o.Name}
            </button>
          ))}
        </article>
      ))}
      {note && <small>{note}</small>}
    </>
  )
}

export function BotObservation({
  bot,
  topic,
  history,
  close,
  jump,
}: {
  bot: ProjectBot
  topic: string
  history: Batch[]
  close: () => void
  jump: (topic: string, batch: string) => void
}) {
  const call = useBotPort()
  const [sources, list] = useState<Source[]>([])
  const [data, put] = useState<Data>({ Rules: [], Recent: [] })
  const [instance, select] = useState('')
  const [ticket, bind] = useState('')
  const [resource, edit] = useState('')
  const [actor, filter] = useState('')
  const [repo, setRepo] = useState('')
  const [workers, setWorkers] = useState<string[]>([])
  const [worker, pickWorker] = useState('')
  const [assignee, assign] = useState('')
  const [max, setMax] = useState(10)
  const [budget, limit] = useState(1)
  const [priority, rank] = useState(1)
  const [events, set] = useState<Evidence[]>([])
  const [busy, lock] = useState(false)
  const [note, report] = useState('')
  const real = call === native
  const load = async () => {
    if (!real) return
    const [a, b] = await Promise.all([
      call<Source[]>('EventSources'),
      call<Data>('BotObservations', bot.ID),
    ])
    list(a)
    put(b)
  }
  useEffect(() => {
    const update = () => void load().catch(() => report('无法读取订阅'))
    update()
    const t = setInterval(update, 10000)
    return () => clearInterval(t)
  }, [bot.ID])
  useEffect(() => {
    let active = true
    set([])
    if (instance && real)
      call<Evidence[]>('SourceEvidence', instance)
        .then((r) => {
          if (active) set(r)
        })
        .catch(() => report('暂无来源记录'))
    return () => {
      active = false
    }
  }, [instance])
  const src = sources.find((v) => v.Instance === instance)
  const tasks = history.flatMap((b) =>
    (b.Tasks ?? [])
      .filter((t) => t.Ticket)
      .map((t) => ({
        value: t.Ticket!.ID,
        label: t.Title,
        batch: b.ID,
        task: t,
        target: b.Target,
      })),
  )
  const selected = tasks.find((v) => v.value === ticket)
  useEffect(() => {
    if (!real || ticket || !src?.Events.includes('dts')) return
    void call<{ Agent: string }[]>('WorkerPrograms')
      .then((rows) => setWorkers([...new Set(['codex', ...rows.map((x) => x.Agent)])]))
      .catch(() => setWorkers(['codex']))
  }, [instance, ticket])
  async function save(x: Partial<Rule>) {
    if (busy || !real) return
    lock(true)
    try {
      const existing = data.Rules?.find(
        (r) =>
          r.Instance === x.Instance &&
          r.Ticket === x.Ticket &&
          r.Actor === x.Actor &&
          r.Repo === x.Repo &&
          r.Resource === x.Resource,
      )
      await call('SaveObservation', { ID: existing?.ID, Revision: existing?.Revision, ...x })
      await load()
      report(
        x.Active && x.Auto
          ? '已授权，仅处理此后的新事件'
          : x.Active
            ? '已开启观察，仅处理此后的变化'
            : '已暂停订阅',
      )
    } catch {
      report('订阅已变化或已存在，请核对来源及对话')
    } finally {
      lock(false)
    }
  }
  return (
    <Dialog title={bot.Name + ' · 事件跟进'} close={close} busy={busy}>
      <section className="event-sources bot-observe">
        {!real ? (
          <p>Mock · 模拟观察，未连接外部来源</p>
        ) : (
          <>
            <p>已有任务优先。默认仅观察，自动跟进需单独授权。</p>
            <div className="tool-filters">
              <Dropdown
                label="选择事件源"
                heading="已启用来源"
                value={instance}
                busy={busy}
                options={sources
                  .filter((v) => v.Enabled)
                  .map((v) => ({ value: v.Instance, label: v.Name + ' · ' + v.Account }))}
                select={(id) => {
                  select(id)
                  edit('')
                  setRepo('')
                }}
              />
              <Dropdown
                label="关联目标"
                heading="当前 Bot"
                value={ticket}
                busy={busy}
                options={[{ value: '', label: '观察新工作' }, ...tasks]}
                select={bind}
              />
            </div>
            {!sources.some((x) => x.Enabled) && (
              <small>先到「设置 → 工具与技能 → 事件源」添加并启用来源。</small>
            )}
            {src && (
              <>
                {events.length > 0 && (
                  <Dropdown
                    label="从近期事件填入资源"
                    heading="仅填入标识"
                    value=""
                    busy={busy}
                    options={events.map((e) => ({
                      value: e.Receipt,
                      label: e.Resource + ' · ' + e.Summary,
                    }))}
                    select={(x) => {
                      const e = events.find((v) => v.Receipt === x)
                      if (e) {
                        edit(e.Resource)
                        setRepo(e.Repo)
                      }
                    }}
                  />
                )}
                <label>
                  资源标识
                  <input
                    value={resource}
                    onChange={(e) => edit(e.target.value)}
                    placeholder={ticket ? '必填，如问题单号' : '留空观察全部'}
                  />
                </label>
                <label>
                  仓库标识
                  <input
                    value={repo}
                    placeholder="核对 MR 时填写"
                    onChange={(e) => setRepo(e.target.value)}
                  />
                </label>
                <label>
                  来源人员
                  <input
                    value={actor}
                    placeholder="可选，精确匹配"
                    onChange={(e) => filter(e.target.value)}
                  />
                </label>
                <label>
                  优先级
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={priority}
                    onChange={(e) => rank(Number(e.target.value))}
                  />
                </label>
                <button
                  disabled={busy || (!topic && !ticket) || (!!ticket && !resource.trim())}
                  onClick={() =>
                    save({
                      Instance: instance,
                      SourceRevision: src.Revision,
                      Bot: bot.ID,
                      Project: bot.ProjectID,
                      Topic: topic,
                      Ticket: ticket,
                      Resource: resource.trim(),
                      Repo: repo.trim(),
                      Actor: actor.trim(),
                      Priority: priority,
                      Active: true,
                    })
                  }
                >
                  添加观察
                </button>
                {src.Runtime === 'mcp' &&
                  ticket &&
                  (src.Events.includes('mr') || src.Events.includes('dts')) && (
                    <>
                      <small>
                        仅跟踪此资源，需映射平台状态、变更时间和来源人员。保留原任务资源至完成或停止跟踪。
                      </small>
                      <button
                        disabled={busy || !actor.trim() || !repo.trim() || !resource.trim()}
                        onClick={() =>
                          save({
                            Instance: instance,
                            SourceRevision: src.Revision,
                            Bot: bot.ID,
                            Project: bot.ProjectID,
                            Topic: topic,
                            Ticket: ticket,
                            Resource: resource.trim(),
                            Repo: repo.trim(),
                            Actor: actor.trim(),
                            Priority: priority,
                            Active: true,
                            Goal: src.Events.includes('mr') ? 'merge' : 'closure',
                          })
                        }
                      >
                        跟踪至{src.Events.includes('mr') ? '合入' : '关闭'} · 仅读取
                      </button>
                    </>
                  )}
                {src.Runtime === 'mcp' && !ticket && src.Events.includes('dts') && (
                  <>
                    <h4>新指派 · 独立只读分析</h4>
                    <p>
                      仅接手启用之后的 assigned
                      事件。按来源人员、仓库和被指派人匹配，历史积压不派发。不包含修改和交付权限。
                    </p>
                    <label>
                      被指派人 ID
                      <input value={assignee} onChange={(e) => assign(e.target.value)} />
                    </label>
                    <label>
                      本次最多接单
                      <input
                        type="number"
                        min="1"
                        max="50"
                        value={max}
                        onChange={(e) => setMax(Number(e.target.value))}
                      />
                    </label>
                    <Dropdown
                      label="执行者"
                      heading="使用 Bot 子 Agent 模型池"
                      value={worker}
                      busy={busy}
                      options={workers.map((value) => ({ value, label: value }))}
                      select={pickWorker}
                    />
                    <button
                      disabled={
                        busy ||
                        !topic ||
                        !worker ||
                        !actor.trim() ||
                        !repo.trim() ||
                        !assignee.trim() ||
                        max < 1 ||
                        max > 50
                      }
                      onClick={() =>
                        save({
                          Instance: instance,
                          SourceRevision: src.Revision,
                          Bot: bot.ID,
                          BotRevision: bot.Revision,
                          Project: bot.ProjectID,
                          Topic: topic,
                          Ticket: '',
                          Resource: resource.trim(),
                          Repo: repo.trim(),
                          Actor: actor.trim(),
                          Priority: priority,
                          Active: true,
                          Auto: 'new',
                          Budget: max,
                          Assignee: assignee.trim(),
                          Worker: worker,
                        })
                      }
                    >
                      授权 {worker} 自动接单 · 仅分析
                    </button>
                  </>
                )}
                {src.Runtime === 'mcp' && selected?.task.Review?.MR && (
                  <>
                    <h4>原工作树内修正与复验</h4>
                    <p>
                      {repo || '请填写仓库'} · {selected.task.Branch} → {selected.target} ·{' '}
                      {selected.task.Review.MR} · {selected.task.Review.Commit.slice(0, 10)}
                    </p>
                    <small>
                      仅处理指定人员的新检视和检查失败，跟进至合入。需映射事件时间、分支和提交。不授权推送或回复。
                    </small>
                    <Dropdown
                      label="最多续办"
                      heading="每个任务"
                      value={String(budget)}
                      busy={busy}
                      options={['1', '2'].map((value) => ({ value, label: value + ' 次' }))}
                      select={(x) => limit(Number(x))}
                    />
                    <button
                      disabled={busy || !actor.trim() || !repo.trim() || !resource.trim()}
                      onClick={() =>
                        save({
                          Instance: instance,
                          SourceRevision: src.Revision,
                          Bot: bot.ID,
                          Project: bot.ProjectID,
                          Topic: topic,
                          Ticket: ticket,
                          Resource: resource.trim(),
                          Repo: repo.trim(),
                          Actor: actor.trim(),
                          Priority: priority,
                          Active: true,
                          Auto: 'follow',
                          Budget: budget,
                          Head: selected.task.Review?.Commit,
                          Branch: selected.task.Branch,
                          Target: selected.target,
                        })
                      }
                    >
                      授权原任务自动续办
                    </button>
                  </>
                )}
              </>
            )}
            {note && <p role="status">{note}</p>}
            {(data.Rules ?? []).map((r) => {
              const source = sources.find((v) => v.Instance === r.Instance)
              const active = source?.Enabled && r.Active && r.SourceRevision === source.Revision
              const target = tasks.find((v) => v.value === r.Ticket)
              return (
                <article key={r.ID}>
                  <strong>
                    {source?.Name ?? '来源已卸载'} ·{' '}
                    {active
                      ? r.Auto
                        ? '自动跟进 · 最多 ' + r.Budget + ' 次'
                        : '观察中'
                      : '已暂停'}
                  </strong>
                  <small>
                    {source?.Health} · {target?.label ?? '新工作'} · {r.Resource || '全部资源'} ·
                    优先级 {r.Priority}
                  </small>
                  {r.Auto === 'new' && (
                    <small>
                      {r.Repo} · {r.Actor} → {r.Assignee} · {r.Worker} 只读
                    </small>
                  )}
                  <button
                    disabled={busy || (r.Active ? false : !source?.Enabled)}
                    onClick={() =>
                      save({
                        ...r,
                        Goal: '',
                        Auto: '',
                        Active: !r.Active,
                        SourceRevision: source?.Revision,
                      })
                    }
                  >
                    {r.Active ? (r.Goal || r.Auto ? '停止跟进' : '暂停订阅') : '重新启用观察'}
                  </button>
                  <button onClick={() => jump(r.Topic, target?.batch ?? '')}>返回原对话</button>
                </article>
              )
            })}
            <h4>最近反馈</h4>
            {(data.Recent ?? []).map((x) => (
              <article key={x.Receipt}>
                <strong>
                  {x.Resource} · {x.Title}
                </strong>
                <small>
                  {x.Reason} · {x.Receipt.slice(0, 8)}
                </small>
                {x.Ticket && tasks.some((t) => t.value === x.Ticket) && (
                  <button
                    onClick={() => {
                      const t = tasks.find((row) => row.value === x.Ticket)
                      const r = data.Rules?.find((rule) => rule.ID === x.Chosen)
                      if (t && r) jump(r.Topic, t.batch)
                    }}
                  >
                    查看原任务
                  </button>
                )}
                {x.Ticket && data.Rules?.some((r) => r.ID === x.Chosen) && (
                  <EffectMenu entry={x} reload={load} />
                )}
              </article>
            ))}
          </>
        )}
      </section>
    </Dialog>
  )
}

const labels: Record<string, string> = {
  push: '同分支再次推送',
  review: '发布检视',
  reply: '回复检视',
  'mr-note': '更新 MR 说明',
  'dts-status': '更新 DTS 状态',
  'im-reply': '回复 IM',
}
const push: EffectTools = { Kind: 'push', ReadTool: '', WriteTool: '' }
function EffectMenu({ entry, reload }: { entry: Entry; reload: () => Promise<void> }) {
  const [tools, set] = useState<EffectTools[]>([])
  const [selected, pick] = useState<EffectTools>()
  const [message, edit] = useState('')
  const [proof, show] = useState<Proof>()
  const [note, report] = useState('')
  const [busy, lock] = useState(false)
  async function run(f: () => Promise<void>) {
    if (busy) return
    lock(true)
    report('')
    try {
      await f()
    } catch {
      report('未能核对，请刷新事件并检查权限、工具契约和远端版本。')
      show(undefined)
    } finally {
      lock(false)
    }
  }
  const done = (k: string) => entry.Effects?.some((x) => x.Kind === k)
  const apply = (tool: EffectTools, token = '') =>
    run(async () => {
      const r = await native<Proof>('ApplyBotEffect', {
        ...tool,
        Receipt: entry.Receipt,
        Ticket: entry.Ticket,
        Message: tool.Kind === 'push' ? '' : message,
        Token: token,
      })
      if (!token) {
        show(r)
        pick(tool)
      } else {
        show(undefined)
        pick(undefined)
        edit('')
        report(r.Note)
        await reload()
      }
    })
  return (
    <div className="effect-menu">
      {entry.Effects?.map((r) => (
        <div key={r.ID}>
          <small>
            {labels[r.Kind]} · {r.Note || '正在核对'} {r.Before && r.Before.slice(0, 10) + ' → '}
            {r.Proof || r.After}
          </small>
          {r.State === 'unknown' && (
            <button
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await native('RecheckBotEffect', r.ID)
                  await reload()
                })
              }
            >
              只回读核对
            </button>
          )}
        </div>
      ))}
      {!done('push') && entry.CanPush && (
        <button disabled={busy} onClick={() => apply(push)}>
          核对再推送范围
        </button>
      )}
      <button
        disabled={busy}
        onClick={() =>
          run(async () => {
            const options = await native<EffectTools[]>('BotEffectTools', entry.Receipt)
            set(options)
            if (!options.length) report('此服务未声明兼容的写入和回读工具。')
          })
        }
      >
        查看分项回写
      </button>
      {tools
        .filter((v) => !done(v.Kind))
        .map((t) => (
          <button
            disabled={busy}
            key={t.WriteTool + '-' + t.ReadTool}
            onClick={() => {
              pick(t)
              show(undefined)
              edit('')
            }}
          >
            {labels[t.Kind]} · {t.WriteTool} / {t.ReadTool}
          </button>
        ))}
      {selected && !done(selected.Kind) && (
        <>
          {selected.Kind !== 'push' && (
            <label>
              {labels[selected.Kind]}
              <input
                disabled={busy}
                value={message}
                onChange={(e) => {
                  edit(e.target.value)
                  show(undefined)
                }}
                placeholder="确认本次写入的内容或状态值"
              />
            </label>
          )}
          {!proof && selected.Kind !== 'push' && (
            <button disabled={busy || !message.trim()} onClick={() => apply(selected)}>
              核对资源版本
            </button>
          )}
          {proof && (
            <>
              <p>
                {proof.Server} · {proof.Account} · {proof.Repo} · {proof.Resource} · 版本{' '}
                {proof.Revision}
              </p>
              {proof.Kind === 'push' ? (
                <p>
                  {proof.Remote} · 仅推送 {proof.Branch}（{proof.Before.slice(0, 10)}），目标{' '}
                  {proof.Target}（{proof.Base.slice(0, 10)}）。不建 MR，不合并。
                </p>
              ) : (
                <p>
                  {proof.WriteTool} · 仅本次 · 通过 {proof.ReadTool} 回读
                </p>
              )}
              <button disabled={busy} onClick={() => apply(selected, proof.Token)}>
                授权并执行一次 · {labels[selected.Kind]}
              </button>
            </>
          )}
          <button
            disabled={busy}
            onClick={() => {
              pick(undefined)
              show(undefined)
            }}
          >
            取消
          </button>
        </>
      )}
      {note && <small role="status">{note}</small>}
    </div>
  )
}
