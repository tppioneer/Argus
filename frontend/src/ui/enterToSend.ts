import type { KeyboardEvent } from 'react'

export function enterToSend(e: KeyboardEvent<HTMLTextAreaElement>, send: () => void) {
  if (
    e.key !== 'Enter' ||
    e.shiftKey ||
    e.ctrlKey ||
    e.altKey ||
    e.metaKey ||
    e.nativeEvent.isComposing ||
    e.nativeEvent.keyCode === 229 ||
    e.defaultPrevented ||
    e.currentTarget.readOnly
  )
    return
  e.preventDefault()
  if (!e.repeat) send()
}
