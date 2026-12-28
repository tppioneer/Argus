import {
  CircleAlert,
  CircleCheck,
  LoaderCircle,
  MessageCircleQuestion,
  ShieldQuestion,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

// A restored snapshot isn't a new completion. Only flash for a new reply
// observed while the row is mounted.
export function RailState({
  state,
  pending,
  count,
  completion,
}: {
  state: string
  pending?: 'permission' | 'reply'
  count?: number
  completion?: string
}) {
  const last = useRef(completion)
  const [done, flash] = useState(false)
  useEffect(() => {
    const changed = last.current !== completion
    last.current = completion
    flash(!!completion && changed)
    if (changed && completion) {
      const timer = window.setTimeout(() => flash(false), 8500)
      return () => window.clearTimeout(timer)
    }
    return undefined
  }, [completion])
  const icon =
    pending === 'permission'
      ? ([ShieldQuestion, '等待授权', 'wait'] as const)
      : pending
        ? ([MessageCircleQuestion, '等待回复', 'wait'] as const)
        : ['starting', 'running', 'steering', 'stopping'].includes(state)
          ? ([LoaderCircle, '运行中', 'run'] as const)
          : state === 'failed'
            ? ([CircleAlert, '执行失败', 'error'] as const)
            : done
              ? ([CircleCheck, '已完成', 'done'] as const)
              : undefined
  if (!icon && !count && state !== 'waiting_model') return null
  const [Icon, label, kind] = icon ?? []
  return (
    <>
      {count && !Icon ? (
        <small title="排队中">排队 {count}</small>
      ) : state === 'waiting_model' ? (
        <small>排队中</small>
      ) : null}
      {Icon && (
        <Icon role="img" size={15} aria-label={label} className={'rail-' + kind}>
          <title>
            {label}
            {count ? ' · 排队 ' + count : ''}
          </title>
        </Icon>
      )}
    </>
  )
}
