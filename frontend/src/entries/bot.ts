import './common'
import '../features/bot/desktop.css'
import { loadGuardrails } from '../features/guardrails/config'

await loadGuardrails()
await import('../features/bot/main')
