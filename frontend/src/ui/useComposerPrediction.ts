import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import type { PredictionResult } from '../client/predictionFeedback.js'
import { predictionForeground, usePredictionVisible } from './PredictionHint.js'
import { livePort, type PredictionCancelReason } from '../client/live.js'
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
  const dismiss = useRef<(reason: PredictionCancelReason) => void>(() => {})
  const [result, suggest] = useState<PredictionResult | 'pending'>()
  const visible = usePredictionVisible(enabled && !!result)
  const loading = visible && result === 'pending'
  const candidate = visible && result !== 'pending' ? result : undefined
  const text = candidate?.Text ?? ''

  useLayoutEffect(() => {
    if (candidate && !draft.read() && predictionForeground()) draft.feedback.shown(candidate)
  }, [candidate, draft])

  // The editor is keyed by session. Distinguish leaving it from changes to
  // eligibility within this editor. Only the first cancellation is reported.
  useLayoutEffect(() => () => dismiss.current('editor_closed'), [])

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
      !predictionForeground()
    )
      return

    let active = true
    let pending = true
    // Don't flash a spinner for local skips and very fast responses.
    const timer = window.setTimeout(() => suggest('pending'), 180)
    const cancel = (reason: PredictionCancelReason) => {
      if (!active) return
      active = false
      window.clearTimeout(timer)
      suggest(undefined)
      unsubscribe()
      if (pending) void livePort.cancelPrediction(session, turn, reason).catch(() => {})
    }
    const unsubscribe = draft.subscribe(() => cancel('draft_changed'))
    dismiss.current = cancel
    const finish = (reply?: PredictionResult) => {
      pending = false
      window.clearTimeout(timer)
      if (!active) return
      if (!reply?.Text || draft.read()) cancel('context_changed')
      else suggest(reply)
    }
    void livePort.predictNext(session, turn).then(finish, () => finish())
    return () => cancel('context_changed')
  }, [session, turn, enabled, draft])

  function keyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (
      (!text && !(loading && e.key === 'Escape')) ||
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
    if (e.key === 'Tab') draft.accept(text)
    else dismiss.current('escape')
    if (text) draft.feedback.keyDown(e.key === 'Tab' ? 'tab' : 'escape')
    return true
  }

  return {
    text,
    loading,
    keyDown,
    compositionStart() {
      composing.current = true
      dismiss.current('composition')
    },
    compositionEnd() {
      composing.current = false
    },
  }
}
