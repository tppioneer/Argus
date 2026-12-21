import { defaults } from '../client/actions.js'
import { previewNotice } from '../client/links.js'
import { agentName } from '../client/agents.js'
import { useRef, useState } from 'react'
import { ArrowUpRight, Copy, FileText } from 'lucide-react'
import type { Project, Report } from '../contracts/argus.js'
import type { Navigation } from './useNavigation.js'
import { Dialog } from './Controls.js'
import './report.css'

type Props = { report: Report; project: Project; nav: Navigation }

// The Mock report contract emits only headings, lists and paragraphs. All
// content remains text; no HTML, image fetches, links or local file reads.
export function Markdown({ report }: { report: Report }) {
  const text = report.markdown
  const lines = text.split(/\r?\n/)
  const nodes = []
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!
    if (line.startsWith('## ')) nodes.push(<h4 key={i}>{line.slice(3)}</h4>)
    else if (line.startsWith('# ')) nodes.push(<h3 key={i}>{line.slice(2)}</h3>)
    else if (line.startsWith('- ')) {
      const start = i
      const files = []
      while (lines[i]?.startsWith('- ')) {
        files.push(
          <li key={i}>
            <code>{lines[i]!.slice(2)}</code>
          </li>,
        )
        i++
      }
      nodes.push(<ul key={start}>{files}</ul>)
      i--
    } else if (line.trim()) nodes.push(<p key={i}>{line}</p>)
  }
  return (
    <div className="report-text">
      {report.replaces?.note && (
        <>
          <h4>对 v{report.replaces.version} 的补充要求</h4>
          <p className="revision-note">{report.replaces.note}</p>
        </>
      )}
      {nodes}
    </div>
  )
}

function PathControl({
  report,
  nav,
  dialog = false,
}: Omit<Props, 'project'> & { dialog?: boolean }) {
  const apps = nav.state.openWith ?? defaults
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
    <>
      <div className="report-file">
        {dialog ? (
          <strong>模拟报告路径</strong>
        ) : (
          <button
            className="report-external"
            title={'用 ' + apps.md + ' 打开'}
            onClick={() => show(previewNotice(apps, 'md', report.path))}
          >
            {report.path.split('\\').at(-1)}
            <ArrowUpRight size={13} />
          </button>
        )}
        <input
          aria-label="模拟报告路径"
          title={report.path}
          ref={path}
          value={report.path}
          readOnly
        />
        {notice && <small role="status">{notice}</small>}
      </div>
      <button disabled={nav.disabled || !nav.online} onClick={copy}>
        <Copy size={15} />
        复制模拟路径
      </button>
    </>
  )
}
export function ReportCard({ report, project, nav }: Props) {
  const [preview, setPreview] = useState(false)
  return (
    <section className="report-card" aria-label={'分析报告 v' + report.version}>
      <div className="report-line">
        <span className="report-icon">
          <FileText size={20} />
        </span>
        <PathControl report={report} nav={nav} />
        <button className="view-report" onClick={() => setPreview(true)}>
          查看报告
        </button>
      </div>
      <details>
        <summary>
          {project.name} · 分析报告 v{report.version} · 基线 {report.baseRevision}
        </summary>
        <Markdown report={report} />
      </details>
      {preview && (
        <Dialog
          title={report.path.split('\\').at(-1) ?? '分析报告'}
          close={() => setPreview(false)}
        >
          <div className="report-scroll" tabIndex={0}>
            <div className="report-origin">
              {project.path} · {project.branch} ·{' '}
              {agentName(
                nav.state.sessions.find((s) => s.id === report.sessionId)?.agentId ?? 'codex',
              )}
            </div>
            <Markdown report={report} />
          </div>
          <footer className="report-line">
            <PathControl report={report} nav={nav} dialog />
            <button className="primary" onClick={() => setPreview(false)}>
              完成
            </button>
          </footer>
        </Dialog>
      )}
    </section>
  )
}
