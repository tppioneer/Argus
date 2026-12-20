import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { loadEnv } from 'vite'

// Standard-only runners check their deployment before opening a browser.
// Never enable, disable or mock the guardrails setting during a test run.
export function assertStandardBuild() {
  const root = fileURLToPath(new URL('../', import.meta.url))
  const file = new URL('../dist/argus.config.json', import.meta.url)
  const config = JSON.parse(readFileSync(file, 'utf8'))
  const required = loadEnv('production', root, 'VITE_').VITE_ARGUS_GUARDRAILS_REQUIRED
  if (config?.guardrails?.enabled !== false || required === 'true') {
    throw new Error('常规回归仅适用于从首次启动起关闭安全护栏的标准构建。')
  }
}
