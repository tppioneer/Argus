import { useState } from 'react'
import { host } from '../client/projectBots.js'
import type { LiveSession } from '../client/live.js'
import { Dialog } from './Controls.js'
export type Pool = {
  Cursor?: number
  Models: string[]
  Loads: Record<string, number>
  Recent: { Session: string; Model: string; Reason: string; State: string; Response: string }[]
}
export function LiveModels({
  pool,
  sessions,
  update,
}: {
  pool: Pool
  sessions: LiveSession[]
  update: (p: Pool) => void
}) {
  const [models, edit] = useState<string>()
  const [error, report] = useState('')
  const [history, open] = useState(false)
  const [filter, search] = useState('')
  const [extra, add] = useState('')
  const [provider, brand] = useState('')
  const [form, show] = useState(false)
  const [providers, remember] = useState<Record<string, string>>(() =>
    JSON.parse(localStorage.getItem('argus-vendors') || '{}'),
  )
  const found = pool.Models.filter((m) =>
    (m + ' ' + (providers[m] || 'Codex')).toLowerCase().includes(filter.toLowerCase().trim()),
  )
  async function insert() {
    const value = extra.trim()
    try {
      await host('SetPool', [...pool.Models, value])
      update(await host<Pool>('ModelPool'))
      const data = { ...providers, [value]: provider.trim() || 'Codex' }
      localStorage.setItem('argus-vendors', JSON.stringify(data))
      remember(data)
      show(false)
      report('')
      search('')
    } catch (e) {
      report(String(e))
    }
  }
  async function save() {
    try {
      await host('SetPool', models?.split('\n') ?? [])
      update(await host<Pool>('ModelPool'))
      edit(undefined)
      report('')
    } catch (e) {
      report(String(e))
    }
  }
  return (
    <section className="model-config">
      <div className="review-row">
        <b>模型池</b>
        <button className="guide" onClick={() => open(true)}>
          调度记录
        </button>
      </div>
      <p>
        输入本机 Codex 可调用的模型
        ID，每行一个。留空沿用本机默认模型。自动轮询优先分配占用少的模型。
      </p>
      {models === undefined ? (
        <>
          <input
            aria-label="搜索模型"
            value={filter}
            placeholder="名称或服务商"
            onChange={(e) => search(e.target.value)}
          />
          <button
            className="guide"
            onClick={() => {
              add('')
              brand('')
              show(true)
            }}
          >
            添加模型
          </button>
          {form && (
            <Dialog title="添加模型" close={() => show(false)}>
              <div className="transfer-review">
                <label>
                  模型 ID <input value={extra} onChange={(e) => add(e.target.value)} />
                </label>
                <label>
                  服务商 <input value={provider} onChange={(e) => brand(e.target.value)} />
                </label>
                <small>服务商用于查找，请先在 Codex 配置此模型。</small>
                {error}
                <div className="review-actions">
                  <button onClick={() => show(false)}>取消</button>
                  <button className="primary" disabled={!extra.trim()} onClick={insert}>
                    保存模型
                  </button>
                </div>
              </div>
            </Dialog>
          )}
          <p>
            {!pool.Models.length
              ? '模型目录为空 · 使用本机默认模型'
              : !found.length
                ? '未找到匹配的模型'
                : found
                    .map(
                      (m) =>
                        m + ' · ' + (providers[m] || 'Codex') + ' · 占用 ' + (pool.Loads[m] ?? 0),
                    )
                    .join('　')}
          </p>
          <button className="secondary" onClick={() => edit(pool.Models.join('\n'))}>
            编辑模型池
          </button>
        </>
      ) : (
        <>
          <textarea
            rows={4}
            value={models}
            aria-label="模型 ID"
            onChange={(e) => edit(e.target.value)}
          />
          <div className="review-actions">
            <button onClick={() => edit(undefined)}>取消</button>
            <button className="primary" onClick={save}>
              保存模型池
            </button>
          </div>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      {history && (
        <Dialog title="调度记录" close={() => open(false)}>
          <div className="execution-records">
            <p>HTTP 429 仅记录本轮请求，不自动换模型或重试。</p>
            {pool.Recent.map((r, i) => (
              <p key={i}>
                {sessions.find((s) => s.ID === r.Session)?.Title ?? '主控规划'} · {r.Model} ·{' '}
                {r.Reason} · {r.Response || r.State}
              </p>
            ))}
          </div>
        </Dialog>
      )}
    </section>
  )
}
