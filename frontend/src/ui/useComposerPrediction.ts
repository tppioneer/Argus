import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import type { PredictionResult } from '../client/predictionFeedback.js'
import { livePort } from '../client/live.js'
import type { useComposerDraft } from './ComposerDraft.js'

// ReferenceInput is keyed by session. A turn already present when the editor
// mounts is history, not a fresh completion. Enabling a setting never replays it.
export function useComposerPrediction(
  session: string,
  turn: string | null | undefined,
  enabled: boolean,
  draft: ReturnType<typeof useComposerDraft>,
) {
  const seen = useRef(turn)
  const composing = useRef(false)
  const dismiss = useRef<() => void>(() => {})
  const [result, suggest] = useState<PredictionResult>()
  const text = result?.Text ?? ''

  // Count committed hints only. A host response may arrive after the draft changed.
  useLayoutEffect(() => {
    if (result && enabled && !draft.read() && !document.hidden && document.hasFocus())
      draft.feedback.shown(result)
  }, [result, enabled, draft])

  useLayoutEffect(() => {
    // null marks a sidebar summary / loading state. The first full snapshot
    // establishes a baseline even if a background turn finished while loading.
    const fresh = seen.current !== null && turn !== seen.current
    seen.current = turn
    if (fresh && turn) draft.feedback.clear()
    if (
      !fresh ||
      !turn ||
      !enabled ||
      draft.read() ||
      composing.current ||
      document.hidden ||
      !document.hasFocus()
    )
      return

    let active = true
    let pending = true
    const cancel = () => {
      if (!active) return
      active = false
      suggest(undefined)
      if (pending) void livePort.cancelPrediction(session, turn).catch(() => {})
    }
    dismiss.current = cancel
    // Subscribe locally; typing should not re-render the transcript. External
    // edits (such as inserting a quote) take precedence just like keystrokes.
    const unsubscribe = draft.subscribe(cancel)
    window.addEventListener('blur', cancel)
    document.addEventListener('visibilitychange', cancel)
    void livePort.predictNext(session, turn).then(
      (candidate) => {
        pending = false
        if (active && candidate.Text && !draft.read()) suggest(candidate)
      },
      () => {
        pending = false
      },
    )
    return () => {
      unsubscribe()
      window.removeEventListener('blur', cancel)
      document.removeEventListener('visibilitychange', cancel)
      cancel()
    }
  }, [session, turn, enabled, draft])

  function keyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (
      !text ||
      !enabled ||
      composing.current ||
      e.nativeEvent.isComposing ||
      e.nativeEvent.keyCode === 229 ||
      e.defaultPrevented ||
      e.repeat ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey ||
      e.metaKey ||
      e.currentTarget.readOnly ||
      e.currentTarget.value ||
      draft.read() ||
      (e.key !== 'Tab' && e.key !== 'Escape')
    )
      return false
    e.preventDefault()
    e.stopPropagation()
    dismiss.current()
    if (e.key === 'Tab') draft.accept(text)
    draft.feedback.keyDown(e.key === 'Tab' ? 'tab' : 'escape')
    return true
  }

  return {
    text: enabled ? text : '',
    keyDown,
    compositionStart() {
      composing.current = true
      dismiss.current()
    },
    compositionEnd() {
      composing.current = false
    },
  }
}
