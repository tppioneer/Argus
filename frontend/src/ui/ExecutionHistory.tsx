import { useState, useEffect } from 'react'
import {
  executionHistory,
  compareFile,
  type ExecutionRecord,
  type LiveSession,
} from '../client/live.js'
import { TestResults } from './Verification.js'
import { Dialog } from './Controls.js'

const status: Record<string, string> = {
  queued: '排队中',
  connecting: '正在连接',
  starting: '准备执行',
  running: '执行中',
  waiting_input: '等待答复',
  waiting_plan: '等待确认',
  waiting_command: '等待授权',
  applying: '写入中',
  testing: '验证中',
  stopping: '正在停止',
  completed: '对话完成',
  failed: '执行失败',
  interrupted: '已中断',
  removed: '已移除',
  promoted: '已转为引导',
  rejected: '已拒绝',
  skipped: '未验证',
  scoped: '相关通过 · 单项全量有基线失败',
  verified: '验证通过',
  stopped: '已停止',
  not_applied: '未修改',
  unverified: '待核对',
  disconnected: '连接中断 · 结果待核对',
  question: '问题',
  plan: '方案',
  command: '命令',
  approved: '已允许',
  pending: '待确认',
  delivered: '已送达',
  submitted: '已提交',
  superseded: '已调整',
  expired: '已失效',
}

export function ExecutionHistory({ session, close }: { session: LiveSession; close: () => void }) {
  const [records, setRecords] = useState<ExecutionRecord[]>()
  const [error, report] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let active = true
    executionHistory(session.ID)
      .then((rows) => {
        if (active) setRecords(rows)
      })
      .catch(() => {
        if (active) report('暂时无法读取执行记录')
      })
    return () => {
      active = false
    }
  }, [session.ID, session.Seq])
  async function compare(id: string) {
    setBusy(true)
    report('')
    try {
      const note = await compareFile(session.ID, id)
      setRecords((rows) =>
        rows?.map((row) => (row.ExecutionID === id ? { ...row, Reconciliation: note } : row)),
      )
    } catch {
      report('无法核对，请检查原目录、分支和文件。')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog title="执行记录" close={close}>
      <div className="execution-records">
        {error && <p role="alert">{error}</p>}
        {[
          ...(session.Ship ? [session.Ship] : []),
          ...(session.Deliveries ?? []).slice().reverse(),
        ].map((r, i) => (
          <details key={'delivery' + i}>
            <summary>交付记录 · {r.Commit?.slice(0, 12) || r.Stage}</summary>
            <p>
              {r.Note} {r.Plan?.Target}
            </p>
            <p>
              {r.Commit} {r.Push && ' · origin/' + r.Push} {r.MR}
            </p>
          </details>
        ))}
        {records?.length === 0 && <p>此会话还没有执行记录。</p>}
        {records?.map(
          (
            { ExecutionID: id, CommandID: command, State: state, Result: r, Reconciliation: note },
            i,
          ) => {
            const title =
              session.Messages?.find((m) => m.ID === command)?.Text ??
              session.Queue?.find((m) => m.ID === command)?.Text
            const x = session.Changes?.find((x) => x.CommandID === r?.ChangeID)
            const decisions = session.Decisions?.filter((d) => d.ExecutionID === id)
            return (
              <details key={id} open={i === 0}>
                <summary>
                  <strong>{status[state] ?? state}</strong>
                  <span>{title || '会话操作'}</span>
                </summary>
                {r && (
                  <p>
                    {new Date(r.FinishedAt).toLocaleString()} · {r.Agent} {r.Model} ·{' '}
                    {r.Turns?.length ?? 0} 轮
                  </p>
                )}
                {r?.Path && (
                  <p>
                    {r.Path} · v{r.Version} {r.Branch && ' · ' + r.Branch}{' '}
                    {r.Exit != null && ' · 退出码 ' + r.Exit}
                  </p>
                )}
                {!!decisions?.length && (
                  <p>
                    {decisions
                      .map((d) => status[d.Kind] + ' ' + (status[d.State] ?? d.State))
                      .join(' · ')}
                  </p>
                )}
                {x?.Tests ? (
                  <TestResults change={x} />
                ) : (
                  x?.Output && (
                    <pre>
                      {[x.Program, ...(x.Args ?? [])].join(' ')}
                      {'\n'}
                      {x.Output}
                    </pre>
                  )
                )}
                {x?.State === 'unverified' && x.After && (
                  <>
                    <button className="guide" disabled={busy} onClick={() => compare(id)}>
                      只读核对文件
                    </button>{' '}
                    {note && <p>{note} · 仅比对内容，不代表测试通过</p>}
                  </>
                )}
                <details className="record-source">
                  <summary>查看来源</summary>
                  <p>
                    执行 {id}
                    <br />
                    命令 {command}
                  </p>
                  {r ? (
                    <>
                      <p>
                        结果 {r.ResultID}
                        <br />
                        线程 {r.Thread || '未建立'}
                      </p>
                      {r.Turns?.map((turn) => (
                        <p key={turn}>轮次 {turn}</p>
                      ))}
                      {r.Requests?.map((request) => (
                        <p key={request}>决定 {request}</p>
                      ))}
                      {r.Base && (
                        <p>
                          原文 {r.Base}
                          <br />
                          方案 {r.Target || '未生成'}
                        </p>
                      )}
                      <p>关联消息 {r.Messages?.length ?? 0} 条</p>
                    </>
                  ) : (
                    <p>尚无独立结果回执</p>
                  )}
                </details>
              </details>
            )
          },
        )}
      </div>
    </Dialog>
  )
}
