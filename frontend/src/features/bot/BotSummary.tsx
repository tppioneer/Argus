import { useState } from 'react'
import type { SummaryThread, Respond, SummaryProps } from './relayTypes'
import {
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  FileText,
  Inbox,
  MessageSquare,
  Network,
  ShieldCheck,
  FastForward,
  FileCheck2,
} from 'lucide-react'
import { todo, projectName, sourceLabel } from './relayLogic'
import { nameOf, logo, avatar, Project, Flag, RouteBadge, Waiting, revision } from './RelayFrame'
import { Worktree, Summary, Result, ProjectQuestion, Approve, InternalRestart } from './Reports'

function Collect({
  rows,
  batch,
  open,
  dispatch,
  preview,
}: SummaryProps & { batch: SummaryThread }) {
  const [expanded, setExpanded] = useState(
    rows.find((r) => r.phase === 'project' || r.phase === 'blocked')?.sessionId || null,
  )
  const blocked = rows.filter((r) => r.phase === 'blocked')
  const done = rows.filter((r) => r.phase === 'done')
  const ready = rows.filter((r) => r.phase === 'review')
  const analyzing = rows.filter((r) => r.phase === 'analysis')
  const queued = rows.filter((r) => r.phase === 'queued')
  const fixing = rows.filter((r) => r.phase === 'fix')
  const awaiting = rows.filter((r) => r.phase === 'project')
  const allDone = done.length === rows.length
  const parallel = rows.some(
    (r, i) => r.projectId && rows.slice(i + 1).some((other) => other.projectId === r.projectId),
  )
  const fresh = rows.filter((r) => r.kind === 'external').length
  const needs = ready.length + awaiting.length + blocked.length
  const running = analyzing.length + fixing.length
  const headline = allDone ? '修改结果' : needs ? '待你决定' : '后台执行'
  const verb = allDone
    ? '已收齐 ' + rows.length + ' 个会话的结果，可以一起核对文件和测试。'
    : blocked.length
      ? blocked.length +
        ' 项已暂停，需改用内部模型。' +
        (rows.length > blocked.length ? '其他任务不受影响。' : '')
      : awaiting.length
        ? '请先确认 ' +
          awaiting.length +
          ' 项附件的项目归属。' +
          (running ? '其余任务继续执行。' : '')
        : queued.length
          ? queued.length +
            ' 项排队中，有空闲名额后自动继续。' +
            (running ? '其他任务照常执行。' : '')
          : fresh && ready.length
            ? '已根据附件创建新任务，请核对方案和写入范围。'
            : parallel && fixing.length === rows.length
              ? '每项修改都在独立的 Worktree 中进行，项目原目录保持不变。'
              : parallel && ready.length === rows.length
                ? '请逐项核对方案。确认后，每项修改都会使用独立的 Worktree。'
                : ready.length && running
                  ? '有 ' + ready.length + ' 份方案等你确认，另有 ' + running + ' 项在后台继续。'
                  : ready.length
                    ? '已收到 ' + ready.length + ' 份方案，确认哪一项就由对应会话继续修改。'
                    : analyzing.length === rows.length
                      ? '已派发 ' +
                        analyzing.length +
                        ' 项只读分析。你可以继续追加任务，方案会集中回传。'
                      : '已授权的会话会继续执行，结果会集中回传。'
  const ordered = [...awaiting, ...blocked, ...ready, ...rows.filter((r) => !todo(r))]
  return (
    <div className="rl-collect">
      <p className="rl-reply">{verb}</p>
      <div className="rl-board">
        <div className="rl-board-head">
          {allDone ? <FileCheck2 size={17} /> : needs ? <Inbox size={16} /> : <Network size={16} />}
          <b>
            {headline}
            {needs ? ' · ' + needs : ''}
          </b>
          <div className="push" />
          <span>{rows.length} 个会话</span>
        </div>
        {ordered.map((s) => {
          const action: Respond = (event) => dispatch([s.sessionId], event)
          const isOpen = expanded === s.sessionId
          const click = () => setExpanded(isOpen ? null : s.sessionId)
          return (
            <div
              className={'rl-line' + (isOpen ? ' rl-expanded' : '')}
              key={s.sessionId}
              data-session={s.sessionId}
            >
              <button className="rl-item" onClick={click} aria-expanded={isOpen}>
                <span className={'rl-icon ' + (s.kind === 'title' ? 'rl-title-icon' : '')}>
                  {s.kind === 'title' ? <MessageSquare size={18} /> : <FileText size={19} />}
                </span>
                <div className="rl-desc">
                  <b>{s.title}</b>
                  <div>
                    <Project id={s.projectId} />
                    {s.projectId && <i />}
                    {logo(s.worker, 14)}
                    {s.worker}
                    <i />
                    {sourceLabel(s)} <code>{s.sessionId}</code>
                    {s.phase === 'review' && (
                      <>
                        <i />
                        方案 {revision(s)}
                      </>
                    )}
                  </div>
                  <Worktree row={s} compact />
                </div>
                <RouteBadge row={s} />
                <Flag row={s} />
                <span className="rl-action">
                  {s.phase === 'blocked'
                    ? '查看限制'
                    : s.phase === 'review'
                      ? '查看方案'
                      : s.phase === 'project'
                        ? '确认项目'
                        : s.phase === 'done'
                          ? '查看结果'
                          : '查看进度'}
                  <ChevronDown size={14} />
                </span>
              </button>
              {isOpen && (
                <div className="rl-more">
                  {s.phase === 'blocked' ? (
                    <InternalRestart action={action} />
                  ) : s.phase === 'project' ? (
                    <ProjectQuestion boundProjectId={s.boundProjectId} action={action} />
                  ) : s.phase === 'queued' ? (
                    <Waiting row={s} />
                  ) : s.phase === 'analysis' ? (
                    <p>正在只读分析，等待方案回传。</p>
                  ) : s.phase === 'done' ? (
                    <Result row={s} />
                  ) : (
                    <>
                      <Summary row={s} />
                      {s.phase === 'fix' && (
                        <div className="rl-confirmed">
                          <CheckCircle2 size={15} />
                          方案已确认，正在 {s.sessionId} 中继续修改。
                        </div>
                      )}
                    </>
                  )}
                  <div className="rl-actions">
                    {s.kind === 'external' && s.path && (
                      <button onClick={() => preview(s)} className="rl-file-link">
                        <FileText size={14} />
                        {nameOf(s.path)}
                      </button>
                    )}
                    <div className="push" />
                    <button className="rl-link rl-open" onClick={() => open(s)}>
                      {s.phase === 'review' ? '去会话调整' : '打开会话'}
                      <ArrowUpRight size={15} />
                    </button>
                    {s.phase === 'review' && (
                      <Approve
                        row={s}
                        action={(event) => {
                          action(event)
                          setExpanded(null)
                        }}
                      />
                    )}
                  </div>
                </div>
              )}
            </div>
          )
        })}
        {allDone ? (
          <div className="rl-board-footer">
            <CheckCircle2 size={16} />
            结果来自各任务会话
            <div className="push" />
            <button
              className="rl-link"
              onClick={() =>
                preview({
                  title: '修改结果',
                  path: 'results.md',
                  body: rows
                    .map(
                      (s) =>
                        '## ' +
                        s.title +
                        '\n' +
                        projectName(s.projectId) +
                        ' · ' +
                        s.sessionId +
                        ' · ' +
                        s.worker +
                        (s.worktree ? '\n' + s.worktree.branch + ' · ' + s.worktree.path : '') +
                        '\n' +
                        s.history.at(-1)?.text +
                        '\n' +
                        (s.files?.join('\n') || '') +
                        (s.tests ? '\n' + s.tests + ' 项测试通过' : ''),
                    )
                    .join('\n\n'),
                })
              }
            >
              查看全部结果
              <ChevronRight size={14} />
            </button>
          </div>
        ) : (
          <div className="rl-board-footer">
            <ShieldCheck size={15} />
            {needs ? '未确认的任务保持只读，修改需逐项授权' : '结果静默回传，可随时在这里查看'}
            <div className="push" />
            {(!!analyzing.length || !!fixing.length) && (
              <button
                className="rl-link rl-step"
                onClick={() =>
                  dispatch(
                    (analyzing.length ? analyzing : fixing).map((r) => r.sessionId),
                    { type: analyzing.length ? 'returned' : 'finish' },
                  )
                }
              >
                <FastForward size={14} />
                {analyzing.length ? '模拟分析完成' : '模拟修改完成'}
              </button>
            )}
          </div>
        )}
      </div>
      {batch.skipped.map((m, i) => (
        <p key={i} className="rl-warn">
          {m}
        </p>
      ))}
    </div>
  )
}
export function BotSummary({
  thread,
  rows,
  botName,
  open,
  preview,
  dispatch,
}: SummaryProps & { thread: SummaryThread; botName: string }) {
  const docs = thread.initialPaths
  return (
    <div className="rl-transcript">
      <div className="rl-request">
        <div>
          {thread.note ||
            (docs.length ? '请根据附件分析问题，先给方案。' : '按标题分析，先给我修改方案。')}
        </div>
        {docs.length > 0 && (
          <div className="rl-inline-files">
            {docs.map((d, i) => (
              <span key={i}>
                <FileText size={14} />
                {nameOf(d)}
              </span>
            ))}
          </div>
        )}
        {thread.initialTitles.length > 0 && (
          <div className="rl-quoted">
            {thread.initialTitles.map((t, i) => (
              <div key={i}>
                {i + 1}. {t}
              </div>
            ))}
          </div>
        )}
      </div>
      {!!thread.appended?.length && (
        <div className="rl-request rl-added">追加任务　{thread.appended.join('、')}</div>
      )}
      <div className="rl-speaker">
        {avatar(31)}
        <strong>{botName}</strong>
      </div>
      <Collect rows={rows} batch={thread} open={open} dispatch={dispatch} preview={preview} />
    </div>
  )
}
