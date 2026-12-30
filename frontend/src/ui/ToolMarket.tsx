import { useState } from 'react'
import { Dropdown } from './Dropdown.js'
import { browse, type MarketPage, type Release } from '../client/extensions.js'
export function ToolMarket({
  id,
  project,
  mock,
  kind,
  pick,
}: {
  id: string
  project: string
  mock: boolean
  kind: string
  pick: (r: Release) => void
}) {
  const [market, select] = useState(kind === 'plugin' ? 'native' : kind)
  const [q, edit] = useState('')
  const [result, show] = useState<MarketPage>()
  const [note, report] = useState('')
  const [busy, wait] = useState(false)
  async function search() {
    wait(true)
    report('')
    show(undefined)
    try {
      const page = mock
        ? {
            Items: [
              {
                Name: 'docs',
                Version: '1.0.0',
                Publisher: 'Mock',
                Mode: 'https',
                Source: 'https://example.org/mcp',
                Notice: '模拟结果',
              },
            ],
            Cached: false,
            Checked: Date.now() / 1000,
          }
        : await browse(market, q, id, project)
      show(page)
    } catch {
      report('市场暂时不可用，请稍后重试')
    } finally {
      wait(false)
    }
  }
  return (
    <>
      <Dropdown
        label="来源"
        heading="来源"
        value={market}
        busy={busy}
        options={[
          { value: 'mcp', label: 'MCP Registry' },
          { value: 'skill', label: 'skills.sh' },
          { value: 'github', label: 'GitHub' },
          { value: 'native', label: '本机插件目录' },
        ]}
        select={(v) => {
          select(v)
          show(undefined)
        }}
      />
      <label>
        公开关键词
        <input
          value={q}
          disabled={busy}
          placeholder="仅输入公开名称"
          onChange={(e) => {
            edit(e.target.value)
            show(undefined)
          }}
        />
      </label>
      <button disabled={busy || (market !== 'native' && q.trim().length < 2)} onClick={search}>
        {busy ? '正在检索…' : '检索'}
      </button>
      {note}
      {result && (
        <small>
          {result.Cached ? '离线缓存' : '检索结果'} ·{' '}
          {new Date(result.Checked * 1000).toLocaleString()} · {result.Items.length} 项
        </small>
      )}
      {result?.Items.map((r, i) => (
        <div key={i}>
          <b>{r.Name}</b> · {r.Version}
          <p>
            {r.Publisher} · {r.Source}
          </p>
          <small>{r.Notice}</small>
          {!result.Cached &&
            !r.Notice.includes('原端配置') &&
            ((kind === 'plugin' && r.Mode === 'plugin') ||
              (kind === 'mcp' && ['https', 'npx'].includes(r.Mode)) ||
              (kind === 'skill' && r.Mode === 'github')) && (
              <button onClick={() => pick(r)}>选用此发行方式</button>
            )}
        </div>
      ))}
    </>
  )
}
