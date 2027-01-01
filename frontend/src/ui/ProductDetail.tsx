import { ToolNavigation } from './ToolNavigation.js'
import { useDirectory } from '../client/directory.js'
import { useContext } from 'react'
import { Puzzle, ArrowLeft, History, Info, RefreshCw, Star, Unplug } from 'lucide-react'
import type { ReactNode } from 'react'
import { AgentIcon } from './Agent.js'
import { Dropdown } from './Dropdown.js'
import { effortOptions } from './EffortPicker.js'
import './products.css'

export type ProductModels = {
  Efforts?: Record<string, string> | null
  SteerOnEnter?: boolean
  ComposerPredictions?: boolean
  Pool?: string[] | null
  Extra?: Record<string, string> | null
  Disconnected?: boolean
  Default?: string
  DefaultAccess?: string
  Disabled?: string[] | null
}
export function toggleModel(profile: ProductModels, model: string, active: boolean): ProductModels {
  const disabled = new Set(profile.Disabled)
  if (active) disabled.delete(model)
  else disabled.add(model)
  return {
    ...profile,
    Disabled: [...disabled],
    Default: disabled.has(profile.Default || '') ? '' : profile.Default,
  }
}

export function ProductDetail({
  id,
  title,
  models,
  canSteer,
  reasoning,
  rotation = [],
  profile,
  current,
  source,
  defaultAgent,
  back,
  update,
  disconnect,
  access,
  composerOptions,
  children,
}: {
  id: string
  title: string
  models: string[]
  canSteer?: boolean
  reasoning?: Record<string, string[]>
  rotation?: string[]
  profile: ProductModels
  current?: string
  source?: string
  defaultAgent?: boolean
  back: () => void
  update: (profile: ProductModels) => void
  disconnect?: () => void
  access?: ReactNode
  composerOptions?: ReactNode
  children?: ReactNode
}) {
  const { supports } = useDirectory()
  const jump = useContext(ToolNavigation)
  const enabled = models.filter((m) => !profile.Disabled?.includes(m))
  const chosen = [profile.Default, current].find((m) => m && enabled.includes(m))
  return (
    <section className="product-detail">
      <div className="product-title">
        <button aria-label="返回 Agent 接入" onClick={back}>
          <ArrowLeft size={18} />
        </button>
        <AgentIcon id={id} size={24} />
        <strong>{title}</strong>
        {defaultAgent && <small>默认 Agent</small>}
        {jump && supports(id, 'extensions') && (
          <button
            className="product-tools"
            aria-label={title + ' 的工具与技能'}
            onClick={() => jump(id)}
          >
            <Puzzle size={14} />
            工具与技能
          </button>
        )}
        {disconnect && (
          <button className="unlink" onClick={disconnect}>
            <Unplug size={14} />
            断开接入
          </button>
        )}
      </div>
      {access}
      {composerOptions && <h3>会话输入</h3>}
      <div className="pref-group">
        {composerOptions}
        <div className="pref-row">
          <div>
            <strong>新会话连续发送</strong>
            <small>
              {canSteer ? '任务运行时，按 Enter 发送后续消息的方式。' : '当前连接仅支持排队。'}
            </small>
          </div>
          <div className="scope-segment">
            {[false, true].map((steer) => (
              <button
                key={String(steer)}
                disabled={steer && !canSteer}
                aria-pressed={steer === !!(canSteer && profile.SteerOnEnter)}
                onClick={() => update({ ...profile, SteerOnEnter: steer })}
              >
                {steer ? '立即引导' : '排队'}
              </button>
            ))}
          </div>
        </div>
      </div>
      <h3>
        可用模型{' '}
        <span>
          {enabled.length} / {models.length}
        </span>
        <button
          onClick={() => update({ ...profile, Default: '', Disabled: [], Efforts: {}, Pool: null })}
        >
          <RefreshCw size={14} />
          沿用 {title} 默认设置
        </button>
      </h3>
      {models.length > 0 ? (
        <div className="pref-group product-models">
          <div className="product-line model-head">
            <span>启用模型</span>
            <span>自动轮询</span>
            <span>思考强度</span>
            <span>默认</span>
          </div>
          {models.map((m) => {
            const options = effortOptions(reasoning?.[m]).filter((o) => o.label !== '默认')
            const saved = profile.Efforts?.[m]
            const on = enabled.includes(m)
            const participating = rotation.includes(m)
            return (
              <div className="product-line" key={m}>
                <label>
                  <input
                    type="checkbox"
                    checked={enabled.includes(m)}
                    disabled={enabled.length === 1 && enabled.includes(m)}
                    onChange={(e) => update(toggleModel(profile, m, e.target.checked))}
                  />
                  {m}
                </label>
                <button
                  className="pref-switch"
                  role="switch"
                  aria-label={m + ' 自动轮询'}
                  disabled={!on}
                  aria-checked={on && participating}
                  onClick={() =>
                    update({
                      ...profile,
                      Pool: participating ? rotation.filter((id) => id !== m) : [...rotation, m],
                    })
                  }
                >
                  <span />
                </button>
                <Dropdown
                  placement="floating"
                  label={m + ' 思考强度'}
                  heading="思考强度"
                  options={[{ value: '', label: '默认' }, ...options]}
                  busy={!on || !options.length}
                  value={saved && options.some((o) => o.value === saved) ? saved : ''}
                  select={(level) => {
                    const efforts = { ...profile.Efforts }
                    if (level) efforts[m] = level
                    else delete efforts[m]
                    update({ ...profile, Efforts: efforts })
                  }}
                />
                <button
                  disabled={!on}
                  aria-pressed={chosen === m}
                  aria-label={m + ' 默认模型'}
                  onClick={() => update({ ...profile, Default: m })}
                >
                  <Star size={16} fill={chosen === m ? 'currentColor' : 'none'} />
                </button>
              </div>
            )
          })}
        </div>
      ) : (
        <p className="pref-note">当前程序未报告模型，请检查接入状态或沿用本机配置。</p>
      )}
      <p className="product-note">
        <Info size={14} />
        {source ? source + ' · ' : ''}
        自动轮询按实际分配的模型使用对应思考强度。「默认」沿用模型自身设置。
      </p>
      {children}
    </section>
  )
}

export function HistoryOptions({
  index,
  scope,
  change,
  submit,
  note,
}: {
  index: boolean
  scope: string
  change: (index: boolean, scope: string) => void
  submit: () => void
  note: string
}) {
  return (
    <>
      <h3>
        <History size={16} />
        旧版只读索引
      </h3>
      <div className="pref-group">
        <div className="pref-row">
          <div>
            <strong>在本机建立会话索引</strong>
            <small>可在上方查找并关联原线程，核对成功后可续聊。</small>
          </div>
          <button
            className="pref-switch"
            role="switch"
            aria-label="在本机建立会话索引"
            aria-checked={index}
            onClick={() => change(!index, scope)}
          >
            <span />
          </button>
        </div>
        <div className="pref-row">
          <div>同步范围</div>
          <div className="scope-segment">
            {['当前项目', '全部已添加项目'].map((v, i) => (
              <button
                key={v}
                aria-pressed={scope === (i ? 'all' : 'current')}
                onClick={() => change(index, i ? 'all' : 'current')}
              >
                {v}
              </button>
            ))}
          </div>
        </div>
      </div>
      {index && (
        <button className="product-action" onClick={submit}>
          保存并导入
        </button>
      )}
      {note && <small role="status">{note}</small>}
    </>
  )
}
