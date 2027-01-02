import { useSyncExternalStore } from 'react'
import { LoaderCircle } from 'lucide-react'

export function predictionForeground() {
  return !document.hidden && document.hasFocus()
}

function subscribe(notify: () => void) {
  window.addEventListener('focus', notify)
  window.addEventListener('blur', notify)
  document.addEventListener('visibilitychange', notify)
  return () => {
    window.removeEventListener('focus', notify)
    window.removeEventListener('blur', notify)
    document.removeEventListener('visibilitychange', notify)
  }
}

const inactive = () => () => {}
const hidden = () => false

// Focus affects presentation only. Never restart inference when focus returns.
export function usePredictionVisible(active: boolean) {
  return useSyncExternalStore(active ? subscribe : inactive, active ? predictionForeground : hidden)
}

export function PredictionHint({ loading }: { loading: boolean }) {
  return loading ? (
    <span className="prediction-hint prediction-loading" role="status">
      <LoaderCircle size={13} aria-hidden="true" />预测中
    </span>
  ) : (
    <span className="prediction-hint" aria-hidden="true">
      <kbd>Tab</kbd>采纳
    </span>
  )
}
