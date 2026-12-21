import { sixInbox, type Controller } from './SixIssues'
import { remaining } from './sixPlan'
import { enterToSend } from '../../components/chat/enterToSend'
import { useState } from 'react'
import type { Batch, Session as Report } from './dispatch'
import type { OpenSession, PreviewFile, Respond, Dispatch } from './relayTypes'
import {
  LockKeyhole,
  ArrowLeft,
  ArrowUp,
  ArrowUpRight,
  CheckCircle2,
  ChevronRight,
  FileText,
  ShieldCheck,
  FastForward,
} from 'lucide-react'
import { names, projectName } from './relayLogic'
import { mayContinue } from './guardedRoutes'
import { nameOf, logo, Project, Flag, RouteBadge, Waiting, revision, Quiet } from './RelayFrame'
import { Worktree, Summary, Result, ProjectQuestion, Approve, InternalRestart } from './Reports'

export function Session({
  row,
  dispatch,
  goBack,
  group,
  botName,
}: {
  row: Report
  dispatch: Respond
  goBack: () => void
  group?: Batch
  botName: string
}) {
  const [adjusting, adjust] = useState(false)
  const [feedback, write] = useState('')

  const restricted = row.scope && row.phase !== 'project' && !mayContinue(row)
  const busy = ['analysis', 'fix'].includes(row.phase)
  const past = row.phase === 'done' || row.phase === 'fix'
  const reviewing = row.phase === 'review' || row.phase === 'ready'
  const declined = row.phase === 'declined'
  const canSend = !!feedback.trim() && !restricted && (reviewing || declined)
  const send = () => {
    if (!canSend) return
    dispatch({ type: 'revise', content: feedback })
    write('')
    adjust(false)
  }
  return (
    <>
      <div className="topbar bs-top rl-session-head">
        <button onClick={goBack} className="rl-back">
          <ArrowLeft size={17} />
          {group ? '返回 ' + botName : '我的 Bot'}
        </button>
        <i />
        <Project id={row.projectId} />
        <ChevronRight size={14} />
        <strong>{row.title}</strong>
        <div className="push" />
        <Quiet />
      </div>
      <section className="rl-session">
        <div className="rl-stream">
          <div className="rl-session-inner">
            <div className="rl-session-line">
              <span>独立会话</span>
              <code>{row.sessionId}</code>
              <i />
              <span>
                {row.kind === 'external'
                  ? '本地文档'
                  : row.kind === 'report' || !row.submitted
                    ? '本地分析'
                    : '按标题派发'}
              </span>
              <div className="push" />
              {(row.phase === 'review' || row.phase === 'ready') && (
                <span>方案 {revision(row)}</span>
              )}
              <RouteBadge row={row} />
              <Flag row={row} />
            </div>
            <div className="bs-user">
              {row.analysisOnly
                ? '只分析「' + row.title + '」的原因。'
                : row.origin?.path
                  ? '在内部会话中重新分析「' +
                    row.title +
                    '」，仅参考 ' +
                    nameOf(row.origin.path) +
                    '。'
                  : row.kind === 'external'
                    ? '请读取本地文档「' + row.path + '」，先核对方案。'
                    : '分析「' + row.title + '」，先给出修改方案，等我确认。'}
            </div>
            <div className="rl-speaker">
              {logo(row.worker, 22)}
              <strong>{row.worker}</strong>
              <span>{row.model}</span>
            </div>
            {row.phase === 'answered' ? (
              <div className="rl-findings">
                <div>
                  <b>分析结论</b>
                  <p>{row.cause}</p>
                </div>
              </div>
            ) : row.phase === 'blocked' ? (
              <InternalRestart action={dispatch} />
            ) : row.phase === 'project' ? (
              <ProjectQuestion boundProjectId={row.boundProjectId} action={dispatch} />
            ) : row.phase === 'queued' ? (
              <Waiting row={row} />
            ) : row.phase === 'analysis' ? (
              <p className="rl-process">
                <i className="spin" />
                {row.revision ? '根据补充意见调整方案…' : '只读分析中，正在核对相关代码…'}
              </p>
            ) : (
              <>
                <Summary row={row} />
                <Worktree row={row} />
              </>
            )}
            {row.history
              .filter((h) => h.type === 'feedback')
              .map((h, i) => (
                <div key={i} className="rl-revision">
                  补充要求　{h.text}
                </div>
              ))}
            {past && (
              <>
                <div className="rl-confirmed">
                  <CheckCircle2 size={16} />
                  已确认方案 {revision(row)}
                  <span>仅允许 {row.sessionId} 继续修改</span>
                </div>
                <div className="rl-speaker">
                  {logo(row.worker, 21)}
                  <strong>{row.worker}</strong>
                  <span>{row.model}</span>
                </div>
                {row.phase === 'done' ? (
                  <Result row={row} />
                ) : (
                  <p className="rl-process">
                    <i className="spin" />
                    正在按已确认的方案修改并验证…
                  </p>
                )}
              </>
            )}
          </div>
        </div>
        <div className="rl-session-bottom">
          {(row.phase === 'review' || row.phase === 'ready') && (
            <div className={'rl-approval' + (feedback.trim() ? ' rl-waiting-draft' : '')}>
              <ShieldCheck size={16} />
              {feedback.trim()
                ? '发送后，方案 ' + revision(row) + ' 将失效。新方案需重新确认。'
                : row.revision
                  ? '方案已更新为 ' + revision(row) + '，旧版无法再批准。'
                  : '只允许 ' + row.sessionId + ' 按当前方案修改。'}
              <div className="push" />
              {!group && (
                <>
                  <button className="rl-plan-action" onClick={() => adjust(!adjusting)}>
                    {adjusting ? '收起输入框' : '调整方案'}
                  </button>
                  <button
                    className="rl-plan-action"
                    disabled={!!feedback.trim()}
                    onClick={() => dispatch({ type: 'decline', revision: row.revision })}
                  >
                    拒绝
                  </button>
                </>
              )}
              <Approve
                row={row}
                action={dispatch}
                disabled={!!feedback.trim()}
                label={group ? undefined : '开始修改'}
              />
            </div>
          )}
          {declined && (
            <div role="status" className="rl-approval">
              已拒绝方案 {revision(row)}，未修改任何文件。可补充要求后重新分析。
            </div>
          )}
          {row.phase === 'answered' ? (
            <p className="rl-analysis-note">只读分析已结束，未修改文件。</p>
          ) : row.phase === 'blocked' ||
            row.phase === 'queued' ||
            (reviewing && !group && !adjusting && row.files?.length) ? null : restricted ? (
            <p className="rl-warn">此会话的原模型已受限。</p>
          ) : busy ? (
            <div className="rl-approval">
              <span>{row.phase === 'analysis' ? '只读分析' : '方案已确认'}</span>
              <div className="push" />
              <button
                className="rl-soft rl-step"
                onClick={() => dispatch({ type: past ? 'finish' : 'returned' })}
              >
                <FastForward size={15} />
                {past ? '模拟修改完成' : '模拟分析完成'}
              </button>
            </div>
          ) : row.phase === 'done' && !group ? (
            <div className="rl-approval">
              <CheckCircle2 size={17} />
              已在本会话完成修改与验证
            </div>
          ) : row.phase === 'done' ? (
            <div className="rl-approval">
              <CheckCircle2 size={17} />
              结果已回传给 {botName}
              <div className="push" />
              <button className="primary" onClick={goBack}>
                查看收集结果
                <ArrowUpRight size={15} />
              </button>
            </div>
          ) : (
            <div className="rl-feedback">
              <textarea
                onKeyDown={(event) => enterToSend(event, send)}
                autoFocus={adjusting}
                aria-label="补充分析要求"
                disabled={row.phase === 'project'}
                placeholder={
                  row.phase === 'project'
                    ? '请先选择项目'
                    : !row.files?.length
                      ? '补充目标文件，例如 src/upload.ts…'
                      : '补充分析要求，或让 ' + row.worker + ' 调整方案…'
                }
                rows={1}
                value={feedback}
                onChange={(e) => write(e.target.value)}
              />
              <button
                aria-label="发送补充要求"
                className="bs-send"
                disabled={!canSend}
                onClick={send}
              >
                <ArrowUp size={19} />
              </button>
            </div>
          )}
        </div>
      </section>
    </>
  )
}
export function SessionList({
  heading,
  rows,
  open,
  back,
  search = false,
}: {
  heading: string
  rows: Report[]
  open: OpenSession
  back: () => void
  search?: boolean
}) {
  const [term, setTerm] = useState('')
  const found = rows.filter((r) =>
    [r.title, r.sessionId, r.path, r.id, r.worker, projectName(r.projectId)]
      .join(' ')
      .toLowerCase()
      .includes(term.trim().toLowerCase()),
  )
  return (
    <>
      <div className="topbar bs-top">
        <button aria-label="返回 Bot" onClick={back}>
          <ArrowLeft size={17} />
        </button>
        <strong>{heading}</strong>
        <span className="badge">{found.length}</span>
      </div>
      <div className="rl-list">
        {search && (
          <input
            placeholder="搜索标题、文件路径或会话编号…"
            value={term}
            autoFocus
            onChange={(e) => setTerm(e.target.value)}
          />
        )}
        {found.map((r) => (
          <button className="rl-item" onClick={() => open(r)} key={r.sessionId}>
            {logo(r.worker, 21)}
            <div className="rl-desc">
              <b>{r.title}</b>
              <div>
                {r.worker} · {projectName(r.projectId) || '未选择项目'} · {r.sessionId}
              </div>
            </div>
            <Flag row={r} />
            <ChevronRight size={16} />
          </button>
        ))}
        {!found.length && <p>{search ? '未找到相关会话。' : '目前没有需要确认的事项。'}</p>}
      </div>
    </>
  )
}
export function ReviewInbox({
  six,
  enterSix,
  inbox,
  closed,
  back,
  open,
  dispatch,
  preview,
}: {
  six?: Controller
  enterSix: () => void
  inbox: Report[]
  closed: Report[]
  back: () => void
  open: OpenSession
  dispatch: Dispatch
  preview: PreviewFile
}) {
  const [past, showPast] = useState(false)
  const [selected, select] = useState(() => (six ? remaining(six.plan)[0]?.key || '' : ''))
  const extra = six && sixInbox({ ...six, past, selected, choose: select, back: enterSix })
  const rows = past ? closed : inbox
  const [current, choose] = useState(0)
  const row = rows[current] || rows[0]

  return (
    <>
      <div className="topbar bs-top">
        <button onClick={back} className="rl-return">
          <ArrowLeft size={16} />
          返回 Bot
        </button>
        <i />
        <strong>待处理</strong>
        <div className="push" />
        <Quiet />
      </div>
      <div className="inbox rl-review-inbox">
        <section className="orders">
          <div className="pills">
            {[false, true].map((p) => (
              <button
                key={String(p)}
                aria-pressed={past === p}
                onClick={() => {
                  select('')
                  showPast(p)
                  choose(0)
                }}
              >
                {p ? '已处理' : '待我处理'}
              </button>
            ))}
          </div>
          {extra?.rows}
          {rows.map((s, i) => (
            <button
              className={'order' + (!extra?.detail && row === s ? ' ordered' : '')}
              key={s.sessionId}
              onClick={() => {
                select('')
                choose(i)
              }}
            >
              <div>
                {logo(s.worker, 19)}
                {s.worker}
                <time>{s.sessionId}</time>
              </div>
              <strong>{s.title}</strong>
              <div>
                <span>{projectName(s.projectId) || '待选项目'}</span>
                <em>
                  {past || s.phase === 'blocked'
                    ? names[s.phase]
                    : s.phase === 'project'
                      ? '选择项目'
                      : '确认方案'}
                </em>
              </div>
            </button>
          ))}
        </section>
        {extra?.detail ? (
          extra.detail
        ) : !row ? (
          <section className="request rl-no-action">
            <CheckCircle2 size={26} />
            {past ? '暂无已处理的事项' : '暂时没有需要你决定的事'}
          </section>
        ) : (
          <section className="request" key={row.sessionId}>
            <div className="breadcrumb">
              <Project id={row.projectId} />
              <ChevronRight size={14} />
              {row.title}
              <div className="push" />
              <button onClick={() => open(row)}>
                打开会话
                <ArrowUpRight size={15} />
              </button>
            </div>
            <div className="request-main">
              <div className="sender">
                {logo(row.worker, 23)}
                {row.worker}
                <time>{row.sessionId}</time>
              </div>
              <p>
                {row.phase === 'declined'
                  ? '已拒绝此方案，未修改文件。'
                  : past
                    ? '方案已确认，修改和验证由原会话执行。'
                    : row.phase === 'blocked'
                      ? '原会话不会继续向外部模型发出请求。'
                      : row.phase === 'project'
                        ? '确认所属项目，交给这个会话只读分析。'
                        : '只读分析已完成。授权只对这份方案和列出的文件生效。'}
              </p>
              {past ? (
                <div className="block">
                  {row.phase === 'declined' ? (
                    <Summary row={row} />
                  ) : row.phase === 'done' ? (
                    <Result row={row} />
                  ) : (
                    <p>已在 {row.sessionId} 中继续修改。</p>
                  )}
                </div>
              ) : row.phase === 'blocked' ? (
                <InternalRestart action={(a) => dispatch([row.sessionId], a)} />
              ) : row.phase === 'project' ? (
                <div className="block">
                  <h2>{row.title}</h2>
                  <ProjectQuestion
                    boundProjectId={row.boundProjectId}
                    action={(a) => dispatch([row.sessionId], a)}
                  />
                </div>
              ) : (
                <>
                  <div className="block">
                    <div className="asking">
                      <LockKeyhole size={15} />
                      写入授权　·　方案 {revision(row)}
                      {row.revision > 0 && '　·　旧版已失效'}
                    </div>
                    <h2>{row.title}</h2>
                    <Summary row={row} />
                    {row.kind === 'external' && row.path && (
                      <button
                        style={{ margin: '16px 0 19px' }}
                        onClick={() => preview(row)}
                        className="rl-file-link"
                      >
                        <FileText size={15} />
                        {nameOf(row.path)}
                      </button>
                    )}
                    <div className="reply">
                      <button onClick={() => open(row)} className="rl-link">
                        去会话调整
                        <ArrowUpRight size={15} />
                      </button>
                      <Approve row={row} action={(a) => dispatch([row.sessionId], a)} />
                    </div>
                  </div>
                </>
              )}
            </div>
          </section>
        )}
      </div>
    </>
  )
}
