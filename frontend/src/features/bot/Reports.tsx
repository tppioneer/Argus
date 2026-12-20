import { useState } from 'react'
import type { Session as Report } from './dispatch'
import type { PreviewDocument, OpenSession, PreviewFile, Respond } from './relayTypes'
import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  Copy,
  CornerDownRight,
  Download as DownloadIcon,
  Link2,
  LockKeyhole,
  X,
  Eye,
} from 'lucide-react'
import { projects } from './hostPlan'
import { sourceLabel } from './relayLogic'
import { nameOf, bodyOf, avatar, Project, MD, revision, reviewable, Modal } from './RelayFrame'

export function Download({ row }: { row: PreviewDocument }) {
  return (
    <a
      title="下载 Markdown"
      aria-label="下载 Markdown"
      download={nameOf(row.path)}
      href={'data:text/markdown;charset=utf-8,' + encodeURIComponent(bodyOf(row))}
    >
      <DownloadIcon size={16} />
    </a>
  )
}
export function FilePane({
  row,
  add,
  preview,
}: {
  row: Report
  add: OpenSession | null
  preview: PreviewFile
}) {
  const [copied, copy] = useState('')
  async function copyPath() {
    try {
      await navigator.clipboard.writeText(row.path ?? '')
      copy('已复制')
      setTimeout(() => copy(''), 1600)
    } catch {
      copy('请手动复制下方路径')
    }
  }
  return (
    <>
      <div className="rl-artifact">
        <button className="rl-doc-label" onClick={() => preview(row)}>
          <MD size={22} />
          <div>
            <b>{nameOf(row.path)}</b>
            <small>{row.path}</small>
          </div>
        </button>
        <div className="push" />
        <Download row={row} />
        <button className="rl-copy" onClick={copyPath}>
          {copied === '已复制' ? <Check size={15} /> : <Copy size={15} />}
          {copied === '已复制' ? '已复制' : '复制路径'}
        </button>
        {add && (
          <button className="rl-soft" onClick={() => add(row)}>
            {avatar(21)}交给 Bot
            <ArrowUpRight size={14} />
          </button>
        )}
      </div>
      {copied.startsWith('请') && (
        <input
          className="rl-copy-fallback"
          aria-label="复制本地路径"
          readOnly
          autoFocus
          onFocus={(e) => e.target.select()}
          value={row.path ?? ''}
        />
      )}
    </>
  )
}
export function ReportPicker({
  sessions,
  select,
  close,
  chosen,
  preview,
}: {
  sessions: Report[]
  select: (paths: string[]) => void
  close: () => void
  chosen: string[]
  preview: PreviewFile
}) {
  const rows = sessions.filter(
    (r): r is Report & { path: string } => !!r.path && r.phase === 'ready',
  )
  const [checked, tick] = useState(chosen.filter((path) => rows.some((r) => r.path === path)))
  return (
    <Modal title="从独立会话添加" close={close}>
      <div className="rl-modal-content">
        <p>选择已有分析报告，确认方案后可在来源会话继续修改。</p>
        {rows.map((r) => {
          const on = checked.includes(r.path)
          return (
            <div key={r.sessionId} className="rl-pick-row">
              <button
                role="checkbox"
                aria-checked={on}
                onClick={() =>
                  tick(on ? checked.filter((p) => p !== r.path) : [...checked, r.path])
                }
              >
                <span className="rl-box">{on && <Check size={13} />}</span>
                <MD />
                <div>
                  <b>{r.title}</b>
                  <small>{r.path}</small>
                </div>
              </button>
              <Project id={r.projectId} />
              <button aria-label={'查看 ' + nameOf(r.path)} onClick={() => preview(r)}>
                <Eye size={16} />
              </button>
            </div>
          )
        })}
        {!rows.length && <p>暂无新报告。可以粘贴已有文档路径，或先按标题发起分析。</p>}
      </div>
      <footer>
        <button
          className="rl-link"
          onClick={() => tick(checked.length === rows.length ? [] : rows.map((r) => r.path))}
        >
          {checked.length === rows.length ? '取消全选' : '全选'}
        </button>
        <div className="push" />
        <button onClick={close}>取消</button>
        <button className="primary" disabled={!checked.length} onClick={() => select(checked)}>
          添加 {checked.length || ''} 份报告
        </button>
      </footer>
    </Modal>
  )
}
export function Summary({ row }: { row: Report }) {
  return (
    <div className="rl-findings">
      {row.cause && (
        <div>
          <b>问题原因</b>
          <p>{row.cause}</p>
        </div>
      )}
      <div>
        <b>修改方案</b>
        <p>{row.plan}</p>
      </div>
      {row.check && (
        <div>
          <b>验证方法</b>
          <p>{row.check}</p>
        </div>
      )}
      {row.phase === 'review' && (
        <div className="rl-write-scope">
          <b>写入范围</b>
          {row.files?.length ? (
            <span>
              {row.files.map((path) => (
                <code key={path}>{path}</code>
              ))}
            </span>
          ) : (
            <small>请在会话中补充目标文件路径后再确认。</small>
          )}
        </div>
      )}
    </div>
  )
}
export function Result({ row }: { row: Pick<Report, 'history' | 'tests' | 'files' | 'result'> }) {
  return (
    <div className="rl-result">
      <p>{row.result || row.history.at(-1)?.text}</p>
      {!!row.files?.length && (
        <div>
          {row.files.map((f) => (
            <code key={f}>{f}</code>
          ))}
        </div>
      )}
      {!!row.tests && (
        <span>
          <CheckCircle2 size={14} />
          {row.tests} 项测试通过
        </span>
      )}
    </div>
  )
}
export function InternalRestart({ action }: { action: Respond }) {
  return (
    <div className="rl-guard-block">
      <LockKeyhole size={16} />
      <span>此任务仅可使用内部模型。新会话将重新分析，方案需再次确认。</span>
      <button className="rl-soft rl-guard-resume" onClick={() => action({ type: 'internal' })}>
        新建内部会话
      </button>
    </div>
  )
}
export function ProjectQuestion({ action }: { action: Respond }) {
  return (
    <div className="rl-question">
      <p>请选择这项任务的所属项目。</p>
      <div>
        {projects.map((p) => (
          <button key={p.id} onClick={() => action({ type: 'assign', projectId: p.id })}>
            <Project id={p.id} />
          </button>
        ))}
      </div>
    </div>
  )
}
export function Approve({
  row,
  action,
  disabled = false,
}: {
  row: Report
  action: Respond
  disabled?: boolean
}) {
  return (
    <button
      className="primary rl-approve"
      key={row.sessionId + revision(row)}
      disabled={disabled || !reviewable(row)}
      onClick={() => action({ type: 'approve', revision: row.revision })}
    >
      <CornerDownRight size={15} />
      仅允许此项修改
    </button>
  )
}
export function Attachment({
  path,
  row,
  drop,
  file,
}: {
  path: string
  row?: Report
  drop: () => void
  file?: boolean
}) {
  return (
    <div className="rl-attachment">
      <MD size={16} />
      <div>
        <span>{path}</span>
      </div>
      {row ? (
        <small>
          <Link2 size={13} />
          {sourceLabel(row)} {row.sessionId}
        </small>
      ) : (
        <small className="rl-unlinked">{file ? '外部文档 · 新会话' : '未关联 · 请选择文件'}</small>
      )}
      <button onClick={drop} aria-label={'移除 ' + path}>
        <X size={14} />
      </button>
    </div>
  )
}
