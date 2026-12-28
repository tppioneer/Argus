import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import './availability-hint.css'

const help: Record<string, [string, string]> = {
  identity: [
    '当前 Codex 身份与原会话记录不一致。',
    '核对原登录账号和配置目录，再回到会话重试恢复。',
  ],
  profile: ['当前 Codex 配置目录与原会话不同。', '切回原配置目录，再回到会话重试恢复。'],
  missing: ['Codex 当前未找到或未加载原会话。', '在 Codex 确认原会话可见，再回到 Argus 重试恢复。'],
  unavailable: [
    '暂时无法读取原会话，原因尚未确认。',
    '在会话中重试恢复。若仍失败，请核对 Codex 账号和配置目录。',
  ],
  archived: ['此会话已归档。', '在「归档与回收」中查看或恢复会话。'],
  sourceArchived: ['此会话已在原客户端归档。', '在原客户端取消归档，再到项目页立即同步。'],
  hidden: ['所属项目已隐藏。', '到「管理项目」重新显示该项目。'],
  removed: ['此会话已从 Argus 移除。', '在「管理台面」中移除这条关联。'],
  detached: ['原会话已断开关联。', '核对项目中的会话，再到工作台重新关联。'],
  record: ['当前找不到台面关联的会话。', '核对项目和原会话是否可见，必要时在工作台重新关联。'],
}

export function AvailabilityHint({ reason, children }: { reason?: string; children: ReactNode }) {
  if (!reason) return <>{children}</>
  return (
    <Hint key={reason} lines={help[reason] ?? help.unavailable!}>
      {children}
    </Hint>
  )
}

function Hint({ lines, children }: { lines: [string, string]; children: ReactNode }) {
  const [anchor, show] = useState<HTMLElement | null>(null)
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (!anchor || !box.current) return
    const tip = box.current,
      r = anchor.getBoundingClientRect()
    tip.style.left = Math.max(8, Math.min(r.left, innerWidth - tip.offsetWidth - 8)) + 'px'
    tip.style.top =
      Math.max(
        8,
        r.bottom + tip.offsetHeight + 16 < innerHeight
          ? r.bottom + 8
          : r.top - tip.offsetHeight - 8,
      ) + 'px'
    const hide = () => show(null)
    window.addEventListener('scroll', hide, true)
    window.addEventListener('resize', hide)
    return () => {
      window.removeEventListener('scroll', hide, true)
      window.removeEventListener('resize', hide)
    }
  }, [anchor])
  return (
    <span
      className="availability-hint"
      title=""
      aria-label={lines.join(' ')}
      onPointerEnter={(e) => show(e.currentTarget)}
      onPointerLeave={() => show(null)}
      onPointerCancel={() => show(null)}
    >
      {children}
      {anchor &&
        createPortal(
          <div ref={box} role="tooltip" className="availability-tip">
            <b>{lines[0]}</b>
            <div>{lines[1]}</div>
          </div>,
          anchor.closest('dialog') ?? document.body,
        )}
    </span>
  )
}
