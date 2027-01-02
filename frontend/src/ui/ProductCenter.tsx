import { PredictionOptions, type PredictionProps } from './PredictionOptions.js'
import { useState, type ReactNode } from 'react'
import { ChevronRight, Info, Plus, RefreshCw, Search } from 'lucide-react'
import { AgentIcon } from './Agent.js'
import { Dropdown } from './Dropdown.js'
import { Dialog } from './Controls.js'
import { ProductDetail, toggleModel, type ProductModels } from './ProductDetail.js'

export type Product = {
  id: string
  title: string
  vendor: string
  models: string[]
  reasoning?: Record<string, string[]>
  rotation?: string[]
  canSteer?: boolean
  profile: ProductModels
  current?: string
  source?: string
  ready: boolean
  status?: string
  accessBadge?: string
  access?: ReactNode
  update: (value: ProductModels) => void
  details?: ReactNode
  connect?: ReactNode
  disconnect?: () => void
}
export function enabledModels(p: Product) {
  return p.models.filter((m) => !p.profile.Disabled?.includes(m))
}
function chosen(p: Product) {
  const active = enabledModels(p)
  return [p.profile.Default, p.current].find((m) => m && active.includes(m)) || active[0]
}
export function ProductCenter({
  prediction,
  predict,
  resolvePrediction,
  catalogTarget,
  products,
  preferred,
  select,
  mode,
  changeMode,
  rescan,
  busy,
  pool,
  add,
}: PredictionProps & {
  catalogTarget?: string
  products: Product[]
  preferred: string
  select?: (id: string) => void
  mode: string
  changeMode?: (mode: string) => void
  rescan?: () => void
  busy?: boolean
  pool: ReactNode | ((add: (id: string) => void) => ReactNode)
  add?: (id: string, model: string, vendor: string) => void
}) {
  const [tab, show] = useState(catalogTarget ? '模型目录' : 'Agent 接入')
  const [detail, open] = useState('')
  const [filter, search] = useState(() => products.find((p) => p.id === catalogTarget)?.title || '')
  const [target, setTarget] = useState('')
  const [name, edit] = useState('')
  const [vendor, brand] = useState('')
  const active = products.filter((p) => p.ready)
  const current = active.find((p) => p.id === preferred) || active[0]
  const product = products.find((p) => p.id === detail)
  const other = products.filter((p) => !p.ready)
  const destination = products.find((p) => p.id === target)
  const valid =
    !!destination &&
    /^[a-zA-Z0-9_][a-zA-Z0-9.:/_-]{0,127}$/.test(name.trim()) &&
    name.trim() !== 'auto' &&
    !destination.models.includes(name.trim()) &&
    (target !== 'opencode' || name.includes('/'))
  const canAdd = active.filter((p) => ['codex', 'opencode'].includes(p.id))
  if (product)
    return (
      <ProductDetail
        key={product.id}
        id={product.id}
        title={product.title}
        models={product.models}
        reasoning={product.reasoning}
        rotation={product.rotation}
        canSteer={product.canSteer}
        profile={product.profile}
        current={product.current}
        source={product.source}
        defaultAgent={current === product}
        back={() => open('')}
        update={product.update}
        access={product.access}
        disconnect={
          product.disconnect
            ? () => {
                product.disconnect?.()
                open('')
              }
            : undefined
        }
      >
        {product.details}
      </ProductDetail>
    )
  const rows = active.flatMap((p) =>
    p.models.map((m) => ({
      p,
      m,
      provider:
        p.profile.Extra?.[m] || (p.id === 'opencode' ? m.split('/')[0] || p.vendor : p.vendor),
    })),
  )
  return (
    <section className="product-center" data-count={products.length}>
      <div className="product-tabs">
        {['Agent 接入', '模型目录', '轮询池'].map((t) => (
          <button key={t} aria-pressed={tab === t} onClick={() => show(t)}>
            {t}
          </button>
        ))}
      </div>
      {tab === 'Agent 接入' ? (
        <>
          <h3>
            新会话默认值
            {rescan && (
              <button onClick={rescan} disabled={busy}>
                <RefreshCw size={14} />
                {busy ? '检测中…' : '重新检测'}
              </button>
            )}
          </h3>
          {current && (
            <>
              <div className="pref-group product-default">
                <div>
                  默认 Agent
                  <Dropdown
                    label="默认 Agent"
                    heading="已接入"
                    value={current.id}
                    busy={!select}
                    options={active.map(({ id, title }) => ({
                      value: id,
                      label: title,
                      icon: <AgentIcon id={id} />,
                    }))}
                    select={(id) => select?.(id)}
                  />
                </div>
                <div>
                  模型选择
                  <Dropdown
                    label="模型选择"
                    heading="新会话"
                    value={mode}
                    busy={!changeMode}
                    options={[
                      { label: '自动轮询', value: 'auto' },
                      { label: '固定模型', value: 'fixed' },
                    ]}
                    select={(m) => changeMode?.(m)}
                  />
                </div>
              </div>
              <p className="product-note">
                <Info size={14} />
                {mode === 'auto'
                  ? '优先使用会话数最少的模型，数量相同时轮流使用。'
                  : '使用该 Agent 的星标模型，未指定时沿用本机默认。'}
              </p>
            </>
          )}
          <PredictionOptions
            products={active}
            prediction={prediction}
            predict={predict}
            resolvePrediction={resolvePrediction}
          />
          {[
            [active, '已接入'],
            [other, '本机未接入'],
          ].map(([group, label]) => {
            const list = group as Product[]
            return list.length ? (
              <section key={String(label)}>
                <h3>
                  {String(label)}
                  <span>{list.length}</span>
                </h3>
                <div className="pref-group">
                  {list.map((p) => (
                    <div key={p.id} className="product-item">
                      <button aria-label={p.title + ' 详情'} onClick={() => open(p.id)}>
                        <AgentIcon id={p.id} size={23} />
                        <span>
                          <strong>
                            {p.title}
                            {p === current && <em className="product-tag">默认</em>}
                            {p.ready && p.accessBadge && (
                              <em className="product-tag access-tag">{p.accessBadge}</em>
                            )}
                          </strong>
                          <small>
                            {p.vendor} · {p.ready ? enabledModels(p).length + ' 个模型' : p.status}
                          </small>
                        </span>
                        {p.ready && (
                          <span className="product-picked">{chosen(p) || '本机默认'}</span>
                        )}
                        {!p.ready && !p.connect && <span className="guide">查看接入</span>}
                        {p.ready && <ChevronRight size={16} />}
                      </button>
                      {p.connect}
                    </div>
                  ))}
                </div>
              </section>
            ) : null
          })}
        </>
      ) : tab === '模型目录' ? (
        <>
          <div className="catalog-tools">
            <label>
              <Search size={15} />
              <input
                type="search"
                aria-label="搜索模型"
                placeholder="搜索模型或服务商"
                value={filter}
                onChange={(e) => search(e.target.value)}
              />
            </label>
            {add && canAdd.length > 0 && (
              <button
                onClick={() => {
                  edit('')
                  brand('')
                  setTarget(
                    canAdd.find((p) => p.id === (catalogTarget || current?.id))?.id ||
                      canAdd[0]!.id,
                  )
                }}
              >
                <Plus size={15} />
                添加模型
              </button>
            )}
          </div>
          <div className="pref-group">
            {rows
              .filter(({ m, provider, p }) =>
                (m + ' ' + provider + ' ' + p.title)
                  .toLowerCase()
                  .includes(filter.toLowerCase().trim()),
              )
              .map(({ p, m, provider }) => {
                const enabled = enabledModels(p)
                const on = enabled.includes(m)
                return (
                  <div className="catalog-line" key={p.id + ':' + m}>
                    <button onClick={() => open(p.id)}>
                      <AgentIcon id={p.id} size={22} />
                      <strong>{m}</strong>
                      <span>{provider}</span>
                    </button>
                    <button
                      className="pref-switch"
                      role="switch"
                      aria-label={p.title + ' ' + m}
                      aria-checked={on}
                      disabled={on && enabled.length === 1}
                      onClick={() => p.update(toggleModel(p.profile, m, !on))}
                    >
                      <span />
                    </button>
                    <button aria-label={'查看 ' + p.title + ' ' + m} onClick={() => open(p.id)}>
                      <ChevronRight size={16} />
                    </button>
                  </div>
                )
              })}
          </div>
          <p className="product-note">
            <Info size={14} />
            对话工作台已启用 {active.reduce((count, p) => count + enabledModels(p).length, 0)}{' '}
            个模型。仅启用的模型会显示在对话的模型选择器中。
          </p>
        </>
      ) : typeof pool === 'function' ? (
        pool((id) => {
          edit('')
          brand('')
          setTarget(id)
        })
      ) : (
        pool
      )}
      {destination && (
        <Dialog title="添加模型" close={() => setTarget('')}>
          <div className="product-form">
            {canAdd.length > 1 && (
              <Dropdown
                label="所属 Agent"
                heading="选择执行者"
                value={target}
                select={setTarget}
                options={canAdd.map((p) => ({ label: p.title, value: p.id }))}
                busy={false}
              />
            )}
            <label>
              模型名称
              <input
                autoFocus
                aria-label="模型名称"
                placeholder={target === 'opencode' ? 'provider/model' : '模型 ID'}
                value={name}
                onChange={(e) => edit(e.target.value)}
              />
            </label>
            <label>
              服务商
              <input
                aria-label="服务商"
                value={vendor}
                placeholder={destination.vendor}
                onChange={(e) => brand(e.target.value)}
              />
            </label>
            <small>
              {name && !valid
                ? '请使用未重复的模型 ID，OpenCode 需使用 provider/model。'
                : '点击设置中心的「完成」后保存到本机，不修改 CLI 配置。'}
            </small>
            <div>
              <button onClick={() => setTarget('')}>取消</button>
              <button
                className="primary"
                disabled={!valid}
                onClick={() => {
                  add?.(target, name.trim(), vendor.trim() || destination.vendor)
                  setTarget('')
                  search('')
                }}
              >
                添加
              </button>
            </div>
          </div>
        </Dialog>
      )}
    </section>
  )
}
