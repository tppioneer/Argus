import {
  Check,
  ChevronRight,
  CircleCheck,
  GitCommitHorizontal,
  ArrowRight,
  ExternalLink,
  FolderGit2,
  FlaskConical,
} from 'lucide-react'
import { SourceName } from '../rich/LocalLinks'
import { LanguageIcon } from '../Changes'
import { files } from '../changeData'
import type { Session } from '../store'
import { AgentLogo } from './Actions'
import { next, task } from './state'

export function Progress({ s, openFile }: { s: Session; openFile: (index: number) => void }) {
  const done = s.committed || s.discarded
  return (
    <>
      <section className="qa-changes" aria-label="本次修改">
        <div className="qa-change-head">
          <FolderGit2 size={16} />
          <strong>
            {s.committed ? '已提交' : s.discarded ? '已撤销' : '已修改'} {files.length} 个文件
          </strong>
          <em>+{files.reduce((sum, f) => sum + f.add, 0)}</em>
          <span>−{files.reduce((sum, f) => sum + f.del, 0)}</span>
          {!done && (
            <button onClick={() => openFile(0)}>
              查看变更
              <ChevronRight size={13} />
            </button>
          )}
        </div>
        {files.map((f, i) => (
          <div key={f.name} className="qa-change-file">
            <LanguageIcon index={i} />
            {f.name === '.env.example' ? (
              <button type="button" onClick={() => openFile(i)} disabled={done}>
                {f.name}
              </button>
            ) : (
              <SourceName target={f.name} />
            )}
            <em>+{f.add}</em>
            <span>−{f.del}</span>
          </div>
        ))}
      </section>
      <div className="qa-check">
        <CircleCheck size={15} />
        类型检查通过 <code>pnpm typecheck</code>
      </div>
      <p className="qa-todo">回调测试还需{next}</p>
    </>
  )
}

export function Received({
  s,
  request,
  visit,
}: {
  s: Session
  request: string
  visit: (id: string) => void
}) {
  const h = s.handoff!
  const previous = h.from!
  const goal = h.review?.task ?? task
  return (
    <section className="qa-received">
      <div className="qa-received-head">
        <strong>{previous.name}</strong>
        <ArrowRight size={15} />
        <AgentLogo id={h.agent} size={18} />
        <strong>{s.messages.find((m) => m.step === 'received')?.bot}</strong>
        <button onClick={() => visit(previous.id)}>
          原会话 <ExternalLink size={13} />
        </button>
      </div>
      <div className="qa-goal">{goal}</div>
      {h.review && <p>已确认 · 同邮箱账号 · {h.review.rule}</p>}
      {request !== goal && <p>补充要求 · {request}</p>}
      <div className="qa-line">
        <Check size={15} />
        {h.review?.progress ?? '已接入 GitHub 登录，类型检查通过'}
      </div>
      <div className="qa-line">
        <FlaskConical size={15} />
        待完成 · {h.review?.next ?? '授权回调测试'}
      </div>
      {h.note && <p className="qa-note">交接备注 · {h.note}</p>}
      <div className="qa-result">
        <GitCommitHorizontal size={16} />
        {h.branch}
        <i />
        {s.discarded ? '变更已撤销' : s.committed ? '3 个文件已提交' : '沿用 3 个未提交文件'}
      </div>
    </section>
  )
}
