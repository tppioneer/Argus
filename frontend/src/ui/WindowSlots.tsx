import { createContext, useContext, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

// Keep thread state, callbacks and dialogs in the owning conversation.
export const WindowSlots = createContext<{ title: HTMLElement | null; tools: HTMLElement | null }>({
  title: null,
  tools: null,
})
export function InCaption({ children, tools = false }: { children: ReactNode; tools?: boolean }) {
  const slots = useContext(WindowSlots)
  const node = tools ? slots.tools : slots.title
  return node ? createPortal(children, node) : null
}
