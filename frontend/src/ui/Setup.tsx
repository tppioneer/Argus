import { nativeAgents, usable, type Installation } from '../client/capabilities.js'
import { AgentIcon } from './Agent.js'
import { programNames } from './AgentHistory.js'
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

export function LocalSetup({ finish }: { finish: (ids: string[]) => void }) {
  const [agents, found] = useState<Installation[]>([])
  const [selection, select] = useState<string[]>([])
  const [generation, rescan] = useState(0)
  const [loading, scan] = useState(true)
  const [failed, fail] = useState(false)
  const [checking, check] = useState(false)
  const [note, tell] = useState('')
  async function connect() {
    check(true)
    tell('')
    try {
      const scans = await Promise.all(selection.map((id) => nativeAgents.scan(id, '', true)))
      const verified = scans.flatMap((items) => items.slice(0, 1))
      const ready = verified.filter(usable).map((i) => i.Agent)
      if (ready.length === selection.length) {
        finish(ready)
        return
      }
      found((current) =>
        current.map((item) => verified.find((i) => i.Agent === item.Agent) ?? item),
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
          return kept.length ? kept : items.slice(0, 1).map((p) => p.Agent)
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
  return (
    <SetupFrame
      native
      scanning={loading}
      skip={() => finish([])}
      busy={checking}
      refresh={() => rescan(generation + 1)}
      subtitle={
        failed
          ? '读取安装信息失败，请重新检测。'
          : agents.length
            ? '检测到 ' + agents.length + ' 个 Agent，选择后即可使用已有配置。'
            : '暂未找到 Agent，可查看安装指引或稍后设置。'
      }
    >
      <div className="detected-agents">
        {agents.map((p) => {
          const picked = selection.includes(p.Agent)
          return (
            <button
              key={p.Agent}
              disabled={checking}
              className={'agent-card ' + (picked ? 'picked' : '')}
              title={p.Path}
              aria-pressed={picked}
              onClick={() =>
                select(picked ? selection.filter((id) => id !== p.Agent) : [...selection, p.Agent])
              }
            >
              {picked && <Check size={19} />}
              <div>
                <AgentIcon id={p.Agent} size={36} />
              </div>
              <strong>{programNames[p.Agent] || p.Agent}</strong>
              <small>{p.Reason ? '暂不可用' : p.Version || p.Source}</small>
              <footer>{selection[0] === p.Agent ? '默认 Agent' : p.Transport}</footer>
            </button>
          )
        })}
      </div>
      <p className="setup-note">{note || '接入时检查所选程序的版本和协议。'}</p>
      <button className="primary" disabled={checking || !selection.length} onClick={connect}>
        {checking ? '正在核对…' : '接入 ' + selection.length + ' 个 Agent'}
        <ArrowRight size={17} />
      </button>
    </SetupFrame>
  )
}
