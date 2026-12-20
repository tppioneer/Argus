import { type FormEvent, type ReactNode, useState, useEffect, useRef } from 'react'
import {
  Check,
  ChevronRight,
  FileCheck2,
  Files,
  GitCommitHorizontal,
  Maximize2,
  Minimize2,
  RotateCcw,
  Undo2,
  X,
} from 'lucide-react'
import type { Session } from './store'
import { diffs, files, patches } from './changeData'
import './changes.css'

type ChangesProps = {
  session: Session
  onClose: () => void
  onUpdate: (patch: Partial<Session>) => void
  toast: (message: string) => void
  onConfigure: () => void
  focusFile?: { index: number; t: number } | null
  signal?: () => void
}
type ModalProps = { children: ReactNode; label: string; onClose: () => void; large?: boolean }

const total = files.reduce((sum, x) => ({ add: sum.add + x.add, del: sum.del + x.del }), {
  add: 0,
  del: 0,
})

export function LanguageIcon({ index }: { index: number }) {
  if (index === 0)
    return (
      <svg
        viewBox="0 0 26 26"
        className="changes-react"
        width="19"
        height="19"
        aria-hidden="true"
        fill="none"
      >
        <circle cx="13" cy="13" r="2.15" fill="currentColor" />
        {[0, 60, 120].map((angle) => (
          <ellipse
            key={angle}
            cx="13"
            cy="13"
            rx="12"
            ry="4.65"
            stroke="currentColor"
            strokeWidth="1.65"
            transform={'rotate(' + angle + ' 13 13)'}
          />
        ))}
      </svg>
    )
  return index === 1 ? <i className="changes-ts">TS</i> : <i className="changes-env">#</i>
}

function Summary({ stats }: { stats: typeof total }) {
  return (
    <span className="changes-count">
      <span>+{stats.add}</span>
      <span>−{stats.del}</span>
    </span>
  )
}

function Code({ code }: { code: string }) {
  const parts = code.split(
    /('[^']*'|"[^"]*"|#.*|\b(?:export|const|function|type|return|import|from|as)\b|=>|\b\w+(?=\()|\b[A-Z]\w*\b|\b(?:onClick|className|div|providers|clientId|clientSecret)\b)/g,
  )
  return parts.map((token, i) => {
    if (!(i % 2)) return token
    const kind = /^["']/.test(token)
      ? 'string'
      : token.startsWith('#')
        ? 'comment'
        : /^(export|const|function|type|import|from|as|return|=>)$/.test(token)
          ? 'keyword'
          : /^\(/.test(parts[i + 1])
            ? 'function'
            : /^[A-Z]|^div$/.test(token)
              ? 'tag'
              : 'property'
    return (
      <span className={'changes-' + kind} key={i}>
        {token}
      </span>
    )
  })
}

function Patch({ index }: { index: number }) {
  return (
    <div className="changes-patch">
      {patches[index].map(({ sign, number, code }, i) => (
        <div
          key={i}
          className={
            'changes-line ' + (sign === '+' ? 'changes-add' : sign === '-' ? 'changes-del' : '')
          }
        >
          <span>{number}</span>
          <span>{sign}</span>
          <code>
            <Code code={code} />
          </code>
        </div>
      ))}
    </div>
  )
}

function Modal({ children, label, onClose, large }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    d.showModal()
    d.querySelector('textarea')?.focus()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className={'changes-modal ' + (large ? 'changes-large' : 'changes-small')}
      aria-label={label}
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose()
      }}
    >
      {children}
    </dialog>
  )
}

function Panel({
  session,
  onClose,
  onUpdate,
  toast,
  focusFile,
  signal,
  onConfigure,
}: ChangesProps) {
  const viewed = session.viewed || []
  function toggleViewed(i: number) {
    if (viewed.includes(i)) onUpdate({ viewed: viewed.filter((j) => j !== i) })
    else {
      onUpdate({ viewed: [...viewed, i] })
      signal?.()
    }
  }
  const [expanded, setExpanded] = useState([true, false, false])
  const [zoom, setZoom] = useState(false)
  const [discarding, setDiscarding] = useState(false)
  const rows = useRef<(HTMLDivElement | null)[]>([])
  const scroller = useRef<HTMLDivElement>(null)
  const snapshot = session.handoff?.stage === 'sent'
  const isDemo =
    snapshot ||
    session.id === 's0' ||
    session.handoff?.stage === 'active' ||
    session.handoff?.stage === 'quota' ||
    session.handoff?.stage === 'continued'
  const changes = isDemo && !session.committed && !session.discarded

  useEffect(() => {
    if (!changes || !focusFile) return
    setExpanded((prev) => prev.map((open, i) => i === focusFile.index || open))
    const handle = requestAnimationFrame(() => {
      const row = rows.current[focusFile.index]
      if (row && scroller.current)
        scroller.current.scrollTo({ top: row.offsetTop - 14, behavior: 'smooth' })
    })
    return () => cancelAnimationFrame(handle)
  }, [focusFile, changes])

  const apply = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    onUpdate({ discarded: true })
    toast('已撤销全部变更')
    setDiscarding(false)
  }
  const closeSheet = () => setDiscarding(false)
  const panel = (
    <div className="changes-shell">
      <div className="changes-top">
        <h2>{snapshot ? '交接时的变更' : '文件变更'}</h2>
        <span className="changes-qty">{changes ? files.length : 0}</span>
        {changes && <Summary stats={total} />}
        <button
          onClick={() => setZoom(!zoom)}
          title={zoom ? '退出放大' : '放大查看'}
          aria-label={zoom ? '退出放大' : '放大查看'}
        >
          {zoom ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
        </button>
        <button onClick={onClose} title="关闭文件变更" aria-label="关闭文件变更">
          <X size={18} />
        </button>
      </div>
      {changes ? (
        <>
          <div className="changes-body" ref={scroller}>
            {files.map((file, i) => (
              <div
                className="changes-file"
                key={file.name}
                ref={(el) => {
                  rows.current[i] = el
                }}
              >
                <div className="th-file-name">
                  <button
                    className="changes-heading"
                    aria-expanded={expanded[i]}
                    title={[diffs[i].path, file.name].filter(Boolean).join('/')}
                    onClick={() =>
                      setExpanded((prev) => prev.map((open, j) => (i === j ? !open : open)))
                    }
                  >
                    <ChevronRight className="changes-caret" size={14} />
                    <LanguageIcon index={i} />
                    <strong>{file.name}</strong>
                    {diffs[i].path && <span className="changes-path">{diffs[i].path}</span>}
                    <Summary stats={file} />
                  </button>
                  {!snapshot && (expanded[i] || viewed.includes(i)) && (
                    <button
                      className="th-seen"
                      aria-label={
                        viewed.includes(i) ? '取消标记 ' + file.name : '标记已查看 ' + file.name
                      }
                      aria-pressed={viewed.includes(i)}
                      onClick={() => toggleViewed(i)}
                    >
                      <span>{viewed.includes(i) && <Check size={10} />}</span>已查看
                    </button>
                  )}
                </div>
                {expanded[i] && <Patch index={i} />}
              </div>
            ))}
          </div>
          {snapshot ? (
            <p className="changes-snapshot">只读快照 · 后续改动请前往接手会话查看</p>
          ) : (
            <div className="changes-actions">
              <button onClick={() => setDiscarding(true)}>
                <Undo2 size={15} />
                撤销全部
              </button>
              <button
                className="changes-primary"
                disabled={!!session.handoff && session.mode === '只读模式'}
                onClick={() => {
                  setZoom(false)
                  onConfigure()
                }}
              >
                <GitCommitHorizontal size={17} />
                提交更改
              </button>
            </div>
          )}
        </>
      ) : (
        <div className="changes-empty">
          {isDemo && session.committed ? <FileCheck2 size={30} /> : <Files size={30} />}
          <strong>
            {!isDemo ? '暂无文件变更' : session.committed ? '已提交 3 个文件' : '已撤销全部变更'}
          </strong>
          {isDemo && session.committed && <p>{session.commitMessage}</p>}
          {isDemo && !snapshot && (
            <button
              onClick={() => {
                onUpdate({ committed: false, discarded: false, commitMessage: '' })
                toast('已恢复示例变更')
              }}
            >
              <RotateCcw size={14} />
              恢复示例变更
            </button>
          )}
        </div>
      )}
    </div>
  )
  return (
    <section className="changes" aria-label="文件变更">
      {zoom ? (
        <Modal large onClose={() => setZoom(false)} label="文件变更">
          {panel}
        </Modal>
      ) : (
        panel
      )}
      {discarding && (
        <Modal onClose={closeSheet} label="撤销全部变更">
          <form onSubmit={apply}>
            <h2>撤销全部变更？</h2>
            <p>将移除当前会话中 {files.length} 个文件的示例变更。</p>
            <div className="changes-actions">
              <button type="button" onClick={closeSheet}>
                取消
              </button>
              <button className="changes-danger">确认撤销</button>
            </div>
          </form>
        </Modal>
      )}
    </section>
  )
}

export default function Changes(props: ChangesProps) {
  return <Panel {...props} key={props.session.id} />
}
