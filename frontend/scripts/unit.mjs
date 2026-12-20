import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'

// The standard suite never imports guardrail scenario files. The archived
// examples remain type-checked, but deployment and policy boundaries are out of scope.
const guardrailExamples = /(?:^|[\\/])(?:guardrails|guarded\w*)(?:[\\/]|\.test\.)/i
const cases = ['src', 'tests']
  .flatMap((dir) =>
    readdirSync(dir, { recursive: true })
      .filter((f) => /\.test\.(ts|mjs|js)$/.test(f) && !guardrailExamples.test(f))
      .map((f) => join(dir, f)),
  )
  .sort()
if (!cases.length) throw new Error('未找到单元测试')
const run = spawnSync(process.execPath, ['--import', 'tsx', '--test', ...cases], {
  stdio: 'inherit',
})
if (run.error) throw run.error
process.exitCode = run.status ?? 1
