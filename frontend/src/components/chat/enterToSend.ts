import type { KeyboardEvent } from 'react'

export function enterToSend(event: KeyboardEvent<HTMLTextAreaElement>, send: () => void) {
  if (
    event.key !== 'Enter' ||
    event.defaultPrevented ||
    event.currentTarget.disabled ||
    event.currentTarget.readOnly ||
    event.nativeEvent.isComposing ||
    event.nativeEvent.keyCode === 229 ||
    event.keyCode === 229 ||
    event.shiftKey ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey
  )
    return

  event.preventDefault()
  if (!event.repeat) send()
}
