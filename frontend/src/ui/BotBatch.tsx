import { useLayoutEffect, useRef, useState } from 'react'
import {
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CircleCheck,
  FileCheck2,
  FileText,
  ListChecks,
  ShieldCheck,
} from 'lucide-react'
import { agentFor, agentName, isAutomatic } from '../client/agents.js'
import { batchMarkdown } from '../client/batchResults.js'
import { batchOverview } from '../client/overview.js'
import { markdownPath } from '../client/relay.js'
import { waitingFor } from '../client/pool.js'
import type { RelayBatch, Report } from '../contracts/argus.js'
import type { Navigation } from './useNavigation.js'
import { Dialog } from './Controls.js'
import { ProjectQuestion } from './ProjectQuestion.js'
import { ProjectIcon } from './Workspace.js'

export function BotBatch({
  batch,
  nav,
  read,
}: {
  batch: RelayBatch
  nav: Navigation
  read: (reports: Report[]) => void
}) {
  const { state, disabled } = nav
  const { rows } = batchOverview(state, batch)
  const files = rows.flatMap((row) => (row.report ? [row.report] : []))
  const count = rows.filter((row) => row.result).length
  const complete = count === rows.length
  const missing = rows.filter((row) => !row.task.projectId).length
  const [expanded, expand] = useState('')
  const [summary, show] = useState('')
  const detail = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (expanded) detail.current?.scrollIntoView({ block: 'nearest' })
  }, [expanded])
  return (
    <>
      <p>
        {missing
          ? '请为 ' + missing + ' 项选择项目，其余任务独立处理。'
          : complete
            ? '已收齐 ' + count + ' 个会话的结果，可以一起核对文件和测试。'
            : batch.reply}
      </p>
      <div className="relay-list">
        <header>
          {complete ? <FileCheck2 size={17} /> : <ListChecks size={17} />}
          {missing ? '待选项目 · ' + missing : complete ? '修改结果' : '任务进度'}
          <small>{count ? '已回传 ' + count + ' / ' + rows.length : rows.length + ' 项'}</small>
          {files.length > 0 && (
            <button className="bot-read" onClick={() => read(files)}>
              <FileText size={15} />
              查看报告 · {files.length}
            </button>
          )}
        </header>
        {rows.map((row) => {
          const { task, session, report, result, status, held, index } = row
          if (!task.projectId)
            return (
              <div className="relay-item" key={index}>
                <ProjectQuestion row={row} nav={nav} />
              </div>
            )
          const project = state.projects.find((p) => p.id === task.projectId)
          const opened = result?.turnId === expanded
          const passed = result?.verification.status === 'passed'
          return (
            <div key={index} className="relay-item">
              <div className="relay-row">
                <ProjectIcon id={task.projectId} />
                <div>
                  <strong title={task.source}>{session?.title || task.source}</strong>
                  <small>
                    {task.analysisTurnId && markdownPath(task.source) && '外来报告 · 独立会话 · '}
                    {project?.name} · {agentName(session?.agentId ?? agentFor(task.modelId))} ·{' '}
                    {held
                      ? '待决定项积压，暂缓轮询'
                      : isAutomatic(task.modelId)
                        ? state.relay?.paused
                          ? '等待手动继续'
                          : waitingFor(task.schedule?.waiting)
                        : task.modelId}
                    {session?.workspace && ' · ' + session.workspace.branch}
                    {session && ' · ' + session.id}
                    {report && ' · 方案 v' + report.version}
                  </small>
                </div>
                <span className={status.startsWith('待') ? 'attention' : passed ? 'ok' : ''}>
                  {held ? '暂缓派发' : status}
                </span>
                {result ? (
                  <button
                    aria-expanded={opened}
                    onClick={() => expand(opened ? '' : result.turnId)}
                  >
                    {opened ? '收起结果' : '查看结果'}
                    {opened ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                  </button>
                ) : (
                  session && (
                    <button disabled={disabled} onClick={() => nav.locate(session)}>
                      {report ? '查看方案' : '打开会话'}
                      <ArrowUpRight size={13} />
                    </button>
                  )
                )}
              </div>
              {opened && result && session && report && (
                <div className="batch-outcome" ref={detail}>
                  <section>
                    <p>
                      方案 v{result.reportVersion} · 本次变更 {result.changes.length} 个文件
                    </p>
                    <ul>
                      {result.changes.map((file) => (
                        <li key={file.path}>
                          <code>{file.path}</code>
                        </li>
                      ))}
                    </ul>
                    <p className={passed ? 'ok' : ''}>
                      {passed && <CircleCheck size={14} />}
                      {result.verification.output}
                    </p>
                  </section>
                  <div>
                    <button onClick={() => read([report])}>
                      <FileText size={14} />
                      {report.path.split(/[\\/]/).at(-1)}
                    </button>
                    <button disabled={disabled} onClick={() => nav.locate(session)}>
                      打开会话 <ArrowUpRight size={14} />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )
        })}
        <footer>
          {complete ? (
            <>
              <CircleCheck size={14} />
              结果来自各任务会话
            </>
          ) : (
            <>
              <ShieldCheck size={14} />
              未确认的任务保持只读，修改和验证分别授权。
            </>
          )}
          {count > 0 && (
            <button className="bot-read" onClick={() => show(batchMarkdown(state, rows))}>
              查看全部结果 <ChevronRight size={14} />
            </button>
          )}
        </footer>
      </div>
      {summary && (
        <Dialog title="results.md" close={() => show('')}>
          <pre className="bot-original" tabIndex={0} aria-label="批次结果">
            {summary}
          </pre>
          <footer className="bot-pages">
            <small>模拟 Markdown · 仅预览</small>
            <button className="primary" onClick={() => show('')}>
              完成
            </button>
          </footer>
        </Dialog>
      )}
    </>
  )
}
