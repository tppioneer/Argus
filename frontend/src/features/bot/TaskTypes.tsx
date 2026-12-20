import { type ReactNode, useEffect, useRef, useId } from 'react'
import { Bug } from 'lucide-react'
import github from '@lobehub/icons-static-svg/icons/github.svg'
export function ServerIcon({ name, size = 20 }: { name: string; size?: number }) {
  if (name === 'GitHub MCP') return <img src={github} width={size} height={size} alt="" />
  if (name === 'DTS MCP') return <Bug color="#e88418" size={size} />
  if (name === 'Jira MCP')
    return (
      <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
        <path fill="#2684ff" d="M1 12 12 1l11 11-11 11zm7 0 4 4 4-4-4-4z" fillRule="evenodd" />
        <path fill="#0655c9" d="m12 1 4 4-8 7-3-4zM12 23l-4-4 8-7 3 4z" />
      </svg>
    )
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path
        fill="#e24329"
        d="M.6 12.6 3.8 2c.2-.6 1-.6 1.2 0l2.7 7h8.6L19 2c.2-.6 1-.6 1.2 0l3.2 10.6q.6 2-1.1 3.2L12 23 1.7 15.8Q0 14.6.6 12.6"
      />
      <path fill="#fc6d26" d="M.6 12.6 7.7 9 12 23 1.7 15.8Zm22.8 0L16.3 9 12 23l10.3-7.2Z" />
      <path
        fill="#fca326"
        d="M.6 12.6 12 23 1.7 15.8Q0 14.6.6 12.6Zm22.8 0L12 23l10.3-7.2q1.7-1.2 1.1-3.2Z"
      />
    </svg>
  )
}
export function Dialog({
  close,
  children,
  kind = '',
}: {
  close: () => void
  children: ReactNode
  kind?: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const d = ref.current
    if (!d) return
    const title = d.querySelector('h2')
    if (title) {
      title.id ||= id
      d.setAttribute('aria-labelledby', title.id)
    }
    d.showModal()
    return () => d.close()
  }, [id])
  return (
    <dialog
      className={'tt-dialog ' + kind}
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div>{children}</div>
    </dialog>
  )
}
