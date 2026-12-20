import './common'
import { loadGuardrails } from '../features/guardrails/config'

await loadGuardrails()
await import('../features/thread/main')
