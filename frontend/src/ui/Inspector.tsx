import { useLayoutEffect, useRef } from 'react'
import { Eye, FileCode2, X } from 'lucide-react'
import { fileIn, lineDiff, lines, verificationText, type Repair } from '../client/results.js'
import { Dropdown } from './Dropdown.js'
import './inspector.css'

export type InspectorView = { turnId: string; path: string; tab: 'diff' | 'code' | 'verification' }
const keyword =
  /^(?:const|let|return|export|import|from|type|async|await|function|if|else|throw|new|false|true|interface|param|foreach|in|Write-Output)$/
const tokens =
  /(\/\/.*|#.*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\$?[\w]+(?:-Output)?|\d+|<\/?|\/>|=>|[{}()=])/g
export function highlight(text: string, language: string) {
  if (!['TypeScript', 'JavaScript', 'TSX', 'JSX', 'PowerShell'].includes(language)) return text
  return text.split(tokens).map((token, i) => {
    if (!token || i % 2 === 0) return token
    const kind = /^(?:\/\/|#)/.test(token)
      ? 'comment'
      : /^["']/.test(token)
        ? 'string'
        : keyword.test(token)
          ? 'keyword'
          : /^\d+$/.test(token)
            ? 'number'
            : /^[A-Z$]/.test(token)
              ? 'name'
              : /^[a-z]/.test(token)
                ? 'identifier'
                : 'symbol'
    return (
      <span className={'syntax-' + kind} key={i}>
        {token}
      </span>
    )
  })
}

export function Inspector({
  result,
  view,
  onChange,
  close,
}: {
  result: Repair
  view: InspectorView
  onChange: (view: InspectorView) => void
  close: () => void
}) {
  const { tab, path } = view
  const { changes, verification, report } = result
  const change = fileIn(result, path)
  const diff = change ? lineDiff(change) : []
  const source = change && (change.after || change.before)
  const choose = (tab: InspectorView['tab']) => onChange({ ...view, tab })
  const dismiss = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => {
    dismiss.current?.focus({ preventScroll: true })
  }, [view.turnId])
  return (
    <section
      className="inspector"
      aria-label="修复详情"
      onKeyDown={(e) => {
        if (e.key === 'Escape' && !e.defaultPrevented) {
          e.preventDefault()
          if (tab === 'code') choose('diff')
          else close()
        }
      }}
    >
      <header>
        <button aria-pressed={tab === 'diff'} onClick={() => choose('diff')}>
          文件变更
        </button>
        {change && (
          <button aria-pressed={tab === 'code'} onClick={() => choose('code')}>
            <FileCode2 size={15} />
            <span>{path.split('/').at(-1)}</span>
          </button>
        )}
        {tab === 'code' && (
          <button aria-label="关闭代码页" onClick={() => choose('diff')}>
            <X size={13} />
          </button>
        )}
        <button aria-pressed={tab === 'verification'} onClick={() => choose('verification')}>
          验证输出
        </button>
        <button className="close-result" ref={dismiss} aria-label="关闭修复详情" onClick={close}>
          <X size={16} />
        </button>
      </header>
      <div className="inspector-context">
        报告 v{report.version} · {result.turnId} · {report.baseRevision}
        <span>
          <Eye size={14} />
          只读
        </span>
      </div>
      {tab !== 'verification' && changes.length > 0 && (
        <div className="source-path">
          <Dropdown
            label="变更文件"
            heading="当前修复轮次"
            busy={false}
            value={path}
            select={(path) => onChange({ ...view, path })}
            options={changes.map((c) => ({ value: c.path, label: c.path }))}
          />
          <small>{change?.language}</small>
        </div>
      )}
      <div key={path} hidden={tab !== 'diff'} className="source-viewport" tabIndex={0}>
        {change && diff.length ? (
          <div className="source-table">
            {diff.map((row, i) => (
              <div className={'source-row ' + row.kind} key={i}>
                <span>{row.old}</span>
                <span>{row.next}</span>
                <i>{row.kind === 'added' ? '+' : row.kind === 'removed' ? '−' : ''}</i>
                <code>{highlight(row.text, change.language)}</code>
              </div>
            ))}
          </div>
        ) : (
          <p>暂无变更</p>
        )}
      </div>
      {tab === 'code' && (
        <div className="source-viewport" tabIndex={0}>
          {change && source ? (
            <div className="source-table">
              {lines(source).map((line, i) => (
                <div className="source-row" key={i}>
                  <span>{i + 1}</span>
                  <code>{highlight(line, change.language)}</code>
                </div>
              ))}
            </div>
          ) : (
            <p>暂无可预览的代码</p>
          )}
        </div>
      )}
      {tab === 'verification' && (
        <div className="verify-log">
          <h3 className={'test-state ' + verification.status}>
            {verificationText[verification.status]}
          </h3>
          {verification.command && <pre>{verification.command}</pre>}
          <p>
            {verification.output ||
              (result.status === 'waiting' ? '等待本轮命令许可。' : '暂无验证输出。')}
          </p>
        </div>
      )}
    </section>
  )
}
