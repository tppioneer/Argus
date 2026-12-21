import { Branches } from './GitDelivery.js'
import { useState } from 'react'
import { host, type Batch } from '../client/projectBots.js'
import { Dialog } from './Controls.js'
import { Dropdown } from './Dropdown.js'
export function BotPlan({
  batch: b,
  sessions,
  control,
  visit,
  root,
  approve,
  busy,
}: {
  control: (action: string, text?: string, task?: string) => Promise<boolean>
  visit: (id: string) => void
  sessions: import('../client/live.js').LiveSession[]
  batch: Batch
  root: string
  approve: (mode: string, target: string, scope: string) => Promise<boolean>
  busy: boolean
}) {
  const [review, open] = useState(false)
  const onlyRead = !!b.Worker && !['opencode-acp', 'dsh'].includes(b.Worker)
  const defaultMode = onlyRead ? 'read' : 'verify'
  const [mode, setMode] = useState(defaultMode)
  const [scope, setScope] = useState<{
    Remote: string
    Root: string
    Head: string
    Token: string
  }>()
  const [scopeError, setScopeError] = useState('')
  const remote = mode === 'push' || mode === 'mr'
  const automatic = remote || mode === 'commit'
  async function reviewScope() {
    setMode(defaultMode)
    edit('')
    setScope(undefined)
    setScopeError('')
    open(true)
    try {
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
  const [preview, display] = useState('')
  const [note, report] = useState('')
  const [fold, toggle] = useState(false)
  async function exportResults(save: boolean) {
    try {
      const value = await host<string>('BatchReport', b.ID, b.Revision, save)
      if (!save) display(value)
      else report(value ? '已导出 ' + value : '')
    } catch (e) {
      report(String(e))
    }
  }
  const labels: Record<string, string> = {
    scope: '待确认范围',
    ready: '已授权 · 待派发',
    analyzed: '已分析',
    running: '执行中',
    interrupted: '已中断',
    unconfirmed: '原生队列待核实',
    verified: '已验证',
    candidate: '待确认',
    decision: '等待决定',
  }
  const items = b.Tasks ?? []
  return (
    <section className="bot-plan">
      <h2>
        {b.Sources.length} 条来源 ·{' '}
        {b.State === 'planning'
          ? '正在核对上下文'
          : b.State === 'incomplete'
            ? '未取得完整计划，请补充要求'
            : items.length + ' 项任务'}
      </h2>
      <p>
        方案 v{b.Version}　
        {b.State === 'review' ? '尚未派发' : b.State === 'approved' ? '本版已确认' : b.RevisionNote}
      </p>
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
          <button onClick={() => exportResults(false)}>查看全部结果</button>
          {b.State === 'done' ? (
            <b>已完成分析</b>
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
      <Branches batch={b} sessions={sessions} />
      {preview && (
        <Dialog
          title="results.md"
          close={() => {
            display('')
            report('')
          }}
        >
          <pre className="bot-export">{preview}</pre>
          <p>{note}</p>
          <button className="primary" onClick={() => exportResults(true)}>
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
        items.map((task, i) => (
          <details className="bot-task" key={task.ID}>
            <summary>
              {i + 1}　{task.Title}　
              <small>
                {task.Depends?.length ? '依赖 ' + task.Depends.join('、') : '独立'} ·{' '}
                {task.State === 'verified' && task.ScopeCount < task.Sources.length
                  ? task.ScopeCount +
                    ' 条已验证 · ' +
                    (task.Sources.length - task.ScopeCount) +
                    ' 条待核对'
                  : task.Sources.length + ' 条 · ' + (labels[task.State] ?? task.State)}
              </small>
            </summary>
            <p>{task.Reason}</p>
            <p>
              {task.Workspace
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
            {task.State === 'interrupted' && (
              <button
                className="guide"
                disabled={busy}
                onClick={() => control('retry', '', task.ID)}
              >
                重试 · 回到队尾
              </button>
            )}
            {!onlyRead && task.State === 'analyzed' && task.Mode === 'read' && (
              <button
                className="guide"
                disabled={busy}
                onClick={() => control('verify', '', task.ID)}
              >
                允许本项修改与测试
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
            {task.Summary && <p>{task.Summary}</p>}
            {task.SessionID && (
              <button className="guide" onClick={() => visit(task.SessionID)}>
                打开来源会话
              </button>
            )}
            {task.Sources.map((n, j) => (
              <p key={n}>
                {task.State === 'verified' && (
                  <strong>{j < task.ScopeCount ? '已验证' : '待核对'} · </strong>
                )}
                <b>{b.Sources[n - 1]}</b>　{task.Checks[j]}
              </p>
            ))}
            {task.Question && (
              <p>
                {task.Question} · {task.Rule?.Answers?.rule ?? '待决定'}
              </p>
            )}
          </details>
        ))}
      {b.State === 'review' && (
        <div className="review-actions">
          <button className="primary" onClick={reviewScope}>
            核对授权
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
            <div className="delivery-sources">
              <b>授权范围 · {items.length} 项任务</b>
              {items.map((t) => (
                <p key={t.ID}>
                  {t.Title} · {t.Sources.map((n) => b.Sources[n - 1]).join('、')}{' '}
                  {mode !== 'read' && (
                    <code>
                      {t.Branch}
                      {remote && ' → origin/' + t.Branch}
                      {mode === 'mr' && target && ' → ' + target}
                    </code>
                  )}
                </p>
              ))}
            </div>
            <small>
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
                  (automatic && !scope?.Head) ||
                  (remote && !scope?.Remote) ||
                  (mode === 'mr' && !target)
                }
                onClick={async () => {
                  if (await approve(mode, target, scope?.Token ?? '')) open(false)
                  else setScopeError('未确认，请关闭后重新核对当前版本和交付目标。')
                }}
              >
                确认本版
              </button>
            </div>
          </div>
        </Dialog>
      )}
    </section>
  )
}
