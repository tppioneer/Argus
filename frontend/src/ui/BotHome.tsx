import { ArrowUpRight, Pencil, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import './relay.css'
export function Mascot() {
  return (
    <span className="relay-face" aria-hidden="true">
      <i />
      <i />
    </span>
  )
}

export function BotGreeting({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="relay-welcome">
      <Mascot />
      <h1>你好，{name}</h1>
      <p>{children}</p>
    </div>
  )
}
export function BotExamples({
  examples,
  edit,
}: {
  examples: { title: string; text: string; Icon: LucideIcon; click: () => void }[]
  edit?: () => void
}) {
  return (
    <div className="relay-examples">
      <p>
        试试这样问
        {edit && (
          <button onClick={edit}>
            <Pencil size={14} />
            编辑示例
          </button>
        )}
      </p>
      <div className={edit ? 'bot-cards' : ''}>
        {examples.map(({ title, text, Icon, click }, i) => (
          <button key={i} onClick={click} title={text}>
            <span>
              <Icon size={16} />
              {title}
              <ArrowUpRight size={15} />
            </span>
            <em>{text}</em>
          </button>
        ))}
      </div>
    </div>
  )
}
