import {
  useLayoutEffect,
  useMemo,
  useSyncExternalStore,
  type ComponentPropsWithoutRef,
  type ReactNode,
  type RefObject,
} from 'react'

// Keep the session map as the source of truth, including in async send handlers.
// Only the editor and its actions subscribe. The transcript never reads on input.
export function useComposerDraft(drafts: Map<string, string>, key: string, initial = '') {
  return useMemo(() => {
    const listeners = new Set<() => void>()
    const read = () => drafts.get(key) ?? initial
    return {
      read,
      hasText: () => !!read().trim(),
      set(value: string) {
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
  useLayoutEffect(() => {
    const el = input?.current
    if (!el || !minimum || CSS.supports('field-sizing', 'content')) return
    // Older WebView2 runtimes lack native content sizing.
    el.style.height = minimum + 'px'
    el.style.height = Math.min(105, Math.max(minimum, el.scrollHeight)) + 'px'
  }, [input, minimum, value])
  return (
    <textarea
      {...props}
      ref={input}
      value={value}
      onChange={(e) => (change ?? draft.set)(e.target.value)}
    />
  )
}
