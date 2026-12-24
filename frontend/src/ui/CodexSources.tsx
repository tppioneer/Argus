import { Dropdown } from './Dropdown.js'

export type Origin = { Key: string; Name: string; Roots?: string[] }
export const sourceName = (o?: Origin) =>
  o?.Key.startsWith('project:') ? (o.Name || 'Codex 项目') + ' · ' + o.Key.slice(8, 16) : o?.Name

export function CodexSources({
  origins,
  value,
  busy,
  select,
}: {
  origins: (Origin | undefined)[]
  value: string
  busy: boolean
  select: (key: string) => void
}) {
  const byKey = new Map<string, Origin>()
  for (const o of origins) if (o?.Key) byKey.set(o.Key, o)
  if (!byKey.size) return <small>当前 Codex 无法区分来源项目，仅按目录查找。</small>
  const selected = byKey.get(value)
  const options = [
    { value: 'directory', label: '按目录 · 全部来源' },
    ...[...byKey.values()]
      .sort((a, b) => a.Name.localeCompare(b.Name, 'zh'))
      .map((o) => ({
        value: o.Key,
        label: sourceName(o)!,
        description: o.Roots?.join('、') || undefined,
      })),
  ]
  return (
    <div className="codex-sources">
      <Dropdown
        label="来源范围"
        heading="按目录或按 Codex 项目"
        value={value || 'directory'}
        busy={busy}
        options={options}
        select={(key) => select(key === 'directory' ? '' : key)}
      />
      {selected?.Roots?.length ? (
        <small>关联目录（仅同步授权范围内的会话）{selected.Roots.join('、')}</small>
      ) : null}
    </div>
  )
}
