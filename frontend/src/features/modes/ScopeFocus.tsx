import { useFocusMode } from '../../components/shell/preferences'
import { useState, useEffect, useRef } from 'react'
import { Moon, Sun, ChevronDown, Check } from 'lucide-react'
import './scopeFocus.css'

export default function ScopeFocus() {
  const [shown, toggle] = useState(false),
    [focused, set] = useFocusMode()
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    function close(e: KeyboardEvent | PointerEvent) {
      if (
        e instanceof KeyboardEvent
          ? e.key === 'Escape'
          : e.target instanceof Node && !ref.current?.contains(e.target)
      )
        toggle(false)
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', close)
    }
  }, [])
  return (
    <div className="mode-focuser" ref={ref}>
      <button
        className="mode-quiet"
        onClick={() => toggle(!shown)}
        aria-expanded={shown}
        aria-pressed={focused}
      >
        {focused ? <Moon size={15} /> : <Sun size={15} />}
        {focused ? '专注中' : '随时查看'}
        <ChevronDown size={13} />
      </button>
      {shown && (
        <div className="mode-quiet-pop">
          <h4>后台提醒</h4>
          {(
            [
              [true, '在工作间隙提示', '标记已查看或发送后再提示'],
              [false, '随时显示摘要', '持续显示需要你决定的事项'],
            ] as const
          ).map(([v, name, detail]) => (
            <button
              key={name}
              onClick={() => {
                set(v)
                toggle(false)
              }}
            >
              <span>
                <b>{name}</b>
                <small>{detail}</small>
              </span>
              {focused === v && <Check size={16} />}
            </button>
          ))}
          <p>整批任务都在等你的决定时，原位提醒一次。</p>
        </div>
      )}
    </div>
  )
}
