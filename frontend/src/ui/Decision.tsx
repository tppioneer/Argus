import { useState } from 'react'
import { FileCheck2, ShieldCheck } from 'lucide-react'
import { reportFor, type Proposal } from '../client/review.js'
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
  const project = nav.state.projects.find((p) => p.id === session?.projectId)
  const report = session && reportFor(session, request)
  const [files] = useState(() => report?.files.slice())
  if (!project || !report || !session)
    return <p role="status">来源信息已变化，请返回原会话核对。</p>
  const changed =
    project.baseRevision !== report.baseRevision ||
    JSON.stringify(files) !== JSON.stringify(report.files)
  const locked = nav.disabled || !nav.connected || !nav.online
  return (
    <section className="question review">
      <div className="review-caption">
        <FileCheck2 size={16} />
        方案审批 · v{report.version}
      </div>
      <strong>允许在 {project.name} 的原会话中修复吗？</strong>
      <div className="review-meta">
        {session.title} · {project.branch} · 基线 {report.baseRevision}
      </div>
      <dl>
        <dt>问题原因</dt>
        <dd>{section(report.markdown, '根因')}</dd>
        <dt>修改方案</dt>
        <dd>{section(report.markdown, '方案')}</dd>
        <dt>验证方法</dt>
        <dd>{section(report.markdown, '验证')}</dd>
        <dt>写入范围</dt>
        <dd>
          {report.files.map((path) => (
            <code key={path}>{path}</code>
          ))}
        </dd>
      </dl>
      {changed && <p role="status">当前基线或文件范围已变化，请拒绝旧方案后重新分析。</p>}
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
          disabled={locked || changed}
          onClick={() => nav.decideProposal(request, 'approve')}
        >
          <ShieldCheck size={15} />
          批准在原会话修复
        </button>
      </footer>
    </section>
  )
}
