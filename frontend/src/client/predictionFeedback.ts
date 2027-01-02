export type PredictionResult = { Text: string; Ticket: string }
type Receipt = PredictionResult & { accepted: boolean; expiry: ReturnType<typeof setTimeout> }
type Sent = 'sent_original' | 'sent_edited' | 'manual_exact' | 'manual_normalized'
type Event = 'shown' | 'tab' | 'escape' | Sent

// Keep code, numbers, case and operators significant. Avoid scanning large pastes.
function normalize(text: string) {
  return text.replace(/\s+/gu, '').replace(/[。.]$/u, '')
}

export function classifySend(original: string, sent: string, accepted: boolean): Sent | undefined {
  if (accepted) return sent === original ? 'sent_original' : 'sent_edited'
  if (sent === original) return 'manual_exact'
  if (sent.length > 2048) return
  const normalized = normalize(original)
  if (normalized && normalized === normalize(sent)) return 'manual_normalized'
  return undefined
}

function report(ticket: string, event: Event) {
  void window.wails.Call.ByName(
    'argus.local/desktop/internal/performance.Service.PredictionFeedback',
    ticket,
    event,
  ).catch(() => {})
}

// Keep the last shown suggestion with its session draft across navigation.
// Neither the text nor the session key is sent to diagnostics.
const workspaces = new WeakMap<Map<string, string>, Map<string, Receipt>>()
export function predictionFeedback(drafts: Map<string, string>, key: string) {
  const pending = workspaces.get(drafts) ?? new Map<string, Receipt>()
  workspaces.set(drafts, pending)
  function clear(id = key) {
    const item = pending.get(id)
    if (item) {
      clearTimeout(item.expiry)
      pending.delete(id)
    }
  }
  return {
    clear,
    shown(result: PredictionResult) {
      if (!result.Ticket || pending.get(key)?.Ticket === result.Ticket) return
      clear()
      if (pending.size >= 64) clear(pending.keys().next().value!)
      const expiry = setTimeout(clear, 30 * 60_000)
      pending.set(key, { ...result, accepted: false, expiry })
      setTimeout(() => report(result.Ticket, 'shown'), 0)
    },
    keyDown(event: 'tab' | 'escape') {
      const item = pending.get(key)
      if (!item) return
      item.accepted = event === 'tab'
      setTimeout(() => report(item.Ticket, event), 0)
    },
    // Snapshot at dispatch. Only the success path invokes the returned function.
    onSent(text: string) {
      const item = pending.get(key)
      if (!item) return
      return () => {
        if (pending.get(key) !== item) return
        clear()
        setTimeout(() => {
          const event = classifySend(item.Text, text, item.accepted)
          if (event) report(item.Ticket, event)
        }, 0)
      }
    },
  }
}
