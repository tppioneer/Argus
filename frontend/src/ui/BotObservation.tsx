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
  Auto: string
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
type Entry = {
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
  async function save(x: Partial<Rule>) {
    if (busy || !real) return
    lock(true)
    try {
      await call('SaveObservation', x)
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
                  <button
                    disabled={busy || !source?.Enabled}
                    onClick={() =>
                      save({ ...r, Auto: '', Active: !active, SourceRevision: source?.Revision })
                    }
                  >
                    {active ? '暂停订阅' : '重新启用观察'}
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
                <small>{x.Reason}</small>
              </article>
            ))}
          </>
        )}
      </section>
    </Dialog>
  )
}
