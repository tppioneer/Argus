// One deployment choice per document. This module has no side effects when imported
// from unit tests. The entry point waits for the decision before mounting the app.
export let guardrailsEnabled = false

export function resolveGuardrails(config: unknown, required = false): boolean {
  if (required) return true
  if (!config || typeof config !== 'object' || !('guardrails' in config)) return false
  const section = config.guardrails
  return (
    !!section && typeof section === 'object' && 'enabled' in section && section.enabled === true
  )
}

export async function loadGuardrails() {
  // A managed build can require the guard independently of a local opt-in.
  // URL parameters, gallery fixtures and browser storage are not deployment policy.
  if (import.meta.env.VITE_ARGUS_GUARDRAILS_REQUIRED === 'true') {
    guardrailsEnabled = true
    return
  }
  try {
    const response = await fetch('./argus.config.json', { cache: 'no-store' })
    if (response.status === 404) return
    if (!response.ok) throw new Error('读取部署配置失败')
    guardrailsEnabled = resolveGuardrails(await response.json())
  } catch {
    // A temporary read failure is not an explicit opt-out.
    guardrailsEnabled = true
  }
}
