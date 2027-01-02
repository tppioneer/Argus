import { predictionFeedback } from '../client/predictionFeedback.js'
import {
  useLayoutEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
  type ComponentPropsWithoutRef,
  type ReactNode,
  type RefObject,
} from 'react'

const accepted = new WeakMap<Map<string, string>, Set<string>>()

// Keep the session map as the source of truth, including in async send handlers.
// Only the editor and its actions subscribe. The transcript never reads on input.
export function useComposerDraft(drafts: Map<string, string>, key: string, initial = '') {
  return useMemo(() => {
    const suggested = accepted.get(drafts) ?? new Set<string>()
    accepted.set(drafts, suggested)
    const feedback = predictionFeedback(drafts, key)
    const listeners = new Set<() => void>()
    const read = () => drafts.get(key) ?? initial
    return {
      feedback,
      read,
      hasText: () => !!read().trim(),
      fromSuggestion: () => suggested.has(key),
      accept(value: string) {
        suggested.add(key)
        this.set(value)
      },
      set(value: string) {
        if (!value) {
          suggested.delete(key)
          feedback.clear()
        }
        drafts.set(key, value)
        listeners.forEach((notify) => notify())
      },
      subscribe(notify: () => void) {
        listeners.add(notify)
        return () => {
          listeners.delete(notify)
        }
      },
    }
  }, [drafts, key, initial])
}

type Draft = ReturnType<typeof useComposerDraft>

export function DraftActions({
  draft,
  children,
}: {
  draft: Draft
  children: (hasText: boolean) => ReactNode
}) {
  return children(useSyncExternalStore(draft.subscribe, draft.hasText))
}

type InputProps = Omit<
  ComponentPropsWithoutRef<'textarea'>,
  'value' | 'defaultValue' | 'onChange'
> & {
  draft: Draft
  input?: RefObject<HTMLTextAreaElement | null>
  minimum?: number
  change?: (value: string) => void
}

export function DraftInput({ draft, input, minimum, change, ...props }: InputProps) {
  const value = useSyncExternalStore(draft.subscribe, draft.read)
  return (
    <ComposerTextarea
      {...props}
      input={input}
      minimum={minimum}
      text={value}
      onChange={(e) => (change ?? draft.set)(e.target.value)}
    />
  )
}

export function ComposerTextarea({
  text: value,
  input,
  minimum,
  ...props
}: Omit<ComponentPropsWithoutRef<'textarea'>, 'value' | 'defaultValue'> &
  Pick<InputProps, 'input' | 'minimum'> & { text: string }) {
  const local = useRef<HTMLTextAreaElement>(null)
  const target = input ?? local
  useLayoutEffect(() => {
    const el = target.current
    if (!el) return
    // A controlled textarea also updates its default text node on every edit.
    // That invalidates ancestor :has() rules across the entire transcript.
    // Only apply external changes (restore, examples, successful send).
    if (el.value !== value) el.value = value
    if (!minimum || CSS.supports('field-sizing', 'content')) return
    // Older WebView2 runtimes lack native content sizing.
    el.style.height = minimum + 'px'
    el.style.height = Math.min(105, Math.max(minimum, el.scrollHeight)) + 'px'
  }, [target, minimum, value, props.placeholder])
  return <textarea {...props} ref={target} />
}
