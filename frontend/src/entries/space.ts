import './common'
import '../features/bot/storage.css'
import { loadGuardrails } from '../features/guardrails/config'

await loadGuardrails()
await import('../features/bot/Space')
