import { useDirectory } from '../client/directory.js'
import { useState } from 'react'
import { Info, Plus, RefreshCw, ShieldCheck } from 'lucide-react'
import { AgentIcon } from './Agent.js'
import { Dialog } from './Controls.js'
import { Dropdown } from './Dropdown.js'
import { enabledModels, type Product } from './ProductCenter.js'
import type { ProductModels } from './ProductDetail.js'
import type { LiveSession } from '../client/live.js'

type Load = { Loads: Record<string, number>; Cursor: number }
export type Pool = {
  Products?: Record<string, Load>
  Cursor?: number
  Models: string[]
  Loads: Record<string, number>
  Recent: { Session: string; Model: string; Reason: string; State: string; Response: string }[]
}
export function routing(
  pool: Pool,
  id: string,
  enabled: string[],
  profile: ProductModels,
  openModel = '',
) {
  const { Cursor, Loads } = pool.Products?.[id] ?? { Cursor: 0, Loads: {} }
  const legacy =
    id === 'codex' && pool.Models.length
      ? pool.Models
      : id === 'opencode' &&
          openModel &&
          !profile.Default &&
          !Object.keys(profile.Extra || {}).length
        ? [openModel]
        : enabled
  const models = (profile.Pool ?? legacy).filter((m) => enabled.includes(m))
  const order = models.map((_, i) => models[(Cursor + i) % models.length]!)
  const next = order.sort((a, b) => (Loads[a] ?? 0) - (Loads[b] ?? 0))[0]
  return { models, next, loads: Loads }
}
export function PoolRows({
  id,
  models,
  selected,
  next,
  loads,
  vendor,
  toggle,
  status,
}: {
  id: string
  models: string[]
  selected: string[]
  next?: string
  loads: Record<string, number>
  vendor: (m: string) => string
  toggle: (m: string, on: boolean) => void
  status?: (m: string) => string
}) {
  return (
    <div className="pref-group rotation-list">
      {models.map((m) => {
        const on = selected.includes(m)
        const message = status?.(m)
        return (
          <div className="rotation-item" key={m}>
            <AgentIcon id={id} size={22} />
            <div>
              <strong>{m}</strong>
              <small>{vendor(m)}</small>
            </div>
            <span>{loads[m] ?? 0} 个会话</span>
            <span className={on ? (next === m ? 'next' : 'available') : ''}>
              {!on ? (
                '未参与'
              ) : message?.startsWith('受限') ? (
                message
              ) : next === m ? (
                <>
                  <RefreshCw size={12} />
                  下次优先
                </>
              ) : (
                '● 可用'
              )}
            </span>
            <label className="pref-switch" aria-checked={on}>
              <input
                type="checkbox"
                role="switch"
                aria-label={m}
                checked={on}
                onChange={(e) => toggle(m, e.target.checked)}
              />
              <span />
            </label>
          </div>
        )
      })}
    </div>
  )
}
export function LiveModels({
  pool,
  products,
  sessions,
  preferred,
  openModel,
  add,
}: {
  pool: Pool
  products: Product[]
  sessions: LiveSession[]
  preferred: string
  openModel: string
  add: (id: string) => void
}) {
  const { supports } = useDirectory()
  const role = (id: string) => (supports(id, 'worker') ? ' 子 Agent' : '')
  const [selected, select] = useState(preferred)
  const [history, show] = useState(false)
  const active = products.filter((p) => p.ready)
  const current = active.find((p) => p.id === selected) || active[0]
  if (!current) return <p className="product-note">请先接入本机 Agent。</p>
  const { id, title, profile, vendor } = current
  const available = enabledModels(current)
  const { models, next, loads } = routing(pool, id, available, profile, openModel)
  return (
    <section className="rotation">
      <div className="rotation-header">
        {active.length > 1 ? (
          <Dropdown
            label="轮询池 Agent"
            heading="选择轮询池"
            prefix={<AgentIcon id={id} />}
            busy={false}
            value={id}
            options={active.map((p) => ({ value: p.id, label: p.title + role(p.id) }))}
            select={select}
          />
        ) : (
          <strong>
            <AgentIcon id={id} />
            {title}{role(id)}
          </strong>
        )}
        <span>
          已启用 {models.length} / {available.length}
        </span>
        {['codex', 'opencode'].includes(id) && (
          <button onClick={() => add(id)}>
            <Plus size={14} />
            添加模型
          </button>
        )}
      </div>
      <p>按活跃会话数从少到多分配，数量相同时轮询。</p>
      {available.length ? (
        <PoolRows
          id={id}
          models={available}
          selected={models}
          next={next}
          loads={loads}
          vendor={(m) =>
            profile.Extra?.[m] || (id === 'opencode' ? m.split('/')[0] || vendor : vendor)
          }
          toggle={(m, on) =>
            current.update({
              ...profile,
              Pool: on ? [...models, m] : models.filter((item) => item !== m),
            })
          }
        />
      ) : (
        <p>当前程序未返回模型，可在模型目录中补充。</p>
      )}
      <p className="product-note">
        <Info size={14} />
        {models.length
          ? '模型不设会话数上限。并发任务数在「我的 Bot」中按 Bot 设置。'
          : '未启用轮询，使用默认模型。'}
      </p>
      <div className="rotation-limit">
        <ShieldCheck size={18} />
        <div>
          <strong>服务商限流</strong>
          <p>请求速率由模型服务商限制。收到 HTTP 429 时仅记录响应，不自动重试。</p>
        </div>
      </div>
      <button className="product-action" onClick={() => show(true)}>
        调度记录
      </button>
      {history && (
        <Dialog title="调度记录" close={() => show(false)}>
          <div className="execution-records">
            {pool.Recent.length
              ? pool.Recent.map((r, i) => (
                  <p key={i}>
                    {sessions.find((s) => s.ID === r.Session)?.Title ?? '主控规划'} · {r.Model} ·{' '}
                    {r.Reason} · {r.Response || r.State}
                  </p>
                ))
              : '暂无调度记录'}
          </div>
        </Dialog>
      )}
    </section>
  )
}
