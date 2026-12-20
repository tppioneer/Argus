import { useState } from 'react'
import { ChevronLeft, ChevronRight, Eye, FileText } from 'lucide-react'
import type { Report } from '../contracts/argus.js'
import type { relaySources } from '../client/relay.js'
import { ProjectIcon } from './Workspace.js'
import { Dialog } from './Controls.js'
import './report.css'

// The caller freezes the visible reports in batch order when the reader opens.
export function BotReports({ reports, close }: { reports: Report[]; close: () => void }) {
  const [page, select] = useState(0)
  const report = reports[page]!
  return (
    <Dialog title={report.path.split(/[\\/]/).at(-1) || '分析报告'} close={close}>
      <pre className="bot-original" key={report.id} tabIndex={0} aria-label="Markdown 原文">
        {report.markdown}
      </pre>
      <footer className="bot-pages">
        <small>模拟 Markdown · v{report.version}</small>
        {reports.length > 1 && (
          <div>
            <button aria-label="上一份报告" disabled={!page} onClick={() => select(page - 1)}>
              <ChevronLeft size={17} />
            </button>
            <span aria-live="polite">
              {page + 1} / {reports.length}
            </span>
            <button
              aria-label="下一份报告"
              disabled={page === reports.length - 1}
              onClick={() => select(page + 1)}
            >
              <ChevronRight size={17} />
            </button>
          </div>
        )}
        <button className="primary" onClick={close}>
          完成
        </button>
      </footer>
    </Dialog>
  )
}

export function ReportPicker({
  sources,
  preview,
  add,
  close,
}: {
  sources: ReturnType<typeof relaySources>
  preview: (reports: Report[]) => void
  add: (paths: string[]) => void
  close: () => void
}) {
  const [chosen, choose] = useState<ReadonlySet<string>>(new Set())
  const selected = sources.filter(({ report }) => chosen.has(report.id))
  const all = selected.length === sources.length
  return (
    <Dialog title="从独立会话添加" close={close}>
      <p className="subtitle">
        {sources.length
          ? '选择已有分析报告，确认方案后可在来源会话继续修改。'
          : '暂无可添加的待审批报告。已在草稿或任务中的报告不会重复显示。'}
      </p>
      <div className="relay-picker">
        {sources.map(({ report, session, project }) => (
          <div key={report.id}>
            <label>
              <input
                type="checkbox"
                checked={chosen.has(report.id)}
                onChange={() => {
                  const next = new Set(chosen)
                  if (!next.delete(report.id)) next.add(report.id)
                  choose(next)
                }}
              />
              <span className="report-icon">
                <FileText size={18} />
              </span>
              <strong>
                {session.title}
                <small title={report.path}>{report.path}</small>
              </strong>
              <ProjectIcon id={project.id} />
              <span className="report-project" title={project.name}>
                {project.name}
              </span>
            </label>
            <button aria-label={'预览 ' + report.path} onClick={() => preview([report])}>
              <Eye size={16} />
            </button>
          </div>
        ))}
      </div>
      <footer className="report-picks">
        {sources.length > 0 && (
          <button onClick={() => choose(new Set(all ? [] : sources.map((s) => s.report.id)))}>
            {all ? '取消全选' : '全选'}
          </button>
        )}
        <button onClick={close}>取消</button>
        <button
          className="primary"
          disabled={!selected.length}
          onClick={() => add(selected.map((s) => s.report.path))}
        >
          添加 {selected.length} 份报告
        </button>
      </footer>
    </Dialog>
  )
}
