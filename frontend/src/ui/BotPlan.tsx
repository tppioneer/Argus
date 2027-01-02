import { useDirectory } from '../client/directory.js'
import { useBotPort } from './BotPort.js'
import { BotChanges, TaskOutcome } from './BotChanges.js'
import { IntegrationPanel, TestResults } from './Verification.js'
import { Branches } from './GitDelivery.js'
import { useState, useEffect, useLayoutEffect } from 'react'
import { LiveReply } from './LiveReply.js'
import { type Batch, type BotTask } from '../client/projectBots.js'
import { Dialog } from './Controls.js'
import { Dropdown } from './Dropdown.js'
type DeliveryDefaults = {
  Method: string
  Target: string
  Sync: boolean
  Pattern: string
  Revision: number
}
export type PlanSelection = {
  batch: string
  version: number
  workers: Record<string, string>
  deferred: string[]
}
export function BotPlan({
  selection,
  batch: b,
  hasSummary,
  candidates,
  sessions,
  control,
  visit,
  root,
  approve,
  busy,
}: {
  selection: { current: PlanSelection | null }
  control: (action: string, text?: string, task?: string) => Promise<boolean>
  visit: (id: string) => void
  sessions: import('../client/live.js').LiveSession[]
  hasSummary: boolean
  batch: Batch
  candidates: string[]
  root: string
  approve: (
    mode: string,
    target: string,
    scope: string,
    workers: Record<string, string>,
    deferred: string[],
    start: boolean,
    sync?: boolean,
    pattern?: string,
  ) => Promise<boolean>
  busy: boolean
}) {
  const host = useBotPort()
  const [review, open] = useState(false)
  const items = b.Tasks ?? []
  const [workers, choose] = useState<Record<string, string>>({})
  const primary = b.Worker || 'codex'
  const { supports, labels: programNames } = useDirectory()
  const choices = [...new Set(candidates)].map((value) => ({
    value,
    label: programNames[value] || value,
  }))
  const selected = (t: (typeof items)[number]) => workers[t.ID] || t.Agent || primary
  const readOnly = (task: (typeof items)[number]) =>
    !supports(selected(task), 'changes') &&
    !(b.Contract === 1 && supports(selected(task), 'contractChanges'))
  const current = b.Contract === 1
  const defaultMode = 'read'
  const [postponed, postpone] = useState<string[]>([])
  useLayoutEffect(() => {
    selection.current =
      b.State === 'review'
        ? { batch: b.ID, version: b.Version, workers, deferred: postponed }
        : null
    return () => {
      selection.current = null
    }
  }, [selection, b.State, b.ID, b.Version, workers, postponed])
  const [adjusting, adjust] = useState(false)
  const active = items.filter((t) => !postponed.includes(t.ID))
  const count = active.length
  const onlyRead = active.every(readOnly)
  const blocked = active.some(
    (t) =>
      !readOnly(t) &&
      t.Depends?.some((n) => {
        const dep = items[n - 1]
        return dep && readOnly(dep)
      }),
  )
  const [limit, setMode] = useState(defaultMode)
  const mode = onlyRead ? 'read' : limit
  const byId = new Map(sessions.map((s) => [s.ID, s]))
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  const [scope, setScope] = useState<{
    Remote: string
    Root: string
    Head: string
    Token: string
  }>()
  const [scopeError, setScopeError] = useState('')
  const remote = mode === 'push' || mode === 'mr'
  const automatic = remote || mode === 'commit'
  const [defaults, setDefaults] = useState<DeliveryDefaults>()
  const [sync, setSync] = useState(false)
  const [pattern, setPattern] = useState('')
  function applyDefaults(values: DeliveryDefaults) {
    setMode(values.Method)
    edit(values.Target)
    setSync(values.Sync)
    setPattern(values.Pattern)
  }
  async function remember() {
    try {
      const values = await host<DeliveryDefaults>(
        'SaveBotDeliveryDefaults',
        b.ProjectID,
        defaults?.Revision ?? 0,
        {
          Method: mode,
          Target: target,
          Sync: sync,
          Pattern: pattern || 'fix/argus-{task-id}',
        },
      )
      setDefaults(values)
      setScopeError('仅保存为本项目建议，未执行交付。')
    } catch (e) {
      setScopeError(String(e))
    }
  }
  function branchName(t: (typeof items)[number]) {
    return pattern ? pattern.replace('{task-id}', t.ID.slice(0, 12).toLowerCase()) : t.Branch
  }
  async function reviewScope() {
    setPattern('')
    setSync(false)
    setDefaults(undefined)
    setScopeError('')
    setMode(defaultMode)
    edit('')
    setScope(undefined)
    setScopeError('')
    open(true)
    try {
      if (b.Contract === 1)
        setDefaults(await host<DeliveryDefaults>('GetBotDeliveryDefaults', b.ProjectID))
      setScope(
        await host<{ Remote: string; Root: string; Head: string; Token: string }>(
          'PlanDelivery',
          b.ID,
          b.Revision,
        ),
      )
    } catch (e) {
      setScopeError(String(e))
    }
  }
  const [target, edit] = useState('')
  const [showResults, show] = useState(false)
  const emptyPreview = { stamp: '', value: '', revision: 0 }
  const [preview, display] = useState(emptyPreview)
  const [failure, fail] = useState('')
  const [refresh, reload] = useState(0)
  const [note, report] = useState('')
  const [saving, save] = useState(false)
  const compact = !!b.Authorization && ['running', 'paused'].includes(b.State)
  const [fold, toggle] = useState(compact)
  useEffect(() => toggle(compact), [compact, b.ID])
  const stamp = [b.ID, b.Revision, ...items.map((t) => byId.get(t.SessionID)?.Seq)].join(':')
  useEffect(() => {
    if (!showResults || saving) return
    fail('')
    let active = true
    host<string>('BatchReport', b.ID, b.Revision, false)
      .then((value) => {
        if (active) {
          display({ stamp, value, revision: b.Revision })
        }
      })
      .catch((e) => {
        if (active) fail(String(e))
      })
    return () => {
      active = false
    }
  }, [showResults, b.ID, b.Revision, stamp, refresh, saving])
  async function exportResults() {
    save(true)
    try {
      const value = await host<string>('SaveBatchPreview', b.ID, b.Revision, preview.value)
      report(value ? '已导出修订 ' + preview.revision + ' · ' + value : '')
    } catch (e) {
      report(String(e))
    } finally {
      save(false)
    }
  }
  const pendingAnalysis = items.filter((t) => t.State === 'needs_review').length
  const labels: Record<string, string> = {
    deferred: '暂缓',
    cancelled: '已取消',
    checking: '待核实',
    unavailable: '等待执行者',
    scope: '待确认范围',
    ready: '已授权 · 待派发',
    analyzed: '已分析',
    needs_review: '分析待核对',
    running: '执行中',
    interrupted: '已中断',
    unconfirmed: '原生队列待核实',
    scoped: '相关通过 · 待集成',
    verified: '已验证',
    candidate: '待确认',
    decision: '等待决定',
  }

  const single = items[0],
    q = single?.Once
  if (b.State === 'review' && q && single)
    return (
      <section className="work-card exec-once">
        <header>
          <div>
            <strong>{single.Title}</strong>
            <small>仅分析 · 本次任务</small>
          </div>
          <em>待确认</em>
        </header>
        <p>
          本次执行　{programNames[primary] || primary}　→　{programNames[q.Agent] || q.Agent}
        </p>
        <p>{q.Quote}</p>
        <small>
          按接收方的模型设置分配。仅提供本单材料和项目只读权限。不会更改 Bot 的默认执行配置。
        </small>
        <footer>
          仅本任务生效
          <button disabled={busy} onClick={() => approve('read', '', '', {}, [], true)}>
            仍用 {programNames[primary] || primary}
          </button>
          <button
            className="primary"
            disabled={busy}
            onClick={() => approve('read', '', '', { [single.ID]: q.Agent }, [], true)}
          >
            本次使用 {programNames[q.Agent] || q.Agent}
          </button>
        </footer>
      </section>
    )
  return (
    <section className="bot-plan" data-compact={compact && fold}>
      {!(compact && fold) && (
        <>
          <header>
            <b>
              {b.Authorization
                ? items.length === 1 && items[0]?.State === 'unavailable'
                  ? '等待指定执行者'
                  : b.State === 'running'
                    ? '已委派 ' +
                      items.filter((t) => !!t.SessionID).length +
                      (b.Mode === 'read' ? ' 项分析' : ' 项任务')
                    : '委派记录'
                : '建议分工'}
            </b>
            <h2>
              {b.Sources.length} 条来源 ·{' '}
              {b.State === 'planning'
                ? '正在核对上下文'
                : b.State === 'incomplete'
                  ? '未取得完整计划，请补充要求'
                  : items.length + ' 项任务'}
            </h2>
          </header>
          <p>
            方案 v{b.Version}　
            {b.State === 'review'
              ? '尚未派发'
              : b.State === 'approved'
                ? '本版已确认'
                : b.RevisionNote}
          </p>
          {b.State === 'planning' && (
            <div role="status" className="bot-stream">
              {b.Preview?.length ? '正在拟定分工 · ' + b.Preview.join('、') : '正在整理任务'}
            </div>
          )}
          {b.State === 'review' && <p>可以直接告诉我按当前选择开始只读分析。</p>}
          {b.Authorization && (
            <div className="delegate-overview">
              <span>
                {new Set(items.map(selected)).size > 1 ? '多 Agent' : programNames[primary]} ·{' '}
                {b.Mode === 'read' ? '仅分析' : '按任务授权'}
              </span>
              <span>
                执行中 {b.Active || 0} · 已分析 {items.filter((t) => t.State === 'analyzed').length}{' '}
                · 暂缓 {items.filter((t) => t.State === 'deferred').length}
                {pendingAnalysis > 0 && ' · 分析待核对 ' + pendingAnalysis}
              </span>
            </div>
          )}
        </>
      )}
      <IntegrationPanel
        key={b.ID + ':' + b.Revision}
        b={b}
        byId={byId}
        busy={busy}
        control={control}
        root={root}
      />
      {b.State === 'running' && (
        <small className="bot-waiting">任务在后台执行，等待期间可以继续聊天或追加任务。</small>
      )}
      {b.Notice && <p role="alert">{b.Notice}</p>}
      {b.Authorization && (
        <div className="review-actions">
          {b.State === 'approved' &&
            b.Mode === 'read' &&
            items.some((t) => t.State === 'ready') && (
              <button disabled={busy} onClick={() => control('group')}>
                分组核对后分析
              </button>
            )}
          <button onClick={() => toggle(!fold)}>{fold ? '展开任务' : '折叠任务'}</button>
          <button onClick={() => show(true)}>查看全部结果</button>
          {b.State === 'cancelled' ? (
            <b>已取消委派</b>
          ) : b.State === 'done' ? (
            <b>
              {pendingAnalysis
                ? '回执已收齐，分析待核对'
                : items.some((t) => t.State === 'scoped')
                  ? '等待集成验证'
                  : items.some((t) => t.State === 'verified')
                    ? '已收齐执行结果'
                    : '已完成分析'}
            </b>
          ) : (
            <button
              className="primary"
              disabled={busy}
              onClick={() => control(b.State === 'running' ? 'pause' : 'start')}
            >
              {b.State === 'running' ? '暂停派发' : b.State === 'paused' ? '继续派发' : '开始分析'}
            </button>
          )}
        </div>
      )}
      {!hasSummary && <BotChanges key={'modify:' + b.ID + ':' + b.Revision} batch={b} />}
      <Branches batch={b} sessions={sessions} />
      {showResults && (
        <Dialog
          busy={saving}
          title="results.md"
          close={() => {
            show(false)
            display(emptyPreview)
            fail('')
            report('')
          }}
        >
          <pre className="bot-export">{preview.value}</pre>
          <small aria-live="polite">
            {failure ? (
              <>
                预览未同步 · {failure}{' '}
                <button className="guide" onClick={() => reload((x) => x + 1)}>
                  重新读取
                </button>
              </>
            ) : saving ? (
              '正在另存修订 ' + preview.revision
            ) : stamp === preview.stamp ? (
              '将保存当前预览 · 批次修订 ' + preview.revision
            ) : (
              '正在同步最新结果…'
            )}
          </small>
          <p>{note}</p>
          <button
            className="primary"
            disabled={saving || !!failure || stamp !== preview.stamp}
            onClick={exportResults}
          >
            另存为
          </button>
        </Dialog>
      )}
      <details>
        <summary>原始输入</summary>
        {b.Sources.map((v, i) => (
          <p key={i}>
            {i + 1}　{v}
          </p>
        ))}
      </details>
      {!fold &&
        b.State !== 'planning' &&
        items.map((task) => (
          <details
            className="bot-task"
            data-state={postponed.includes(task.ID) ? 'deferred' : task.State}
            key={task.ID}
            onToggle={(event) => {
              if (event.target !== event.currentTarget) return
              const open = event.currentTarget.open
              setExpanded((old) => ({ ...old, [task.ID]: open }))
            }}
            open={task.State === 'unavailable' || !!task.QueuePosition || undefined}
          >
            <summary>
              {adjusting && b.State === 'review' && (
                <input
                  type="checkbox"
                  aria-label={'选择' + task.Title}
                  checked={!postponed.includes(task.ID)}
                  onChange={(e) =>
                    postpone(
                      e.target.checked
                        ? postponed.filter((id) => id !== task.ID)
                        : [...postponed, task.ID],
                    )
                  }
                />
              )}
              {postponed.includes(task.ID) ? '暂缓 · ' : ''}
              {task.Title}　
              <small>
                {task.Sources.map((n) => b.Sources[n - 1]?.match(/#?\d{4,}/)?.[0])
                  .filter(Boolean)
                  .join('、')}
              </small>
              <span className="bot-worker">{programNames[selected(task)]} </span>
              {b.Authorization && (
                <small>
                  {task.Depends?.length ? '依赖 ' + task.Depends.join('、') : '独立'} ·{' '}
                  {task.State === 'verified' && task.ScopeCount < task.Sources.length
                    ? task.ScopeCount +
                      ' 条已验证 · ' +
                      (task.Sources.length - task.ScopeCount) +
                      ' 条待核对'
                    : task.Sources.length +
                      ' 条 · ' +
                      (task.Review?.Pending === 'observe'
                        ? '正在核实执行结果'
                        : task.Review?.Pending === 'git'
                          ? '正在交付'
                          : task.Stage || labels[task.State] || task.State)}
                </small>
              )}
            </summary>
            {current && task.Review?.Result && task.Review.Result === task.ResultID && (
              <TaskOutcome task={task} />
            )}
            {task.QueuePosition && <p>等待空闲名额 · 排队第 {task.QueuePosition} 位</p>}
            {task.State === 'unavailable' && (
              <p>指定的 {programNames[task.Agent]} 暂不可用，恢复后自动委派。主控不会接管。</p>
            )}
            {(task.State === 'unavailable' || !!task.QueuePosition) && (
              <div className="review-actions">
                {task.State === 'unavailable' && (
                  <Dropdown
                    label="改选执行者"
                    heading="仅分析 · 改选执行者"
                    value={task.Agent}
                    options={choices}
                    busy={busy}
                    select={(v) => void control('replace', v, task.ID)}
                  />
                )}
                <button disabled={busy} onClick={() => control('cancel', '', task.ID)}>
                  取消委派
                </button>
              </div>
            )}
            {task.Follows?.map((m) => (
              <p key={m.ID}>
                同范围补充 ·{' '}
                {m.State === 'delivered'
                  ? '已送达原会话'
                  : m.State === 'pendingDelivery'
                    ? '待确认送达'
                    : '已关联 · 待送达'}{' '}
                · {m.SessionID.slice(0, 10)}
              </p>
            ))}
            {task.SessionID && (
              <dl className="delegate-binding">
                <dt>执行者</dt>
                <dd>{programNames[task.Agent]} · 独立子会话</dd>
                <dt>任务</dt>
                <dd>{task.ID}</dd>
                <dt>执行</dt>
                <dd>{task.ExecutionID}</dd>
                <dt>子会话</dt>
                <dd>{task.SessionID}</dd>
                <dt>回执</dt>
                <dd>{task.ResultID || '待核实'}</dd>
                <dt>授权</dt>
                <dd>
                  {task.Mode === 'read' ? '仅分析' : task.Mode} ·{' '}
                  {task.Attempt?.slice(0, 12) || '历史记录'}
                </dd>
              </dl>
            )}
            <p>
              {task.Mandate && (
                <strong>
                  {
                    {
                      analyze: '只读分析',
                      local: '本地修改与验证',
                      commit: '本地提交',
                      push: '推送分支',
                      review: '创建 MR',
                    }[task.Mandate.Outcome]
                  }
                  {task.Mandate.Target && ' → ' + task.Mandate.Target} ·
                </strong>
              )}{' '}
              {programNames[selected(task)]} {byId.get(task.SessionID)?.Model} · {task.Reason}
            </p>
            <p>
              {task.Lease?.State === 'released'
                ? task.Branch + ' · 工作树已回收'
                : task.Lease?.State === 'preparing'
                  ? task.Branch + ' · 正在准备工作树'
                  : task.Workspace
                    ? task.Branch + ' · ' + task.Workspace
                    : task.Mode === 'read'
                      ? '仅分析'
                      : task.Branch + ' · 批准后创建工作树'}
            </p>
            {task.Previous?.map((s, k) => (
              <button className="guide" key={s} onClick={() => visit(s)}>
                查看第 {k + 1} 次执行
              </button>
            ))}
            {task.State === 'interrupted' && task.Handoff?.Stage !== 'review' && (
              <button
                className="guide"
                disabled={busy}
                onClick={() => control('retry', '', task.ID)}
              >
                重试 · 回到队尾
              </button>
            )}
            {task.State === 'verified' && (
              <p>
                修订 {task.ScopeRevision} · 测试与交付回执仅覆盖已验证的 {task.ScopeCount} 条来源
              </p>
            )}
            {task.State === 'verified' &&
              task.ScopeCount < task.Sources.length &&
              (task.ReviewedUntil < task.Sources.length ? (
                <button
                  className="guide"
                  disabled={busy}
                  onClick={() => control('supplement', '', task.ID)}
                >
                  确认新建补充分析 · 仅只读
                </button>
              ) : (
                <p>补充内容已单独派发，分析结果不代替验证。</p>
              ))}

            {task.SessionID && (
              <button className="guide" onClick={() => visit(task.SessionID)}>
                打开来源会话
              </button>
            )}
            <TestResults
              change={byId
                .get(task.SessionID)
                ?.Changes?.slice()
                .reverse()
                .find((x) => x.ExecutionID === task.ExecutionID)}
            />
            <dl className="source-checks">
              {task.Sources.map((n, j) => (
                <div key={n}>
                  <dt>
                    来源 {n} · {b.Sources[n - 1]}
                  </dt>
                  <dd>
                    {task.State === 'verified' && (
                      <strong>{j < task.ScopeCount ? '已验证' : '待核对'} · </strong>
                    )}
                    {task.Checks[j]}
                  </dd>
                </div>
              ))}
            </dl>
            {(!!task.Evidence?.length || task.Review?.Native) && (
              <details>
                <summary>
                  执行证据 · {task.Evidence?.length ?? 0} 条
                  {task.Review && ` · v${task.Review.Version}`}
                  {task.Review?.Pending === 'observe'
                    ? ' · 正在核实执行结果'
                    : task.Review?.Pending === 'git'
                      ? ' · 正在交付'
                      : ''}
                </summary>
                {task.Review && (
                  <>
                    {task.Review.Native && (
                      <p>
                        {task.Review.Effective} · {task.Review.MCP} · {task.Review.EvidenceSource}
                      </p>
                    )}
                    {!!task.Review.Attempts?.length && (
                      <p>自动补验 {task.Review.Attempts.length} 次</p>
                    )}
                    {!!task.Review.Note && <p>{task.Review.Note}</p>}
                    {!!task.Review.Commit && (
                      <p>
                        提交 {task.Review.Commit.slice(0, 12)}{' '}
                        {task.Review.Push &&
                          ' · origin/' + (task.Review.Native ? task.Branch : task.Review.Push)}{' '}
                        {task.Review.MR}
                      </p>
                    )}
                  </>
                )}
                {task.Evidence?.map((fact, i) => (
                  <p key={i}>
                    {(
                      {
                        native_check: '原生验证',
                        native_edit: '文件修改',
                        native_change: '工作树差异',
                      } as Record<string, string>
                    )[fact.Tool] || '历史记录'}{' '}
                    · {fact.Path || fact.Check || '项目检索'}
                    {fact.Tool === 'native_check' &&
                      (fact.Exit < 0 ? ' · 未执行' : ' · 退出码 ' + fact.Exit)}
                  </p>
                ))}
              </details>
            )}
            {expanded[task.ID] && (
              <TaskReply
                key={task.SessionID + '/' + task.ExecutionID}
                task={task}
                session={byId.get(task.SessionID)}
                visit={visit}
              />
            )}
            {task.Question && (
              <p>
                {task.Question} · {task.Rule?.Answers?.rule ?? '待决定'}
              </p>
            )}
          </details>
        ))}
      {b.State === 'review' && (
        <div className="review-actions">
          <small>
            仅分析 · {postponed.length ? '暂缓 ' + postponed.length + ' 项' : '逐项保留验收点'}
          </small>
          <button onClick={() => adjust(!adjusting)}>{adjusting ? '完成调整' : '调整分工'}</button>
          <button disabled={!count} onClick={reviewScope}>
            核对授权
          </button>
          <button
            className="primary"
            disabled={busy || !count}
            onClick={() => approve('read', '', '', workers, postponed, true)}
          >
            派发 {count} 项分析
          </button>
        </div>
      )}
      {review && b.State === 'review' && (
        <Dialog title={'确认方案 v' + b.Version} close={() => open(false)} busy={busy}>
          <div className="bot-form delivery-approval">
            <div>
              <b>项目仓库</b>　{scope?.Root || root}
              {scope?.Head && <small>基线 · {scope.Head.slice(0, 12)}</small>}
            </div>
            {!!defaults?.Revision && (
              <button className="guide" onClick={() => applyDefaults(defaults)}>
                使用项目建议{defaults.Target && ' · ' + defaults.Target}
              </button>
            )}
            {current ? (
              <div className="bt-outcome">
                <div className="bt-goals" role="group" aria-label="本次目标">
                  <button aria-pressed={mode === 'read'} onClick={() => setMode('read')}>
                    只分析
                  </button>
                  <button
                    aria-pressed={mode !== 'read'}
                    disabled={onlyRead}
                    onClick={() => setMode('verify')}
                  >
                    修复并验证
                  </button>
                </div>
                {mode !== 'read' && (
                  <div className="bt-target">
                    <span>验证通过后</span>
                    <Dropdown
                      label="交付去向"
                      heading="验证通过后"
                      busy={busy}
                      value={mode}
                      options={[
                        { label: '保留在工作树', value: 'verify' },
                        { label: '本地提交', value: 'commit' },
                        { label: '推送同名分支', value: 'push' },
                        { label: '创建 MR', value: 'mr' },
                      ]}
                      select={setMode}
                      placement="below"
                    />
                  </div>
                )}
              </div>
            ) : (
              <Dropdown
                label="操作上限"
                heading="本批次权限"
                busy={busy}
                value={mode}
                options={
                  onlyRead
                    ? [{ label: '仅分析', value: 'read' }]
                    : [
                        { label: '仅分析', value: 'read' },
                        { label: '修改与测试', value: 'verify' },
                        { label: '自动仅提交', value: 'commit' },
                        { label: '自动推送同名分支', value: 'push' },
                        { label: '自动交付至 MR', value: 'mr' },
                      ]
                }
                select={setMode}
                placement="below"
              />
            )}
            {b.Contract === 1 && (
              <small>
                {mode === 'read'
                  ? '只读读仓需要原生权限支持。仅分析材料时使用提供的内容。'
                  : '子 Agent 各用独立工作树，自行修改、验证并按授权范围交付。'}
              </small>
            )}
            {automatic && (
              <div>
                {remote && (
                  <p className="delivery-origin">
                    origin · {scope?.Remote || '请先配置唯一推送地址'}
                  </p>
                )}
                {scopeError ||
                  (scope && !scope.Head
                    ? '请先建立本地 Git 基线'
                    : mode === 'commit'
                      ? '验证通过后仅在本地提交。'
                      : mode === 'push'
                        ? '验证通过后提交，分别推送至 origin 同名分支。'
                        : '验证通过后提交并推送至同名分支，再创建 MR，等待人工合并。')}
              </div>
            )}
            {mode === 'mr' && (
              <label>
                MR 合入目标 · origin /
                <input
                  aria-label="目标分支"
                  value={target}
                  onChange={(e) => edit(e.target.value.trim())}
                />
              </label>
            )}
            {b.Contract === 1 && (
              <>
                {mode !== 'read' && (
                  <details className="bt-branch">
                    <summary>分支命名 · {pattern || '使用任务分支'}</summary>
                    <input
                      aria-label="任务分支模板"
                      placeholder="fix/argus-{task-id}"
                      value={pattern}
                      onChange={(e) => setPattern(e.target.value)}
                    />
                  </details>
                )}
                {mode === 'mr' && (
                  <label className="bt-sync">
                    <input
                      type="checkbox"
                      checked={sync}
                      onChange={(e) => setSync(e.target.checked)}
                    />{' '}
                    交付前同步目标分支并复测
                  </label>
                )}
                <button className="guide" disabled={busy} onClick={() => void remember()}>
                  保存为项目建议 · 仅预填
                </button>
                {scopeError && <small role="status">{scopeError}</small>}
              </>
            )}
            <div className="delivery-sources">
              <b>授权范围 · {count} 项任务</b>
              {active.map((t) => (
                <section key={t.ID} className="task-executor">
                  {choices.length > 1 ? (
                    <Dropdown
                      label={'执行者 · ' + t.Title}
                      heading="本项执行者"
                      busy={busy}
                      value={selected(t)}
                      options={choices}
                      placement="below"
                      select={(value) => {
                        const update = { ...workers, [t.ID]: value }
                        choose(update)
                        if (automatic) setMode('read')
                      }}
                    />
                  ) : (
                    <b>{programNames[selected(t)]}</b>
                  )}
                  <p>
                    {t.Title} · {t.Sources.map((n) => b.Sources[n - 1]).join('、')}{' '}
                    {mode === 'read' || readOnly(t) ? (
                      <small>仅分析 · 不交付</small>
                    ) : (
                      <code>
                        {branchName(t)}
                        {remote && ' → origin/' + branchName(t)}
                        {mode === 'mr' && target && ' → ' + target}
                      </code>
                    )}
                  </p>
                </section>
              ))}
            </div>
          </div>
          <div className="bt-confirm">
            <small>
              {blocked && mode !== 'read' && (
                <strong role="alert">
                  依赖任务只能分析，请改选可验证的执行者或将本批次设为仅分析。
                </strong>
              )}
              仅适用于本版所列任务。写入、测试与交付还需核对实际目录、变更及可用能力。新增任务不继承。
            </small>
            <div className="review-actions">
              <button disabled={busy} onClick={() => open(false)}>
                取消
              </button>
              <button
                className="primary"
                disabled={
                  busy ||
                  (blocked && mode !== 'read') ||
                  (automatic && !scope?.Head) ||
                  (remote && !scope?.Remote) ||
                  (mode === 'mr' && !target)
                }
                onClick={async () => {
                  if (
                    await approve(
                      mode,
                      target,
                      scope?.Token ?? '',
                      workers,
                      postponed,
                      current,
                      mode === 'mr' && sync,
                      pattern,
                    )
                  )
                    open(false)
                  else setScopeError('未确认，请关闭后重新核对当前版本和交付目标。')
                }}
              >
                {current ? `确认并派发 ${count} 项` : '确认本版'}
              </button>
            </div>
          </div>
        </Dialog>
      )}
    </section>
  )
}

// Collapsing the task releases its Markdown subtree and the fetched answer.
function TaskReply({
  task,
  session,
  visit,
}: {
  task: BotTask
  session?: import('../client/live.js').LiveSession
  visit: (id: string) => void
}) {
  const host = useBotPort()
  const [answer, setAnswer] = useState<string>()
  const { SessionID, ExecutionID, State } = task
  const fetchReply = State === 'analyzed' && !!session?.SummaryOnly && !!ExecutionID
  useEffect(() => {
    if (!fetchReply) return
    let active = true
    host<string>('WorkspaceReply', SessionID, ExecutionID)
      .then((text) => {
        if (active) setAnswer(text)
      })
      .catch(() => {
        if (active) setAnswer('')
      })
    return () => {
      active = false
    }
  }, [host, SessionID, ExecutionID, fetchReply])
  if (fetchReply && answer === undefined) return <small role="status">正在读取回复…</small>
  let text = (fetchReply && answer) || task.Summary
  if (State === 'analyzed' && session?.Messages) {
    for (let i = session.Messages.length - 1; i >= 0; i--) {
      const m = session.Messages[i]!
      if (m.ExecutionID === ExecutionID && m.Role === 'assistant' && m.State === 'complete') {
        text = m.Text
        break
      }
    }
  }
  return text ? <LiveReply text={text} visit={() => visit(SessionID)} /> : null
}
