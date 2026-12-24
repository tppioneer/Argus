import { SyncPicker } from './SyncPicker.js'
import { nativeAgents, usable, type Installation } from '../client/capabilities.js'
import { AgentIcon } from './Agent.js'
import { host } from '../client/projectBots.js'
import { programNames, type AgentSettings } from './AgentHistory.js'
import { useEffect, useState } from 'react'
import { ArrowRight, Check, RefreshCw, ShieldCheck } from 'lucide-react'
import type { Snapshot } from '../contracts/argus.js'
import type { Navigation } from './useNavigation.js'
import { CopyInstallPrompt, InstallationHelp } from './CopyInstallPrompt.js'
import { Dropdown } from './Dropdown.js'
import { CodexIcon } from './Workspace.js'
import brand from './Argus.svg'
import './setup.css'

// Decorative paths from the frozen setup frame.
function Orbits() {
  return (
    <svg
      className="argus-orbits"
      viewBox="0 0 1328 820"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="sweep" x1="0" y1="0" x2="1" y2="0">
          <stop stopColor="#318cd6" stopOpacity=".48" />
          <stop offset=".32" stopColor="#328fff" stopOpacity=".13" />
          <stop offset=".65" stopColor="#c9c8ff" stopOpacity=".16" />
          <stop offset="1" stopColor="#8279f2" stopOpacity=".53" />
        </linearGradient>
        <radialGradient id="haze">
          <stop stopColor="#99e8ff" stopOpacity=".36" />
          <stop offset="1" stopColor="#9abfff" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="violet">
          <stop stopColor="#c1bcff" stopOpacity=".5" />
          <stop offset="1" stopColor="#abbdff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="-50" cy="793" rx="700" ry="444" fill="url(#haze)" />
      <ellipse cx="1432" cy="764" rx="680" ry="630" fill="url(#violet)" />
      {[0, 1, 2, 3].map((j) => (
        <ellipse
          key={j}
          cx="664"
          cy="215"
          rx={760 + j * 79}
          ry={545 + j * 38}
          transform="rotate(-10 664 215)"
          stroke="url(#sweep)"
          opacity={0.54 - j * 0.08}
          fill="none"
        />
      ))}
      <ellipse
        cx="570"
        cy="293"
        rx="867"
        ry="500"
        transform="rotate(11 570 293)"
        fill="none"
        stroke="white"
        strokeWidth="1.6"
        opacity=".8"
      />
      {Array.from({ length: 100 }, (_, j) => {
        const i = j % 50,
          side = j < 50 ? 1 : -1
        const a = Math.sin(j * 3.54 + 2.11),
          b = Math.sin(j * 13.15 + 4.11)
        return (
          <circle
            key={j}
            cx={664 + side * (643 - (i / 50) ** 2 * 620 - a * 34)}
            cy={531 + 267 * (i / 50) ** 0.5 + b * 83 + (side === 1 ? -63 : 49)}
            r={j % 11 === 1 ? 2 : 0.45 + (1 + a) * 0.39}
            fill={side === 1 ? '#6966d3' : '#199de4'}
            opacity={0.16 + 0.08 * (1 + a)}
          />
        )
      })}
    </svg>
  )
}

export function Setup({
  codex,
  nav,
  refresh,
  offline,
}: {
  codex: Snapshot['codex']
  nav: Navigation
  refresh: () => void
  offline: boolean
}) {
  const { status, models } = codex
  const [scanning, scan] = useState(!nav.connected)
  const [chosen, choose] = useState(nav.prefs.lastModelId)
  const model = models.includes(chosen) ? chosen : (models[0] ?? '')
  const available = status === 'available' || status === 'connected'
  const description = offline
    ? '检测失败，请重新检测'
    : status === 'missing'
      ? '未安装 Codex'
      : status === 'signedOut'
        ? '请先登录 Codex'
        : nav.connected
          ? '已连接'
          : models.length + ' 个模型可用'
  useEffect(() => {
    if (!scanning) return
    const timer = setTimeout(() => scan(false), 1700)
    return () => clearTimeout(timer)
  }, [scanning])
  return (
    <SetupFrame
      scanning={scanning}
      skip={nav.leaveSetup}
      busy={nav.busy}
      connected={nav.connected}
      refresh={() => {
        nav.clearDetectionError()
        scan(true)
        refresh()
      }}
      subtitle={
        offline
          ? '无法读取模拟连接状态。'
          : available
            ? '检测到 1 个 Agent，沿用已有模型配置。'
            : '完成安装和登录后，请重新检测。'
      }
    >
      <div className={'agent-card ' + (available && !offline ? 'picked' : '')}>
        {available && !offline && <Check size={19} />}
        <div>
          <CodexIcon size={36} />
        </div>
        <h2>Codex</h2>
        <small>{description}</small>
        {available && !!models.length && !offline && (
          <footer>
            {nav.connected ? (
              <span>{models.join(' · ')}</span>
            ) : (
              <Dropdown
                label="默认模型"
                heading="Codex 的模型"
                value={model}
                options={models.map((value) => ({ value, label: value }))}
                busy={nav.disabled}
                select={choose}
              />
            )}
          </footer>
        )}
      </div>
      <p className="setup-note" role="status">
        {nav.error || '仅使用模拟数据，不会启动本机程序。'}
      </p>
      {nav.reload ? (
        <button className="primary" onClick={() => location.reload()}>
          重新加载
        </button>
      ) : nav.connected ? (
        <button className="primary" onClick={nav.leaveSetup}>
          完成
        </button>
      ) : (
        <button
          className="primary"
          disabled={nav.disabled || !available || offline}
          onClick={() => nav.connect(model)}
        >
          {nav.busy ? '连接中…' : '连接 Codex'}
          <ArrowRight size={17} />
        </button>
      )}
    </SetupFrame>
  )
}

function SetupFrame({
  children,
  native,
  scanning,
  skip,
  busy,
  connected,
  refresh,
  subtitle,
}: {
  children: React.ReactNode
  native?: boolean
  scanning: boolean
  skip: () => void
  busy: boolean
  connected?: boolean
  refresh: () => void
  subtitle: string
}) {
  return (
    <main className="setup">
      <Orbits />
      <header>
        {!scanning && (
          <button onClick={skip} disabled={busy}>
            {connected ? '返回工作台' : '稍后设置'}
          </button>
        )}
      </header>
      {scanning ? (
        <section className="scan" role="status">
          <div className="radar">
            <div />
            <span>
              <CodexIcon size={35} />
            </span>
            <img width={95} src={brand} alt="" />
          </div>
          <h1>欢迎使用 Argus</h1>
          <p>正在检测本机已安装的 Agent…</p>
          <div className="progress" />
        </section>
      ) : (
        <section>
          <img className="hero" width={63} src={brand} alt="" />
          <h1>接入本机 Agent</h1>
          <p>{subtitle}</p>
          {children}
          <div className="setup-helpers">
            <button className="rescan" disabled={busy} onClick={refresh}>
              <RefreshCw size={14} />
              重新检测
            </button>
            <CopyInstallPrompt product="codex" />
            <InstallationHelp />
          </div>
        </section>
      )}
      <footer>
        <ShieldCheck size={15} />
        {native ? '仅查找本机安装，发送时再连接所选 Agent。' : '模拟检测，不读取项目文件或密钥。'}
      </footer>
    </main>
  )
}

export function LocalSetup({ finish }: { finish: (ids: string[], project?: string) => void }) {
  const [agents, found] = useState<Installation[]>([])
  const [selection, select] = useState<string[]>([])
  const [generation, rescan] = useState(0)
  const [loading, scan] = useState(true)
  const [failed, fail] = useState(false)
  const [checking, check] = useState(false)
  const [note, tell] = useState('')
  const [models, choose] = useState<Record<string, string>>({})
  const [connected, setConnected] = useState<string[]>()
  async function inspect(id: string, force: boolean) {
    const [candidate] = await nativeAgents.scan(id, '', force)
    if (id === 'opencode' && (!candidate || !usable(candidate))) {
      const [other] = await nativeAgents.scan('opencode-acp', '', force)
      if (other && usable(other)) return other
    }
    return candidate
  }
  async function preview(id: string) {
    check(true)
    try {
      const candidate = await inspect(id, true)
      if (candidate)
        found((items) =>
          items.map((item) => (item.Agent === id ? { ...candidate, Agent: id } : item)),
        )
      tell(
        candidate?.Reason ||
          (!candidate?.Models?.length ? '程序未返回模型列表，可沿用本机默认。' : ''),
      )
    } catch {
      tell('未能核对模型，可稍后在设置中重试。')
    } finally {
      check(false)
    }
  }
  async function connect() {
    check(true)
    tell('')
    try {
      const scans = await Promise.all(selection.map((id) => inspect(id, false)))
      const ready = selection.filter((_, i) => scans[i] && usable(scans[i]!))
      if (ready.length === selection.length) {
        const prefs = await host<AgentSettings>('Preferences')
        const Products = { ...prefs.Products }
        for (const item of agents) {
          const id = item.Agent.replace('-acp', '')
          const picked = ready.includes(item.Agent)
          const current = scans[selection.indexOf(item.Agent)]
          const model = models[item.Agent]
          Products[id] = {
            ...Products[id],
            Disconnected: !picked,
            ...(model && current?.Models?.includes(model) ? { Default: model } : {}),
          }
        }
        const ids = scans.map((i) => i!.Agent)
        await host('SavePreferences', {
          ...prefs,
          Products,
          DefaultAgent: ids[0],
          ...(models[selection[0] || ''] ? { ModelMode: 'fixed' } : {}),
        })
        setConnected(ids)
        return
      }
      found((items) =>
        items.map((item) => {
          const info = scans[selection.indexOf(item.Agent)]
          return info ? { ...info, Agent: item.Agent } : item
        }),
      )
      select(ready)
      const unavailable = selection
        .filter((id) => !ready.includes(id))
        .map((id) => programNames[id] || id)
      tell(unavailable.join('、') + ' 暂不可用。可稍后在设置中查看诊断。')
    } catch {
      tell('无法核对程序，请重新检测。')
    } finally {
      check(false)
    }
  }
  useEffect(() => {
    tell('')
    let closed = false
    scan(true)
    fail(false)
    const pause = new Promise<void>((resolve) => setTimeout(resolve, 900))
    Promise.all([nativeAgents.discover(), pause])
      .then(([list]) => {
        if (closed) return
        const items = list.filter(
          (p, i) =>
            list.findIndex((q) => q.Agent.replace(/-acp$/, '') === p.Agent.replace(/-acp$/, '')) ===
            i,
        )
        found(items)
        select((previous) => {
          const kept = previous.filter((id) => items.some((p) => p.Agent === id))
          return kept.length ? kept : items.map((p) => p.Agent)
        })
      })
      .catch(() => {
        if (!closed) {
          fail(true)
          found([])
          select([])
        }
      })
      .finally(() => {
        if (!closed) scan(false)
      })
    return () => {
      closed = true
    }
  }, [generation])
  if (connected)
    return (
      <SyncPicker
        request={{ agents: connected }}
        back={() => setConnected(undefined)}
        close={() => finish(connected)}
        done={async (id) => finish(connected, id)}
      />
    )
  return (
    <main className="sc-intro">
      <section className="sync-form narrow sc-first">
        <div className="sc-top">
          <div className="sc-symbol">
            <img src={brand} alt="" />
          </div>
          <div>
            <small>初次设置　 1 / 2</small>
            <h2>接入你的 Agent</h2>
            <p>
              {loading
                ? '正在检测本机安装…'
                : failed
                  ? '读取安装信息失败，请重新检测。'
                  : agents.length
                    ? '已检测到 ' +
                      agents.length +
                      ' 款本机 Agent。选择后，下一步可以查找已有项目。'
                    : '暂未发现 Agent，可查看安装指引或稍后设置。'}
            </p>
          </div>
        </div>
        <div className="sc-scroll detected-agents">
          {agents.map((p) => {
            const picked = selection.includes(p.Agent)
            return (
              <div className={'sc-first-row ' + (picked ? 'selected' : '')} key={p.Agent}>
                <button
                  className="sc-primary"
                  disabled={checking}
                  title={p.Path}
                  aria-pressed={picked}
                  onClick={() =>
                    select(
                      picked ? selection.filter((id) => id !== p.Agent) : [...selection, p.Agent],
                    )
                  }
                >
                  <span className="sc-symbol">
                    <AgentIcon id={p.Agent} size={22} />
                  </span>
                  <span>
                    <strong>{programNames[p.Agent] || p.Agent}</strong>
                    <small>
                      {p.Reason ||
                        (
                          {
                            codex: '可读取原生项目及分组',
                            dsh: '按会话目录查找项目',
                            zcode: '按工作区目录查找项目',
                            agy: '原生 CLI 会话库',
                          } as Record<string, string>
                        )[p.Agent] ||
                        '按会话目录查找项目'}
                    </small>
                  </span>
                </button>
                {p.Models?.length ? (
                  <Dropdown
                    label={p.Agent + ' 默认模型'}
                    heading="新会话默认模型"
                    options={p.Models.map((value) => ({ value, label: value }))}
                    busy={checking}
                    value={models[p.Agent] || p.DefaultModel || p.Models[0] || ''}
                    select={(m) => choose({ ...models, [p.Agent]: m })}
                  />
                ) : (
                  <button className="sc-good" disabled={checking} onClick={() => preview(p.Agent)}>
                    检测模型
                  </button>
                )}
                <button
                  className="sc-box"
                  role="checkbox"
                  aria-label={'选择 ' + p.Agent}
                  aria-checked={picked}
                  disabled={checking}
                  onClick={() =>
                    select(
                      picked ? selection.filter((id) => id !== p.Agent) : [...selection, p.Agent],
                    )
                  }
                >
                  {picked && <Check />}
                </button>
              </div>
            )
          })}
        </div>
        {note && (
          <p role="status" className="sc-warn">
            {note}
          </p>
        )}
        <div className="sc-helpers">
          <ShieldCheck />
          列表同步仅获取会话摘要，打开后加载正文。
          <button
            className="sc-right"
            disabled={checking || loading}
            onClick={() => {
              choose({})
              rescan(generation + 1)
            }}
          >
            重新检测
          </button>
          <InstallationHelp />
        </div>
        <div className="sc-foot">
          <button className="sc-link" disabled={checking} onClick={() => finish([])}>
            稍后设置
          </button>
          <small className="sc-right">已选 {selection.length} 款</small>
          <button
            className="primary"
            disabled={checking || loading || !selection.length}
            onClick={connect}
          >
            {checking ? '正在核对…' : '下一步'}
            <ArrowRight />
          </button>
        </div>
      </section>
    </main>
  )
}
