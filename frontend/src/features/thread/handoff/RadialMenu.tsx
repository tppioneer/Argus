import { useEffect, useRef, useState, type RefObject } from 'react'
import { ArrowRightLeft, GitCommitHorizontal, Zap } from 'lucide-react'
import type { PublishSettings } from './publish'
import './wheel.css'

export type ActionKind = 'switch' | 'commit'
type Props = {
  trigger: RefObject<HTMLButtonElement | null>
  choose: (action: ActionKind, edit?: boolean) => void
  paused: boolean
  saved?: PublishSettings
  empty: boolean
  blocked: string
}

// The trigger stays in place while the two half rings expand around it.
// Hover never moves focus or starts an action. Clicking pins the ring for touch and keyboard use.
export function RadialMenu({ trigger, choose, paused, saved, blocked, empty }: Props) {
  const [mode, setMode] = useState<'closed' | 'hover' | 'pinned'>('closed')
  const open = mode !== 'closed'
  const area = useRef<HTMLDivElement>(null)
  const timer = useRef<number | undefined>(undefined)
  const clear = () => window.clearTimeout(timer.current)
  const close = () => {
    clear()
    setMode('closed')
  }

  useEffect(() => clear, [])
  useEffect(() => {
    if (!open) return
    const outside = (e: Event) => {
      if (!area.current?.contains(e.target as Node)) close()
    }
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.isComposing) return
      e.preventDefault()
      e.stopPropagation()
      const restore = area.current?.contains(document.activeElement)
      close()
      if (restore) trigger.current?.focus({ preventScroll: true })
    }
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('focusin', outside, true)
    document.addEventListener('keydown', escape, true)
    return () => {
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('focusin', outside, true)
      document.removeEventListener('keydown', escape, true)
    }
  }, [open])

  function launch(kind: ActionKind, edit = false) {
    close()
    choose(kind, edit)
  }

  return (
    <div
      className="qa-anchor"
      ref={area}
      onPointerEnter={(e) => {
        clear()
        if (!open && e.pointerType === 'mouse' && !e.buttons)
          timer.current = window.setTimeout(() => setMode('hover'), 150)
      }}
      onPointerLeave={() => {
        clear()
        if (mode === 'hover') timer.current = window.setTimeout(close, 240)
      }}
    >
      <button
        className={'qa-fab' + (paused ? ' qa-lit' : '')}
        type="button"
        aria-label="快捷操作"
        aria-expanded={open}
        aria-controls={open ? 'qa-actions' : undefined}
        ref={trigger}
        aria-describedby={open ? 'qa-commit-help' : undefined}
        onClick={(event) => {
          if (event.ctrlKey && event.button === 0) return launch('commit', true)
          clear()
          setMode(mode === 'pinned' ? 'closed' : 'pinned')
        }}
      >
        <Zap size={22} aria-hidden="true" fill="currentColor" />
      </button>
      {open && (
        <div className="qa-wheel" id="qa-actions" role="group" aria-label="会话快捷操作">
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => launch('switch')}
            onFocus={() => setMode('pinned')}
          >
            <ArrowRightLeft size={20} />
            切换 Agent
          </button>
          <button
            type="button"
            aria-haspopup={saved && !blocked ? undefined : 'dialog'}
            className={saved && !blocked ? 'qa-saved-action' : undefined}
            disabled={empty}
            aria-describedby="qa-commit-help"
            onClick={(event) => launch('commit', event.ctrlKey)}
            onFocus={() => setMode('pinned')}
          >
            <GitCommitHorizontal size={22} />
            {empty
              ? '无可提交变更'
              : !saved
                ? '提交代码'
                : blocked
                  ? '提交配置'
                  : saved.method === 'push'
                    ? '提交并推送'
                    : '提交并创建 MR'}
          </button>
          <div className="qa-publish-tip" role="tooltip" id="qa-commit-help">
            <strong>
              {saved ? (
                <>
                  git {saved.method}
                  <span>→</span>
                  <b>
                    {saved.method === 'push' ? 'origin/' : ''}
                    {saved.target}
                  </b>
                </>
              ) : (
                '提交代码'
              )}
            </strong>
            {saved?.rebase && <div className="qa-tip-rebase">提交前同步目标分支 · rebase</div>}
            <div>
              {blocked
                ? empty
                  ? blocked
                  : '当前无法发送，可编辑配置'
                : saved
                  ? '单击发送到当前会话'
                  : '单击选择 git push 或 git mr'}
            </div>
            <div>
              <kbd>Ctrl</kbd> + 鼠标左键<span>重新配置</span>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
