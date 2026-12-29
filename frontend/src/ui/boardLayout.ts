import type { Card, Group, Layout } from '../client/boards.js'

export const groups: Group[] = ['done', 'run', 'wait', 'other']
export const titles: Record<Group, string> = {
  done: '已完成',
  run: '进行中',
  wait: '等待回复',
  other: '其他',
}
export function oldest(a: Card, b: Card) {
  return (a.Since || Infinity) - (b.Since || Infinity)
}
export type Node = { group: Group; card?: Card; stack?: Card[]; side: number; y: number }

export function layout(width: number, height: number, cards: Card[], choice: Layout, bot = false) {
  const available = height - 158
  const cap = (h: number, gap: number) => Math.max(0, Math.floor((available + gap) / (h + gap)))
  const fullRows = cap(bot ? 174 : 154, 30),
    miniRows = cap(91, 14),
    stackRows = cap(158, 30)
  const count = cards.length
  const split = { done: [], run: [], wait: [], other: [] } as Record<Group, Card[]>
  for (const c of cards) split[c.Group].push(c)
  split.wait.sort(oldest)
  split.done.sort((a, b) => b.Activity - a.Activity)
  const stacks: Group[] = (['run', 'done', 'other'] as Group[]).filter((k) => split[k].length)
  const auto =
    width >= 880 && count <= fullRows * 2
      ? 'full'
      : width >= 826 && count <= miniRows * 2
        ? 'compact'
        : width >= 880 && stackRows * 2 >= stacks.length + Number(!!split.wait.length)
          ? 'group'
          : 'list'
  const mode = choice === 'auto' ? auto : choice
  const grouped = mode === 'group',
    mini = mode === 'compact'
  const nodes: Node[] = []
  const add = (group: Group, card?: Card, stack?: Card[]) =>
    nodes.push({ group, card, stack, side: 0, y: 0 })
  if (grouped) {
    const slots = Math.max(4, stackRows * 2) - stacks.length
    const waits = split.wait.slice(0, split.wait.length > slots ? slots - 1 : slots)
    // Keep source order for equal slots, while choosing the oldest pending questions.
    const order = new Set(waits)
    for (const c of cards) if (order.has(c)) add('wait', c)
    if (waits.length < split.wait.length) add('wait', undefined, split.wait.slice(waits.length))
    for (const group of stacks) {
      const items = split[group]
      if (bot && items.length === 1) add(group, items[0])
      else if (
        bot &&
        group === 'run' &&
        items.length > 2 &&
        nodes.length + stacks.length < stackRows * 2
      ) {
        add(group, items[0])
        add(group, undefined, items.slice(1))
      } else add(group, undefined, items)
    }
  } else for (const c of cards) add(c.Group, c)
  const rows = Math.max(1, Math.ceil(nodes.length / 2))
  const w = Math.max(width, mini ? 826 : 880)
  const cardWidth = Math.min(
    bot && !mini ? 328 : grouped ? 319 : mini ? 332 : 298,
    Math.floor((w - (mini ? 310 : 350)) / 2),
  )
  const cardHeight = mini
    ? Math.min(106, Math.max(91, Math.floor((available - (rows - 1) * 14) / rows)))
    : bot
      ? 174
      : grouped
        ? 158
        : 154
  const pitch = Math.max(
    cardHeight + (mini ? 14 : 30),
    Math.min(
      mini ? 126 : bot ? (rows === 2 ? 272 : 225) : 203,
      Math.floor((available - cardHeight) / Math.max(1, rows - 1)),
    ),
  )
  const h = Math.max(height - 144, (rows - 1) * pitch + cardHeight + 14, 220)
  // Reading order fills a three-row spread before extending it to six rows.
  const columns: [Node[], Node[]] = [[], []]
  if (grouped) {
    const head = (n: Node) => n.group === 'wait' || (bot && !!n.card && n.group === 'run')
    const heads = nodes.filter(head)
    const tails = nodes.filter((n) => !head(n))
    heads.forEach((n, i) =>
      columns[
        bot && heads.length === 2 && stacks.length === 2 && n.group === 'run' ? 0 : i % 2
      ]!.push(n),
    )
    tails.forEach((n) => columns[columns[0].length <= columns[1].length ? 0 : 1].push(n))
  } else {
    for (let i = 0; i < nodes.length; i += 6) {
      const chunk = nodes.slice(i, i + 6)
      const half = Math.ceil(chunk.length / 2)
      columns[0].push(...chunk.slice(0, half))
      columns[1].push(...chunk.slice(half))
    }
  }
  for (const side of [0, 1] as const) {
    const col = columns[side]
    col.forEach((node, i) => {
      node.side = side ? 1 : -1
      node.y = h / 2 + (i - (col.length - 1) / 2) * pitch
    })
  }
  return {
    mode,
    nodes,
    split,
    w,
    h,
    cardWidth,
    cardHeight,
    inset: Math.max(
      28,
      Math.min(
        (w - 2 * cardWidth - 264) / 2,
        (bot ? 29 : mini ? 36 : grouped ? 46 : 54) + (w - 1074) * 0.17,
      ),
    ),
  }
}
