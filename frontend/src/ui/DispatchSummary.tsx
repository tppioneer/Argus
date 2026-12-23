import type { DispatchCard } from '../client/live.js'

// Only the initial message on a legacy task thread has this envelope.
export function legacyCard(text: string): DispatchCard | undefined {
  const match = text.match(
    /只分析以下任务，不调用工具，不修改文件。项目 .*\n原文 (.+)\n验收点 (.+)\n依赖结论 (.+)/,
  )
  if (!match) return
  try {
    const [Sources, Checks, Dependencies] = match.slice(1).map((v) => JSON.parse(v) as unknown)
    const strings = (v: unknown): v is string[] =>
      Array.isArray(v) && v.every((x) => typeof x === 'string')
    if (strings(Sources) && strings(Checks) && (Dependencies === null || strings(Dependencies)))
      return { Sources, Checks, Dependencies, Decision: '' }
    return undefined
  } catch {
    return
  }
}
export function DispatchSummary({ card, text }: { card: DispatchCard; text: string }) {
  const groups: [string, string[] | null][] = [
    ['本次要求', card.Requirement ? [card.Requirement] : null],
    [card.Requirement ? '单项事实' : '原始问题单', card.Sources],
    ['验收点', card.Checks],
    ['依赖结论', card.Dependencies],
    ['业务选择', card.Decision ? [card.Decision] : null],
  ]
  return (
    <section className="dispatch-summary">
      <div>Bot 派发</div>
      {groups.map(([label, items]) =>
        items?.length ? (
          <article key={label}>
            <strong>{label}</strong>
            {items.map((v, i) => (
              <p key={i}>{v}</p>
            ))}
          </article>
        ) : null,
      )}
      {card.Originals?.some((s, i) => s !== card.Sources[i]) && (
        <details>
          <summary>查看原始问题单（含规划说明，仅供追溯）</summary>
          <pre>{card.Originals.join('\n')}</pre>
        </details>
      )}
      <details>
        <summary>查看完整派发指令</summary>
        <pre>{text}</pre>
      </details>
    </section>
  )
}
