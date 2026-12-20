import { useRef, useState } from 'react'
import { Copy, FileText } from 'lucide-react'
import type { Project, Report } from '../contracts/argus.js'
import type { Navigation } from './useNavigation.js'
import './report.css'

type Props = { report: Report; project: Project; nav: Navigation }
export function ReportCard({ report, project, nav }: Props) {
  const path = useRef<HTMLInputElement>(null)
  const [notice, show] = useState('')
  async function copy() {
    const result = await nav.copyReportPath(report.sessionId, report.id)
    if (!result || result !== report.path) {
      show('未取得模拟路径，仍可查看报告。')
      return
    }
    path.current?.select()
    show('已选中模拟路径，系统剪贴板未更改。')
  }
  return (
    <section className="report-card" aria-label={'分析报告 v' + report.version}>
      <div className="report-line">
        <span className="report-icon">
          <FileText size={20} />
        </span>
        <div className="report-file">
          <strong>{report.path.split('\\').at(-1)}</strong>
          <input aria-label="模拟报告路径" ref={path} value={report.path} readOnly />
        </div>
        <button disabled={nav.disabled || !nav.online} onClick={copy}>
          <Copy size={15} />
          复制模拟路径
        </button>
      </div>
      {notice && <small role="status">{notice}</small>}
      <details>
        <summary>
          {project.name} · 分析报告 v{report.version} · 基线 {report.baseRevision}
        </summary>
        <p>
          会话 {report.sessionId} · 线程 {report.threadId} · 轮次 {report.turnId}
        </p>
        <pre>{report.markdown}</pre>
      </details>
    </section>
  )
}
