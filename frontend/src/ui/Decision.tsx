import { requestKey } from '../client/attention.js'
import { enterToSend } from './enterToSend.js'
import { PencilLine, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { FileCheck2, ShieldCheck, LockKeyhole, GitBranch, Folder } from 'lucide-react'
import { reportFor, type Proposal, type Permission } from '../client/review.js'
import type { Navigation } from './useNavigation.js'
import './decision.css'

function section(markdown: string, heading: string) {
  return markdown
    .split('## ' + heading + '\n')[1]
    ?.split('\n## ')[0]
    ?.trim()
}

export function ProposalCard({
  request,
  nav,
  inbox,
}: {
  request: Proposal
  nav: Navigation
  inbox: boolean
}) {
  const session = nav.state.sessions.find((s) => s.id === request.sessionId)
  const project = session?.workspace ?? nav.state.projects.find((p) => p.id === session?.projectId)
  const report = session && reportFor(session, request)
  const [files] = useState(() => report?.files.slice())
  const note = nav.adjustments[requestKey(request)] ?? ''
  const [editing, edit] = useState(Boolean(note))
  const [reviewed, markReviewed] = useState(false)
  if (!project || !report || !session)
    return <p role="status">来源信息已变化，请返回原会话核对。</p>
  const changed =
    project.baseRevision !== report.baseRevision ||
    JSON.stringify(files) !== JSON.stringify(report.files)
  const locked = nav.disabled || !nav.connected || !nav.online
  const replacement = report.replaces
  const prior = session.reports.find((r) => r.id === replacement?.reportId)
  const removed = prior?.files.filter((path) => !report.files.includes(path)) ?? []
  const added = prior ? report.files.filter((path) => !prior.files.includes(path)) : []
  const needsReview = !!replacement && !reviewed
  function submit() {
    if (!locked && !changed && note.trim()) nav.decideProposal(request, { note })
  }
  return (
    <section className="question review">
      <div className="review-caption">
        <FileCheck2 size={16} />
        方案审批 · v{report.version}
      </div>
      <strong>允许在 {project.name} 的原会话中修复吗？</strong>
      <div className="review-meta">
        {session.title} · {session.id} · {project.branch} · 基线 {report.baseRevision}
        <div>{report.path.split('\\').at(-1)}</div>
      </div>
      {replacement && (
        <div className={'revision-box' + (needsReview ? ' pending-revision' : '')}>
          <b>
            方案 v{replacement.version} 已由 v{report.version} 替换，旧版失效
          </b>
          {replacement.note && <p className="revision-note">补充要求　{replacement.note}</p>}
          {removed.length > 0 && <div>移出范围　{removed.join('、')}</div>}
          {added.length > 0 && <div>新增范围　{added.join('、')}</div>}
          {!removed.length && !added.length && prior && <div>目标文件未变化</div>}
          {needsReview && (
            <button disabled={locked || changed} onClick={() => markReviewed(true)}>
              核对新版方案
              <ChevronRight size={14} />
            </button>
          )}
        </div>
      )}
      <dl>
        <dt>问题原因</dt>
        <dd>{section(report.markdown, '根因')}</dd>
        <dt>修改方案</dt>
        <dd>{section(report.markdown, '方案')}</dd>
        <dt>验证方法</dt>
        <dd>{section(report.markdown, '验证')}</dd>
        <dt>写入范围</dt>
        <dd>
          {needsReview
            ? '核对新版后展开 ' + report.files.length + ' 个文件'
            : report.files.map((path) => <code key={path}>{path}</code>)}
        </dd>
      </dl>
      {changed && <p role="status">当前基线或文件范围已变化，请拒绝旧方案后重新分析。</p>}
      {editing ? (
        <div className="adjust-plan">
          <textarea
            autoFocus
            aria-label="方案补充要求"
            placeholder="例如，只改登录逻辑和页面，保留现有脚本…"
            value={note}
            readOnly={locked}
            onChange={(e) => nav.editAdjustment(request, e.target.value)}
            onKeyDown={(e) => enterToSend(e, submit)}
          />
          <small>当前只演示固定的两文件方案。发送后仍需核对，不会自动修改。</small>
          <footer>
            <button
              disabled={locked}
              onClick={() => {
                nav.editAdjustment(request, '')
                edit(false)
              }}
            >
              取消
            </button>
            <button
              className="confirm"
              disabled={locked || changed || !note.trim()}
              onClick={submit}
            >
              发送补充要求
            </button>
          </footer>
        </div>
      ) : (
        <>
          <button className="request-edit" disabled={locked || changed} onClick={() => edit(true)}>
            <PencilLine size={14} />
            补充要求，调整方案
          </button>
          <footer>
            {inbox && (
              <button disabled={nav.busy} onClick={nav.close}>
                稍后处理
              </button>
            )}
            <button
              className="reject"
              disabled={locked}
              onClick={() => nav.decideProposal(request, 'reject')}
            >
              拒绝方案
            </button>
            <button
              className="confirm"
              disabled={locked || changed || needsReview}
              onClick={() => nav.decideProposal(request, 'approve')}
            >
              <ShieldCheck size={15} />
              批准在原会话修复
            </button>
          </footer>
        </>
      )}
    </section>
  )
}

export function PermissionCard({
  request,
  nav,
  inbox,
}: {
  request: Permission
  nav: Navigation
  inbox: boolean
}) {
  const source = nav.state.sessions.find((s) => s.id === request.sessionId)
  const project = source?.workspace ?? nav.state.projects.find((p) => p.id === source?.projectId)
  const [deferred, defer] = useState(false)
  const locked = nav.disabled || !nav.connected || !nav.online || !source || !project
  if (deferred)
    return (
      <button className="retry" onClick={() => defer(false)}>
        <LockKeyhole size={14} />
        查看待授权命令
      </button>
    )
  return (
    <section className="question review permission">
      <div className="review-caption">
        <LockKeyhole size={15} />
        命令授权 · 模拟
      </div>
      <strong>允许在 {project?.name} 运行这条命令吗？</strong>
      <div className="review-meta">
        {source?.title} · {source?.modelId}
      </div>
      <div className="command-body">
        <div>
          <Folder size={15} />
          <span title={request.cwd}>{request.cwd}</span>
          <GitBranch size={14} />
          {project?.branch}
        </div>
        <pre>
          <span>PS&gt; </span>
          <code>{request.command}</code>
        </pre>
      </div>
      <b>执行原因</b>
      <p>
        {request.purpose}。{request.impact}
      </p>
      <footer>
        <button disabled={nav.busy} onClick={() => (inbox ? nav.close() : defer(true))}>
          稍后处理
        </button>
        <button
          className="reject"
          disabled={locked}
          onClick={() => nav.decidePermission(request, 'deny')}
        >
          拒绝
        </button>
        <button
          className="confirm"
          disabled={locked}
          onClick={() => nav.decidePermission(request, 'allowOnce')}
        >
          <ShieldCheck size={15} />
          仅允许本次
        </button>
      </footer>
    </section>
  )
}
