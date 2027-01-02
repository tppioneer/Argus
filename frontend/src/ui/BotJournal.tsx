import type { OpenLink } from './BotReferences.js'
import { LiveReply, linkedText } from './LiveReply.js'
import { CopyText } from './MessageParts.js'
import './bot-markdown.css'
import { BotChanges } from './BotChanges.js'
import { Dialog } from './Controls.js'
import { Trash2, ArrowUpRight, Clock3, Layers, X } from 'lucide-react'
import type { Batch, Conversation, BotTask } from '../client/projectBots.js'
import { useDirectory } from '../client/directory.js'
export const taskState = (t: BotTask) =>
  t.Handoff?.Stage==='review'?'待确认移交':t.Handoff?.Stage==='stopping'?'暂停中':t.QueuePosition
    ? '排队中'
    : {
        decision: '需要你决定',
        candidate: '待确认',
        cancelled: '已取消',
        scope: '待确认范围',
        ready: '待派发',
        queued: '排队中',
        running: '分析中',
        analyzed: '已分析',
        needs_review: '分析待核对',
        verified: '已验证',
        deferred: '暂缓',
        interrupted: '中断',
        waiting: '待确认',
        scoped: '已核对',
        blocked: '等待依赖',
        pending: '待派发',
        unavailable: '等待执行者',
        checking: '待核实',
      }[t.State] ||
      t.State ||
      '待确认'
export function BotDrawer({
  mode,
  close,
  threads,
  remove,
  visit,
  rows,
  select,
  name,
}: {
  mode: string
  close: () => void
  remove: (c: Conversation) => void
  visit: (id: string) => void
  threads: Conversation[]
  rows: Batch[]
  select: (c: Conversation, b?: string) => void
  name: string
}) {
  const { labels: programNames } = useDirectory()
  const priority = (state: string) =>
    ({ 需要你决定: 1, 待核实: 2, 等待执行者: 3, 排队中: 4, 分析中: 5, 暂缓: 9 })[state] ?? 7
  const [detail, inspect] = useState<BotTask>()
  const history = mode === '历史对话'
  const [activity, show] = useState(false)
  const events = threads
    .flatMap((c) =>
      (c.Messages || [])
        .filter((m) => m.Kind === 'activity')
        .map((m) => ({ ...m, title: c.Title })),
    )
    .sort((a, b) => b.Stamp - a.Stamp)
  const tasks = rows.flatMap((b) => (b.Tasks ?? []).map((t) => ({ b, t })))
  return (
    <section className="bot-drawer" aria-label={mode}>
      <header>
        {history ? <Clock3 size={18} /> : <Layers size={18} />}
        <b>{mode}</b>
        <button onClick={close} aria-label="关闭面板">
          <X size={16} />
        </button>
      </header>
      <small>
        {name} · {history ? threads.length + ' 段对话' : '全部对话 · ' + tasks.length + ' 项'}
      </small>
      {detail && (
        <Dialog title="项目任务回执" close={() => inspect(undefined)}>
          <section className="topic-confirm">
            <strong>
              {detail.Title} · {taskState(detail)}
            </strong>
            <p>{detail.Summary || detail.Reason || detail.Requirement || '本轮未执行'}</p>
            {detail.ExecutionID && (
              <small>
                执行 {detail.ExecutionID} · 结果 {detail.ResultID}
              </small>
            )}
            {detail.SessionID && (
              <button className="guide" onClick={() => visit(detail.SessionID)}>
                打开子会话 ↗
              </button>
            )}
          </section>
        </Dialog>
      )}
      {!history && (
        <button className="guide" onClick={() => show(!activity)}>
          {activity ? '返回项目任务' : '活动记录'}
        </button>
      )}
      {!history && activity ? (
        <div className="bot-events">
          {events.map((m) => (
            <article key={m.ID}>
              <small>
                {new Date(m.Stamp * 1000).toLocaleString()} · {m.title}
              </small>
              <p>{m.Body}</p>
            </article>
          ))}
          {!events.length && '暂无活动'}
        </div>
      ) : history ? (
        threads.map((c) => {
          const pending =
            c.Messages?.some(
              (m) =>
                m.Kind === 'stream' ||
                ['pending', 'ready', 'started'].includes(m.ReportState || ''),
            ) ||
            c.Batches?.some(
              (id) => !rows.some((b) => b.ID === id && ['done', 'cancelled'].includes(b.State)),
            )
          const reason = pending ? '请先处理任务、决定或等待汇总完成' : '删除对话'
          return (
            <div className="topic-row" key={c.ID}>
              <button onClick={() => select(c)}>
                <strong>{c.Title}</strong>
                <small>
                  {c.Batches?.length || 0} 批 · {c.Draft ? '草稿 · ' : ''}
                  {c.Draft ||
                    c.Messages?.filter((m) => !['material', 'activity'].includes(m.Kind)).at(-1)
                      ?.Body ||
                    '查看对话'}
                </small>
              </button>
              <span title={reason}>
                <button
                  aria-label={'删除对话 · ' + c.Title}
                  aria-description={reason}
                  disabled={pending}
                  onClick={() => remove(c)}
                >
                  <Trash2 size={15} />
                </button>
              </span>
            </div>
          )
        })
      ) : tasks.length === 0 ? (
        <p>暂无项目任务</p>
      ) : (
        Array.from(new Set(tasks.map((x) => taskState(x.t))))
          .sort((a, b) => priority(a) - priority(b))
          .map((state) => (
            <div key={state}>
              <h4>{state}</h4>
              {tasks
                .filter((x) => taskState(x.t) === state)
                .map(({ b, t }) => {
                  const c = threads.find((x) => x.Batches?.includes(b.ID))
                  return (
                    <button
                      key={b.ID + t.ID}
                      data-attention={priority(state) < 4}
                      onClick={() => (c ? select(c, b.ID) : inspect(t))}
                    >
                      <strong>{t.Title}</strong>
                      {t.Ticket?.Waiting && <small>{t.Ticket.Waiting}</small>}
                      <small>
                        {t.QueuePosition ? '第 ' + t.QueuePosition + ' 位 · ' : ''}
                        {programNames[t.Agent || b.Worker || 'codex']} ·{' '}
                        {t.Sources.map(
                          (n) => b.Sources[n - 1]?.match(/#?\d{4,}/)?.[0] || b.Sources[n - 1],
                        ).join('、')}
                      </small>
                    </button>
                  )
                })}
            </div>
          ))
      )}
    </section>
  )
}
import type { BotMessage } from '../client/projectBots.js'
import { Mascot } from './BotHome.js'
import {
  Fragment,
  type ReactNode,
  useState,
  useCallback,
  useLayoutEffect,
  useRef,
  type ComponentProps,
} from 'react'
type Source = NonNullable<BotMessage['Sources']>[number]
const sourceKey = (r: Source) => JSON.stringify([r.TaskID, r.ExecutionID, r.ResultID, r.SessionID])
function sourceIndex(message: BotMessage) {
  const numbers = new Map<string, number>()
  for (const r of [
    ...(message.Sources || []),
    ...(message.Findings || []).flatMap((f) => f.Refs),
  ]) {
    const key = sourceKey(r)
    if (!numbers.has(key)) numbers.set(key, numbers.size + 1)
  }
  return (r: Source) => numbers.get(sourceKey(r))
}
// The journal refreshes while tasks run. Keep the Markdown parser memoized
// for unchanged replies, but dispatch clicks against the latest evidence.
function BotReply({ visit, ...props }: ComponentProps<typeof LiveReply>) {
  const latest = useRef(visit)
  useLayoutEffect(() => {
    latest.current = visit
  }, [visit])
  const follow = useCallback((path: string) => latest.current?.(path), [])
  return <LiveReply {...props} visit={visit ? follow : undefined} />
}

export function BotTranscript({
  link,
  visit,
  name,
  messages,
  batches,
  open,
  follow,
  propose,
  batchID,
  children,
}: {
  link: OpenLink
  batchID?: string
  children: ReactNode
  name: string
  visit: (session: string) => void
  messages?: BotMessage[] | null
  batches: Batch[]
  open: (id: string) => void
  follow: (b: Batch, t: BotTask, text: string) => void
  propose: (text: string) => void
}) {
  const [expanded, expand] = useState<string[]>([])
  const [dismissed, dismiss] = useState<string[]>([])
  const visible = messages?.filter((m) => !['material', 'activity'].includes(m.Kind))
  const anchor = batchID && visible?.filter((m) => m.Kind === 'user' && m.Ref === batchID).at(-1)

  return (
    <>
      {visible?.map((m, index) => {
        const before = visible[index - 1]
        const streaming = m.Kind === 'stream'
        const discussion = streaming || m.Kind === 'discussion'
        const progress = m.Kind === 'query' && m.Body.startsWith('项目任务记录 · ')
        const sources = discussion
          ? messages?.filter((x) => x.Kind === 'activity' && x.Ref === 'mcp-tool/' + m.ID)
          : undefined
        const number = sourceIndex(m)
        const rows = progress || m.Kind === 'summary' ? m.Body.split('\n• ').slice(1) : []
        const limited = progress && !expanded.includes(m.ID)
        const targets = batches.flatMap((b) =>
          (b.Tasks || []).filter((t) => !!t.SessionID).map((t) => ({ b, t })),
        )
        // Match the quoted issue or leading phrase against both title and acceptance checks.
        // A suggestion never dispatches a message until the user picks a recipient.
        const topic = before?.Body.trim().match(/\d{4,}/)?.[0] ?? before?.Body.trim().slice(0, 2)
        const matches = topic
          ? targets.filter(({ b, t }) =>
              [t.Title, ...(t.Checks ?? []), ...t.Sources.map((n) => b.Sources[n - 1])].some(
                (text) => text?.includes(topic),
              ),
            )
          : []
        const candidates = matches.length ? matches : targets
        const action = batches.find((b) => b.ID === m.Ref)
        return (
          <Fragment key={m.ID}>
            {m.Kind === 'user' ? (
              <div className="bot-user" key={m.ID}>
                {linkedText(m.Body, (path) => link(m, path))}
              </div>
            ) : (
              <div className="bot-bubble" key={m.ID}>
                <strong>
                  <Mascot />
                  {name}
                  <small className={streaming ? 'bot-typing' : undefined}>
                    {streaming
                      ? '正在回复'
                      : new Date(m.Stamp * 1000).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                  </small>
                  {m.Kind === 'discussion' && <CopyText value={m.Body} label="复制 Markdown" />}
                </strong>
                {!!sources?.length && (
                  <details className="bot-source-list">
                    <summary>工具来源 · {sources.length} 次调用</summary>
                    {sources.map((x) => (
                      <div key={x.ID}>
                        <time>{new Date(x.Stamp * 1000).toLocaleTimeString()}</time>
                        {x.Body}
                      </div>
                    ))}
                  </details>
                )}
                {m.Ref === 'private-query' && (
                  <small>本轮仅限当前对话展示，不加入后续模型上下文</small>
                )}
                {messages
                  ?.filter(
                    (x) =>
                      x.Ref === m.ID &&
                      x.Kind === 'activity' &&
                      x.Body.startsWith('Argus MCP · query_dts_'),
                  )
                  .map((x) => (
                    <small key={x.ID} className="bot-tool-trace">
                      {x.Body}
                    </small>
                  ))}
                {messages?.some(
                  (x) => x.Ref === m.ID && x.Kind === 'activity' && x.Body.includes(' · 已返回 · '),
                ) && (
                  <small className="bot-tool-trace">
                    Argus MCP ·{' '}
                    {messages
                      .filter(
                        (x) =>
                          x.Ref === m.ID &&
                          x.Kind === 'activity' &&
                          x.Body.includes(' · 已返回 · '),
                      )
                      .map((x) => x.Body.split(' · ')[1])
                      .join(' · ')}
                  </small>
                )}
                {m.Kind === 'summary' || progress ? (
                  <div className={progress ? 'bot-query-results bot-summary' : 'bot-summary'}>
                    <header>
                      {progress ? (
                        <>
                          <b className="bot-text">{m.Body.split('\n')[0]}</b>
                          <small>来自项目记录 · 未发起新执行</small>
                        </>
                      ) : (
                        <>
                          <b>子 Agent 分析汇总</b>
                          <small>{m.Body.split('\n')[0]}</small>
                        </>
                      )}
                    </header>
                    {rows.slice(0, limited ? 6 : undefined).map((row, i) => {
                      const source = m.Sources?.[i]
                      return (
                        <div key={i} className="bot-receipt">
                          {source ? (
                            <>
                              <button
                                className="receipt-title"
                                title={
                                  source.Title +
                                  ' · 执行 ' +
                                  source.ExecutionID +
                                  ' · 结果 ' +
                                  source.ResultID
                                }
                                onClick={() => visit(source.SessionID)}
                              >
                                [{number(source)}]{' '}
                                {row.split('\n')[0]?.split(' · ').slice(0, -1).join(' · ') ||
                                  source.Title ||
                                  row.split('\n')[0]}{' '}
                                <ArrowUpRight size={13} />
                              </button>
                              {row.split('\n')[0]?.includes(' · ') && (
                                <small>{row.split('\n')[0]?.split(' · ').at(-1)}</small>
                              )}
                            </>
                          ) : (
                            <span>{row.split('\n')[0]}</span>
                          )}
                          {row.includes('\n') && (
                            <div className="bot-excerpt">
                              <BotReply
                                visit={(path) => link(m, path, 'receipt', i)}
                                text={row.split('\n').slice(1).join('\n')}
                              />
                            </div>
                          )}
                        </div>
                      )
                    })}
                    {m.Findings?.length ? (
                      <section className="bot-insight">
                        <b>主控总结</b>
                        {m.Findings.map((f, i) => (
                          <div className="bot-finding" key={i}>
                            <strong className="finding-kind" data-kind={f.Kind}>
                              {
                                (
                                  {
                                    met: '已达成',
                                    noted: '达成有提醒',
                                    missing: '仍需补充',
                                    decision: '需要决定',
                                    fact: '事实',
                                    inference: '推断',
                                    gap: '验证缺口',
                                    next: '建议',
                                  } as Record<string, string>
                                )[f.Kind]
                              }
                            </strong>
                            <div className="finding-body">
                              <BotReply
                                visit={(path) => link(m, path, 'finding', i)}
                                text={f.Text}
                                citations={
                                  f.Refs.length ? (
                                    <span className="finding-sources">
                                      {Array.from(
                                        new Map(f.Refs.map((r) => [sourceKey(r), r])),
                                      ).map(([key, r]) => {
                                        const hint =
                                          r.Title +
                                          ' · 执行 ' +
                                          r.ExecutionID +
                                          ' · 结果 ' +
                                          r.ResultID
                                        return (
                                          <button
                                            key={key}
                                            aria-label={'来源 ' + number(r) + ' · ' + hint}
                                            onClick={() => visit(r.SessionID)}
                                          >
                                            [{number(r)}]
                                            <span className="source-hint" role="tooltip">
                                              {hint}
                                            </span>
                                          </button>
                                        )
                                      })}
                                    </span>
                                  ) : undefined
                                }
                              />
                            </div>
                          </div>
                        ))}
                      </section>
                    ) : m.ReportState === 'review' ? (
                      <small>复核待完成，执行回执已保留</small>
                    ) : ['pending', 'ready', 'started'].includes(m.ReportState || '') ? (
                      <small>主控正在核对回执…</small>
                    ) : null}
                    {limited && rows.length > 6 && (
                      <button className="guide" onClick={() => expand([...expanded, m.ID])}>
                        再看 {rows.length - 6} 项
                      </button>
                    )}
                  </div>
                ) : (
                  <div className={streaming ? 'bot-text bot-stream' : 'bot-text'}>
                    {discussion ? (
                      <BotReply
                        text={m.Body}
                        streaming={streaming}
                        visit={streaming ? undefined : (path) => link(m, path)}
                      />
                    ) : m.Kind === 'query' ? (
                      linkedText(m.Body, (path) => link(m, path))
                    ) : (
                      m.Body
                    )}
                  </div>
                )}
                {m.Kind === 'clarify' && before && m === visible.at(-1) && (
                  <div className="bot-candidates">
                    {candidates.map(({ b, t }) => (
                      <button key={b.ID + t.ID} onClick={() => follow(b, t, before.Body)}>
                        {t.Title}
                        <small>
                          {t.Sources.map((n) => b.Sources[n - 1]?.match(/\d{4,}/)?.[0])
                            .filter(Boolean)
                            .join('、')}
                        </small>
                      </button>
                    ))}
                  </div>
                )}
                {m.Kind === 'proposal' && !dismissed.includes(m.ID) && (
                  <div className="review-actions">
                    <button onClick={() => dismiss([...dismissed, m.ID])}>暂不处理</button>
                    <button
                      onClick={() =>
                        propose('请另拟分工方案：' + m.Body.split('\n').slice(1).join('\n'))
                      }
                    >
                      另拟方案
                    </button>
                  </div>
                )}
                {action &&
                  m.Kind === 'summary' &&
                  action.ID === batchID &&
                  m === visible.filter((x) => x.Ref === batchID && x.Kind === 'summary').at(-1) && (
                    <BotChanges key={'edit:' + action.ID + ':' + action.Revision} batch={action} />
                  )}
                {action && (
                  <button className="guide" onClick={() => open(action.ID)}>
                    查看相关任务
                  </button>
                )}
              </div>
            )}
            {m === anchor && children}
          </Fragment>
        )
      })}
      {!anchor && children}
    </>
  )
}
