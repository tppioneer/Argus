import type { PerformanceReply } from '../contracts/argus.js'

type Runs = PerformanceReply['runs']
function median(runs: Runs, column: 0 | 1) {
  const values = runs.map((row) => row[column]).sort((a, b) => a - b)
  const middle = Math.floor(values.length / 2)
  return values.length % 2 ? values[middle]! : (values[middle - 1]! + values[middle]!) / 2
}
export function statistics(runs: Runs) {
  const before = median(runs, 0),
    after = median(runs, 1)
  return {
    before: before.toFixed(2),
    after: after.toFixed(2),
    drop: ((1 - after / before) * 100).toFixed(1),
  }
}
export function measurements(runs: Runs) {
  return runs.map(
    ([a, b], i) => [String(i + 1), a.toFixed(2), b.toFixed(2), (a - b).toFixed(2)] as const,
  )
}
export function csv(runs: Runs) {
  return [
    '冷启动,优化前（秒）,优化后（秒）,节省（秒）',
    ...measurements(runs).map((row) => row.join(',')),
  ].join('\r\n')
}
export function mermaid(data: PerformanceReply) {
  return [
    'flowchart LR',
    '  A[解析 HTML] --> B{选择图片}',
    '  B -->|小屏示例| C[' + data.small + ']',
    '  B -->|大屏示例| D[' + data.large + ']',
    '  C --> E[优先下载]',
    '  D --> E',
    '  E --> F[绘制首屏]',
  ].join('\n')
}
