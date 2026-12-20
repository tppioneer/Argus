import {
  isValidElement,
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import {
  X,
  Check,
  Orbit,
  Layers2,
  Component,
  BotMessageSquare,
  ChevronDown,
  Folder,
  Hexagon,
  Asterisk,
  type LucideIcon,
} from 'lucide-react'
import openai from '@lobehub/icons-static-svg/icons/openai.svg'
import claude from '@lobehub/icons-static-svg/icons/claude-color.svg'
import gemini from '@lobehub/icons-static-svg/icons/gemini-color.svg'
import deepseek from '@lobehub/icons-static-svg/icons/deepseek-color.svg'

const providers: Readonly<Record<string, string>> = {
  OpenAI: openai,
  Anthropic: claude,
  Google: gemini,
  DeepSeek: deepseek,
}

type BIconProps = { name?: string; provider?: string; size?: number }

export function BIcon({ name = 'Codex', provider, size = 24 }: BIconProps) {
  const src = provider ? providers[provider] : name === 'Codex' ? openai : undefined
  return src ? (
    <img src={src} alt="" className={src === openai ? 'openai' : ''} width={size} height={size} />
  ) : (
    <BotMessageSquare size={size} />
  )
}

export function ProjectIcon({ icon = 0 }: { icon?: number }) {
  const Icon = [Orbit, Asterisk, Layers2, Component, Hexagon, Folder][icon] ?? Folder
  return (
    <span className={'proj-icon p' + icon} aria-hidden="true">
      {icon === 0 ? (
        <svg width="20" height="20" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="6.7" fill="white" />
          <ellipse
            cx="12"
            cy="12"
            rx="11.8"
            ry="3.9"
            stroke="white"
            strokeWidth="1.6"
            transform="rotate(-33 12 12)"
            fill="none"
          />
        </svg>
      ) : icon === 1 ? (
        <svg width="18" height="18" viewBox="0 0 20 20">
          {Array.from({ length: 12 }, (_, i) => (
            <path
              d="M10 1V6.2"
              strokeWidth="2"
              strokeLinecap="round"
              stroke="white"
              key={i}
              transform={'rotate(' + i * 30 + ' 10 10)'}
            />
          ))}
        </svg>
      ) : (
        <Icon size={17} strokeWidth={2.3} />
      )}
    </span>
  )
}

type IBtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  title: string
  icon: LucideIcon
  size?: number
}

export function IBtn({ title, icon: Icon, size = 17, className = '', ...props }: IBtnProps) {
  return (
    <button
      type="button"
      className={'icon-btn ' + className}
      title={title}
      aria-label={title}
      {...props}
    >
      <Icon size={size} />
    </button>
  )
}

type ModalProps = {
  title: string
  onClose: () => void
  children: ReactNode
  styleName?: string
}

export function Modal({ title, onClose, children, styleName = '' }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.showModal()
    const field = el.querySelector<HTMLInputElement | HTMLTextAreaElement>('input,textarea')
    field?.focus()
    field?.select()
    return () => el.close()
  }, [])
  return (
    <dialog
      className={'modal ' + styleName}
      ref={ref}
      aria-label={title}
      onClick={(event) => {
        if (event.target === ref.current) onClose()
      }}
      onCancel={onClose}
    >
      <div className="sheet">
        <div className="sheetHead">
          <h2>{title}</h2>
          <IBtn title="关闭" icon={X} onClick={onClose} />
        </div>
        {children}
      </div>
    </dialog>
  )
}

/** A null entry separates groups. The optional flag marks checked or destructive actions. */
export type MenuItem =
  | readonly [
      label: string,
      action: () => void,
      icon?: LucideIcon | ReactElement | null,
      flag?: boolean | 'red',
    ]
  | null

type MenuProps = {
  children?: ReactNode
  items: readonly MenuItem[]
  label: string
  className?: string
  align?: 'left' | 'right'
  up?: boolean
  header?: string
  style?: CSSProperties
}

export function Menu({
  children,
  items,
  label,
  className = '',
  align = 'left',
  up = false,
  header,
  style,
}: MenuProps) {
  const [pos, setPos] = useState<CSSProperties | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  const anchor = useRef<HTMLButtonElement>(null)
  function open(event: MouseEvent<HTMLButtonElement>) {
    event.stopPropagation()
    const { left, right, bottom, top } = event.currentTarget.getBoundingClientRect()
    const above = up || (bottom + 260 > innerHeight && top > innerHeight / 2)
    setPos({
      left: Math.max(8, Math.min(align === 'right' ? right - 210 : left, innerWidth - 218)),
      ...(above ? { bottom: innerHeight - top + 6 } : { top: bottom + 6 }),
    })
    if (event.detail === 0) {
      requestAnimationFrame(() => ref.current?.querySelector('button')?.focus())
    }
  }
  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    const buttons = Array.from(event.currentTarget.querySelectorAll('button'))
    if (!buttons.length) return
    const current = buttons.findIndex((button) => button === document.activeElement)
    let next: number
    switch (event.key) {
      case 'ArrowDown':
        next = (current + 1) % buttons.length
        break
      case 'ArrowUp':
        next = (current + buttons.length - 1) % buttons.length
        break
      case 'Home':
        next = 0
        break
      case 'End':
        next = buttons.length - 1
        break
      default:
        return
    }
    event.preventDefault()
    buttons[next]?.focus()
  }
  useEffect(() => {
    if (!pos) return
    const close = () => setPos(null)
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return
      close()
      anchor.current?.focus()
    }
    const onPointer = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        (ref.current?.contains(event.target) || anchor.current?.contains(event.target))
      )
        return
      close()
    }
    document.addEventListener('pointerdown', onPointer, true)
    document.addEventListener('keydown', onKey)
    window.addEventListener('resize', close)
    return () => {
      document.removeEventListener('pointerdown', onPointer, true)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', close)
    }
  }, [pos])
  return (
    <>
      <button
        type="button"
        ref={anchor}
        className={className + (pos ? ' is-open' : '')}
        style={style}
        title={label}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={!!pos}
        onClick={pos ? () => setPos(null) : open}
        onPointerDown={(event) => event.stopPropagation()}
      >
        {children || <ChevronDown size={13} />}
      </button>
      {pos &&
        createPortal(
          <div
            className="menu"
            ref={ref}
            style={pos}
            role="menu"
            aria-label={label}
            onKeyDown={navigate}
            onClick={(event) => event.stopPropagation()}
          >
            {header && <div className="menu-title">{header}</div>}
            {items.map((item, i) => {
              if (!item) return <hr key={i} />
              const [title, action, Icon, flag] = item
              return (
                <button
                  type="button"
                  role="menuitem"
                  className={flag === 'red' ? 'red' : ''}
                  key={i}
                  onClick={() => {
                    setPos(null)
                    action()
                  }}
                >
                  {Icon && (isValidElement(Icon) ? Icon : <Icon size={16} />)}
                  <span className="ellipsis">{title}</span>
                  {flag === true && <Check className="blue" size={16} />}
                </button>
              )
            })}
          </div>,
          document.body,
        )}
    </>
  )
}

type ProjectFields = { name: string; icon: number; path: string }
type NameFormProps = {
  title: string
  original: Partial<ProjectFields>
  onClose: () => void
} & (
  | { project: true; onSave: (value: ProjectFields) => void | string }
  | { project?: false; onSave: (value: Pick<ProjectFields, 'name'>) => void | string }
)

export function NameForm({ title, original, project, onClose, onSave }: NameFormProps) {
  const [name, setName] = useState(original.name ?? '')
  const [icon, setIcon] = useState(original.icon ?? 0)
  const [path, setPath] = useState(original.path ?? '')
  const [error, setError] = useState('')
  return (
    <Modal title={title} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          const trimmed = name.trim()
          if (!trimmed) return
          const issue = project
            ? onSave({ name: trimmed, icon, path: path.trim() })
            : onSave({ name: trimmed })
          if (issue) setError(issue)
        }}
      >
        {project && (
          <div className="iconsList">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <button
                key={i}
                className={icon === i ? 'picked' : ''}
                aria-label={'图标 ' + (i + 1)}
                aria-pressed={icon === i}
                type="button"
                onClick={() => setIcon(i)}
              >
                <ProjectIcon icon={i} />
              </button>
            ))}
          </div>
        )}
        <label>
          名称
          <input
            maxLength={54}
            value={name}
            onChange={(event) => {
              setName(event.target.value)
              setError('')
            }}
            placeholder={project ? '项目名称' : '输入名称'}
            required
          />
        </label>
        {project && (
          <label>
            项目路径（选填）
            <input
              value={path}
              onChange={(event) => setPath(event.target.value)}
              placeholder="D:\Projects\my-app"
            />
          </label>
        )}
        {project && <p className="tip">路径用于本地演示，不会读取磁盘文件。</p>}
        {error && <p className="red">{error}</p>}
        <div className="actions">
          <button type="button" className="btn" onClick={onClose}>
            取消
          </button>
          <button className="btn primary" disabled={!name.trim()}>
            {original.name ? '保存' : '创建'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
