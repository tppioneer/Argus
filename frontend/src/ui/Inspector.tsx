import { ReviewButton, type FileReview } from './Focus.js'
import { useLayoutEffect, useRef, useState } from 'react'
import { Eye, FileCode2, X } from 'lucide-react'
import { fileIn, lineDiff, lines, verificationText, type Repair } from '../client/results.js'
import type { SourceReference } from '../contracts/argus.js'
import { sourceLanguage } from '../client/sources.js'
import { Dropdown } from './Dropdown.js'
import './inspector.css'

export type InspectorView = { turnId: string; path: string; tab: 'diff' | 'code' | 'verification' }
const keyword =
  /^(?:const|let|return|export|import|from|type|async|await|function|if|else|throw|new|false|true|interface|param|foreach|in|Write-Output|class|def|elif|except|finally|for|while|with|try|pass|True|False|None|and|not|or|func|package|struct|var|go|defer|range|switch|case|break|continue|public|static|private|protected|final|void|namespace|using|fn|use|impl|mut|pub|match|enum|null|nil|double|int|string|bool|number|val|fun)$/
const tokens =
  /(\/\/.*|#.*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\$?[\w]+(?:-Output)?|\d+|<\/?|\/>|=>|[{}()=])/g
export function highlight(text: string, language: string) {
  if (language === '纯文本') return text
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

function LineNumber({ value, active, mark }: { value: number; active: boolean; mark: () => void }) {
  return (
    <span>
      <button
        className="line-mark"
        aria-label={'标记第 ' + value + ' 行'}
        aria-pressed={active}
        onClick={mark}
      >
        {value}
      </button>
    </span>
  )
}
export function SourceLines({
  text,
  language,
  initialLine = 0,
}: {
  text?: string
  language: string
  initialLine?: number
}) {
  const viewport = useRef<HTMLDivElement>(null)
  const [marked, mark] = useState(initialLine)
  useLayoutEffect(() => {
    if (initialLine)
      viewport.current
        ?.querySelector('.line-mark[aria-pressed="true"]')
        ?.scrollIntoView({ block: 'center' })
  }, [initialLine])
  return (
    <div ref={viewport} className="source-viewport" tabIndex={0}>
      {text === undefined ? (
        <p role="status">本条消息只提供了路径，没有可预览的代码。</p>
      ) : text ? (
        <div className="source-table">
          {lines(text).map((line, i) => (
            <div className="source-row" key={i}>
              <LineNumber
                value={i + 1}
                active={marked === i + 1}
                mark={() => mark(marked === i + 1 ? 0 : i + 1)}
              />
              <code>{highlight(line, language)}</code>
            </div>
          ))}
        </div>
      ) : (
        <p>暂无可预览的代码</p>
      )}
    </div>
  )
}

export function MessageInspector({
  file,
  close,
  review,
}: {
  file: SourceReference
  close: () => void
  review?: FileReview
}) {
  const dismiss = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => {
    dismiss.current?.focus({ preventScroll: true })
  }, [])
  const language = sourceLanguage(file.path)
  const segments = file.path.split(/[\\/]/)
  return (
    <section
      className="inspector message-inspector"
      aria-label="会话代码"
      onKeyDown={(e) => {
        if (e.key === 'Escape' && !e.defaultPrevented) {
          e.preventDefault()
          close()
        }
      }}
    >
      <header>
        <strong>
          <FileCode2 size={15} />
          <span>{segments.at(-1)}</span>
        </strong>
        <button ref={dismiss} aria-label="关闭会话代码" onClick={close}>
          <X size={14} />
        </button>
        <small>
          <Eye size={14} />
          只读
        </small>
      </header>
      <div className="source-path">
        <span title={file.path}>{segments.join('  ›  ')}</span>
        <small>{language}</small>
      </div>
      <SourceLines text={file.text} language={language} />
      {file.text && review && <ReviewButton file={review} />}
    </section>
  )
}

export function Inspector({
  review,
  readOnlyLabel = '交接时的变更',
  result,
  view,
  onChange,
  close,
}: {
  review?: FileReview
  readOnlyLabel?: string
  result: Repair
  view: InspectorView
  onChange: (view: InspectorView) => void
  close: () => void
}) {
  const { tab, path } = view
  const [line, mark] = useState('')
  const { changes, verification, report } = result
  const change = fileIn(result, path)
  const fileKey = review?.key ?? JSON.stringify([result.turnId, path])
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
      aria-label={review ? '修复详情' : readOnlyLabel}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && !e.defaultPrevented) {
          e.preventDefault()
          if (tab === 'code') choose('diff')
          else close()
        }
      }}
    >
      <header>
        <InspectorTabs tab={tab} choose={choose} path={change ? path : ''} />{' '}
        <button className="close-result" ref={dismiss} aria-label="关闭修复详情" onClick={close}>
          <X size={16} />
        </button>
      </header>
      <div className="inspector-context">
        {review ? '报告' : readOnlyLabel + ' · 报告'} v{report.version} · {result.turnId} ·{' '}
        {report.baseRevision}
        <span>
          <Eye size={14} />
          只读
        </span>
      </div>
      {tab !== 'verification' && changes.length > 0 && (
        <div className="source-path">
          <Dropdown
            label="变更文件"
            heading={review ? '当前修复轮次' : readOnlyLabel}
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
                {row.next ? (
                  <LineNumber
                    value={row.next}
                    active={line === fileKey + ':' + row.next}
                    mark={() =>
                      mark(line === fileKey + ':' + row.next ? '' : fileKey + ':' + row.next)
                    }
                  />
                ) : (
                  <span />
                )}
                <i>{row.kind === 'added' ? '+' : row.kind === 'removed' ? '−' : ''}</i>
                <code>{highlight(row.text, change.language)}</code>
              </div>
            ))}
          </div>
        ) : (
          <p>暂无变更</p>
        )}
      </div>
      {tab === 'code' && change && (
        <SourceLines key={'code:' + path} text={source} language={change.language} />
      )}
      {review && change && tab !== 'verification' && <ReviewButton file={review} />}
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

export function InspectorTabs({
  tab,
  choose,
  path,
  live = false,
}: {
  tab: InspectorView['tab']
  choose: (tab: InspectorView['tab']) => void
  path: string
  live?: boolean
}) {
  return (
    <>
      {' '}
      <button aria-pressed={tab === 'diff'} onClick={() => choose('diff')}>
        文件变更
      </button>
      {path && (
        <button
          aria-label={live ? '查看代码' : undefined}
          aria-pressed={tab === 'code'}
          onClick={() => choose('code')}
        >
          <FileCode2 size={15} />
          <span>{path.split('/').at(-1)}</span>
        </button>
      )}
      {tab === 'code' && (
        <button aria-label={live ? '关闭代码' : '关闭代码页'} onClick={() => choose('diff')}>
          <X size={13} />
        </button>
      )}
      <button aria-pressed={tab === 'verification'} onClick={() => choose('verification')}>
        验证输出
      </button>
    </>
  )
}
