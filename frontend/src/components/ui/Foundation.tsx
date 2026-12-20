import type { ComponentPropsWithRef } from 'react'
import { Check, Component, Layers2, Minus } from 'lucide-react'
import '../../styles/tokens.css'
import './foundation.css'

/** Stable icon proportions from the 07A project list. "hero" is the 53px heading variant. */
export function ProjectBadge({ p, hero = false }: { p: number; hero?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`au-project projectIcon i${p}`}
      data-hero={hero || undefined}
    >
      {p === 0 ? (
        <svg viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="6.4" fill="white" />
          <ellipse
            cx="12"
            cy="12"
            rx="11.4"
            ry="3.8"
            stroke="white"
            strokeWidth="1.6"
            fill="none"
            transform="rotate(-33 12 12)"
          />
        </svg>
      ) : p === 1 ? (
        <svg viewBox="0 0 20 20">
          {Array.from({ length: 12 }, (_, i) => (
            <path
              key={i}
              d="M10 1V6"
              stroke="white"
              strokeWidth="2"
              strokeLinecap="round"
              transform={`rotate(${i * 30} 10 10)`}
            />
          ))}
        </svg>
      ) : p === 2 ? (
        <Layers2 />
      ) : (
        <Component />
      )}
    </span>
  )
}

export interface AgentIconProps {
  src: string
  name: string
  className?: string
  size?: number
  /** Use when an adjacent label already names this agent. */
  decorative?: boolean
  monochrome?: boolean
}

export function AgentIcon({
  src,
  name,
  size,
  className = '',
  decorative = false,
  monochrome = false,
}: AgentIconProps) {
  return (
    <img
      className={`au-agent ${className}`.trim()}
      src={src}
      alt={decorative ? '' : name}
      aria-hidden={decorative || undefined}
      title={name}
      style={size === undefined ? undefined : { width: size, height: size }}
      data-monochrome={monochrome || undefined}
    />
  )
}

export type Selection = boolean | 'mixed'

/** The parent is responsible for role="checkbox" and aria-checked. */
export function CheckMark({ checked }: { checked: Selection }) {
  return (
    <span className={`au-check check${checked ? ' checked' : ''}`} aria-hidden="true">
      {checked === 'mixed' ? <Minus /> : checked ? <Check /> : null}
    </span>
  )
}

type ButtonProps = ComponentPropsWithRef<'button'> & {
  variant?: 'primary' | 'secondary' | 'quiet' | 'danger'
}

export function Button({
  variant = 'primary',
  type = 'button',
  className = '',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`au-button ${className}`.trim()}
      data-variant={variant}
      {...props}
    />
  )
}
