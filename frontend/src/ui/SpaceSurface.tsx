import { useEffect, type ReactNode } from 'react'
import { Archive, ArrowLeft, GitBranch } from 'lucide-react'
import './space.css'
export function SpaceSurface({
  children,
  close,
  busy,
  title = '回收空间',
}: {
  children: ReactNode
  close: () => void
  busy: boolean
  title?: string
}) {
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.key === 'Escape' &&
        !busy &&
        !e.defaultPrevented &&
        !document.querySelector('dialog[open],[role=listbox]')
      )
        close()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [busy, close])
  return (
    <section className="space-page" aria-label={title}>
      <header className="toolbar">
        <button disabled={busy} onClick={close}>
          <ArrowLeft size={15} />
          返回
        </button>
        {title}
      </header>
      <div className="space-content">{children}</div>
    </section>
  )
}
export function SpaceBanner({
  title,
  detail,
  children,
}: {
  title: ReactNode
  detail: ReactNode
  children?: ReactNode
}) {
  return (
    <section className="space-summary">
      <span className="storage-icon">
        <Archive size={28} />
      </span>
      <div>
        <strong>{title}</strong>
        <small>{detail}</small>
      </div>
      <div className="space-action">{children}</div>
    </section>
  )
}
export function SpaceEntry({
  title,
  branch,
  reason,
  children,
  amount,
}: {
  title: string
  branch: string
  reason: string
  children: ReactNode
  amount?: ReactNode
}) {
  return (
    <label className="storage-entry">
      {children}
      <span title={title}>
        <strong>{title}</strong>
      </span>
      <small title={branch}>
        <GitBranch size={13} />
        {branch}
      </small>
      {amount}
      <small title={reason}>{reason}</small>
    </label>
  )
}
