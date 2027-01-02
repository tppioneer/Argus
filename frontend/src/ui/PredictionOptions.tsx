import { useEffect, useRef, useState } from 'react'
import type { PredictionSettings } from '../contracts/argus.js'
import { Dropdown } from './Dropdown.js'
import { Row, Toggle } from './SettingsFrame.js'
import { AgentIcon } from './Agent.js'
import type { Product } from './ProductCenter.js'

type Route = { ID: string; Mode: string; Destination: string }
export type PredictionProps = {
  prediction?: PredictionSettings
  predict: (value: PredictionSettings) => void
  resolvePrediction?: (agent: string, model: string) => Promise<Route>
}
const initial = { Enabled: false, Agent: '', Model: '', Route: '' }
const descriptions: Record<string, string> = {
  api: '轻量 API 直连 · 无需额外启动 Agent 进程，按 API 用量计费。',
  codex:
    'Codex 原生认证 · 优先复用当前进程，其他会话按需启动。复用时 Linux 回环测试增加约 11–15 MiB，可能消耗订阅额度。',
  acp: 'OpenCode 原生认证 · 按需启动一个隔离进程，用后退出。Linux 回环测试单实例约 477 MiB，可能消耗额外额度。',
  mock: '模拟预测 · 不调用真实服务。',
}

export function PredictionOptions({
  products,
  prediction = initial,
  predict,
  resolvePrediction,
}: PredictionProps & { products: Product[] }) {
  const { Enabled, Agent, Model, Route } = prediction
  const [route, show] = useState<Route>()
  const [switched, warn] = useState(false)
  const latest = useRef({ resolvePrediction, predict })
  latest.current = { resolvePrediction, predict }
  const candidates = products.filter((p) => ['codex', 'opencode', 'dsh'].includes(p.id))
  const current = candidates.find((p) => p.id === Agent)
  const models = current
    ? current.models.filter(
        (m) => m !== 'auto' && m !== 'default' && !current.profile.Disabled?.includes(m),
      )
    : []
  const available = models.includes(Model)
  useEffect(() => {
    show(undefined)
    if (!Enabled || !available) return
    let active = true
    const resolve = latest.current.resolvePrediction
    const result = resolve
      ? resolve(Agent, Model)
      : Promise.resolve({ Mode: 'mock', ID: 'mock', Destination: '模拟工作区' })
    void result
      .catch(() => ({ Mode: '', ID: '', Destination: '' }))
      .then((v) => {
        if (!active) return
        show(v)
        if (v.ID && !Route) latest.current.predict({ Enabled, Agent, Model, Route: v.ID })
      })
    return () => {
      active = false
    }
  }, [Agent, Model, Enabled, available, Route])
  const note = !current
    ? '请选择已接入的预测 Agent。'
    : !available
      ? '请选择固定模型，预测不参与自动轮询。'
      : !route
        ? '正在核对调用方式…'
        : !route.ID
          ? '无法确认此模型的授权或隔离方式，已暂停预测。'
          : Route !== route.ID
            ? '调用配置已变化，请重新选择模型。'
            : route.Destination + ' · ' + descriptions[route.Mode]
  return (
    <>
      <h3>输入框预测</h3>
      <div className="pref-group">
        <Row
          title="预测下一条消息"
          note="根据已发送的对话和本地习惯生成建议。按 Tab 填入草稿，按 Esc 忽略。"
        >
          <Toggle
            label="预测下一条消息"
            checked={Enabled}
            change={(on) => predict({ ...prediction, Enabled: on })}
          />
        </Row>
        {Enabled && (
          <div className="product-default prediction-select">
            <div>
              预测 Agent
              <Dropdown
                label="预测 Agent"
                heading="已接入"
                busy={!candidates.length}
                value={Agent}
                triggerLabel={!current ? '请选择' : undefined}
                options={candidates.map((p) => ({
                  value: p.id,
                  label: p.title,
                  icon: <AgentIcon id={p.id} />,
                }))}
                select={(id) => {
                  if (id !== Agent) {
                    if (Agent) warn(true)
                    predict({ ...initial, Enabled: true, Agent: id })
                  }
                }}
              />
            </div>
            <div>
              预测模型
              <Dropdown
                label="预测模型"
                heading="固定模型"
                busy={!models.length}
                value={Model}
                triggerLabel={available ? undefined : '请选择'}
                options={models.map((m) => ({ value: m, label: m }))}
                select={(m) => predict({ ...prediction, Model: m, Route: '' })}
              />
            </div>
          </div>
        )}
      </div>
      {Enabled && (
        <div className="prediction-note" role="status">
          <div>{note}</div>
          {resolvePrediction && (
            <div>
              {switched ? '切换后保留本地习惯，不移交原生会话。' : ''}
              所选服务会收到当前会话的近期文字和相关习惯摘要。实际内存以本机为准。
            </div>
          )}
        </div>
      )}
    </>
  )
}
