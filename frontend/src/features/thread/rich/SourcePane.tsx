import { memo, useMemo } from 'react'
import { ChevronRight, Eye, FileCode2, Files, X } from 'lucide-react'
import type { SourceFile } from './sourceRefs'
import { highlightSource, languageFor } from './sourceSyntax'
import './sourcePane.css'

type Props = {
  file: SourceFile
  showChanges: boolean
  close: () => void
}

// Use ordinary text nodes, even for HTML sources. Each logical line keeps its
// own non-selectable number even when the code wraps.
const Lines = memo(function Lines({ file }: { file: SourceFile }) {
  const rows = useMemo(() => highlightSource(file.path, file.content), [file.path, file.content])
  return (
    <pre
      tabIndex={0}
      aria-label="源代码"
      className="sp-lines"
      style={{ '--gutter': Math.max(2, String(rows.length).length) + 'ch' } as React.CSSProperties}
    >
      {rows.map((row, i) => (
        <code key={i}>
          <span className="sp-index" aria-hidden="true">
            {i + 1}
          </span>
          <span
            className="sp-text"
            style={
              {
                '--indent': Math.min(14, 2 + (row[0]?.text.match(/^ */)?.[0].length ?? 0)) + 'ch',
              } as React.CSSProperties
            }
          >
            {row.map(({ kind, text }, j) => (
              <span key={j} className={'sp-' + kind}>
                {text}
              </span>
            ))}
          </span>
        </code>
      ))}
    </pre>
  )
})

export default function SourcePane({ file, showChanges, close }: Props) {
  const parts = file.path.split(/[\\/]/)
  const name = parts.at(-1)!
  return (
    <aside className="sp-pane" aria-label="代码预览">
      <header className="sp-bar">
        {showChanges && (
          <button type="button" className="sp-back" onClick={close}>
            <Files size={16} />
            文件变更
          </button>
        )}
        <div className="sp-tab" aria-current="page">
          <FileCode2 size={17} />
          <strong className="ellipsis" title={file.path}>
            {name}
          </strong>
          <button type="button" title="关闭代码预览" aria-label="关闭代码预览" onClick={close}>
            <X size={15} />
          </button>
        </div>
        <span className="sp-readonly">
          <Eye size={14} />
          只读
        </span>
      </header>
      <div className="sp-meta">
        <div className="sp-path" title={file.path}>
          {parts.length > 4 && <span>…</span>}
          {parts.slice(-4).map((part, i) => (
            <span key={i}>
              <ChevronRight size={13} />
              {part}
            </span>
          ))}
        </div>
        <span className="sp-lang">{languageFor(name)}</span>
      </div>
      <Lines key={file.path} file={file} />
    </aside>
  )
}
