import { useDirectory } from '../client/directory.js'
import { SyncPicker } from './SyncPicker.js'
import { nativeAgents, usable, type Installation } from '../client/capabilities.js'
import { AgentIcon } from './Agent.js'
import { host } from '../client/projectBots.js'
import { type AgentSettings } from './AgentHistory.js'
import {
  accessDescriptions,
  accessLabel,
  supportsYolo,
  yoloExclusionReason,
  yoloModeFor,
} from '../client/access.js'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowRight, Check, RefreshCw, ShieldAlert, ShieldCheck } from 'lucide-react'
import type { Snapshot } from '../contracts/argus.js'
import type { Navigation } from './useNavigation.js'
import { CopyInstallPrompt, InstallationHelp } from './CopyInstallPrompt.js'
import { Dialog } from './Controls.js'
import { Dropdown } from './Dropdown.js'
import { CodexIcon } from './Workspace.js'
import brand from './Argus.svg'
import './setup.css'
import { useSetupProgress, type SetupLog } from './SetupProgress.js'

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

export function LocalSetup({
  finish,
}: {
  finish: (ids: string[], project?: string, trace?: SetupLog) => void
}) {
  const { product: owner, labels: programNames } = useDirectory()
  const [agents, found] = useState<Installation[]>([])
  const [selection, select] = useState<string[]>([])
  const [generation, rescan] = useState(0)
  const [loading, scan] = useState(true)
  const [failed, fail] = useState(false)
  const [checking, check] = useState(false)
  const [note, tell] = useState('')
  const [models, choose] = useState<Record<string, string>>({})
  const setup = useSetupProgress()
  const [skipped, setSkipped] = useState('')
  const [retry, setRetry] = useState(false)
  function exit(ids: string[], project?: string) {
    const trace = setup.begin('workspace', ids.length)
    trace('route', project ? 'accepted' : 'skipped', '', ids.length)
    finish(ids, project, trace)
  }
  const [connected, setConnected] = useState<string[]>()
  const [yoloEnabled, setYoloEnabled] = useState(false)
  const [confirmedYolo, setConfirmedYolo] = useState<Record<string, string>>({})
  const [yoloReview, setYoloReview] = useState<{
    eligible: {
      agent: string
      product: string
      name: string
      mode: string
      modeLabel: string
      impact: string
    }[]
    excluded: { agent: string; name: string; reason: string }[]
  }>()
  async function inspect(id: string, force: boolean) {
    const [candidate] = await nativeAgents.scan(id, '', force)
    if (id === 'opencode' && (!candidate || !usable(candidate))) {
      const [other] = await nativeAgents.scan('opencode-acp', '', force)
      if (other && usable(other)) return other
    }
    return candidate
  }
  async function toggleYolo() {
    if (checking || loading || !selection.length) return
    if (yoloEnabled) {
      setup.begin('access', selection.length)('confirm', 'disabled')
      setYoloEnabled(false)
      setConfirmedYolo({})
      return
    }
    check(true)
    tell('')
    try {
      const scans = await setup.scan('access', selection, (id) => inspect(id, false))
      found((items) =>
        items.map((item) => {
          const idx = selection.indexOf(item.Agent)
          const info = idx >= 0 ? scans[idx] : undefined
          return info ? { ...info, Agent: item.Agent } : item
        }),
      )
      const eligible: NonNullable<typeof yoloReview>['eligible'] = []
      const excluded: NonNullable<typeof yoloReview>['excluded'] = []
      for (let i = 0; i < selection.length; i++) {
        const id = selection[i]!
        const info = scans[i]
        const product = owner(id)
        const name = programNames[product] || programNames[id] || id
        if (!info || !usable(info)) {
          excluded.push({
            agent: id,
            name,
            reason: info?.Reason || '当前安装暂不可用，请先检查登录与配置',
          })
          continue
        }
        const channel = info.Agent
        if (supportsYolo(info, channel)) {
          const mode = yoloModeFor(channel)
          eligible.push({
            agent: id,
            product,
            name,
            mode,
            modeLabel: accessLabel(channel, mode),
            impact: accessDescriptions(channel)[mode] || '自动批准工具权限并减少确认',
          })
        } else {
          excluded.push({
            agent: id,
            name,
            reason: yoloExclusionReason(info, channel),
          })
        }
      }
      setup.log.current('access', 'ok', '', eligible.length)
      setYoloReview({ eligible, excluded })
    } catch {
      tell('无法核对所选 Agent 的权限能力，请重试。')
    } finally {
      setup.clear()
      check(false)
    }
  }
  async function preview(id: string) {
    check(true)
    try {
      const [candidate] = await setup.scan('preview', [id], (key) => inspect(key, true))
      if (!candidate) {
        tell('未能核对模型，可稍后在设置中重试。')
        return
      }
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
      setup.clear()
      check(false)
    }
  }
  async function connect() {
    if (checking || loading || !selection.length) return
    check(true)
    tell('')
    const force = retry
    setRetry(false)
    let step = '检测'
    try {
      const scans = await setup.scan(force ? 'retry' : 'next', selection, (id) =>
        inspect(id, force),
      )
      const trace = setup.log.current
      const name = (id: string) => programNames[owner(id)] || programNames[id] || id
      const ready = selection.filter((_, i) => scans[i] && usable(scans[i]!))
      const missing = selection.filter((_, i) => scans[i]?.MissingModel && !usable(scans[i]!))
      const blocked = selection.filter((id) => !ready.includes(id) && !missing.includes(id))
      found((items) =>
        items.map((item) => {
          const info = scans[selection.indexOf(item.Agent)]
          return info ? { ...info, Agent: item.Agent } : item
        }),
      )
      if (blocked.length) {
        trace('next', 'blocked', '', blocked.length)
        tell(
          blocked
            .map((id) => {
              const current = scans[selection.indexOf(id)]
              return (
                name(id) +
                ' · ' +
                (current?.ModelIssue || current?.Reason || '未能完成检测，请检查安装。')
              )
            })
            .join('  '),
        )
        setRetry(true)
        return
      }
      step = '读取偏好'
      const prefs = await setup.measure(trace, 'preferences', '', () =>
        host<AgentSettings>('Preferences'),
      )
      const Products = { ...prefs.Products }
      for (const item of agents) {
        const id = owner(item.Agent)
        const picked = ready.includes(item.Agent)
        const current = scans[selection.indexOf(item.Agent)]
        const model = models[item.Agent]
        const savedMode =
          picked &&
          yoloEnabled &&
          confirmedYolo[id] &&
          current &&
          supportsYolo(current, current.Agent)
            ? confirmedYolo[id]
            : ''
        Products[id] = {
          ...Products[id],
          Disconnected: !picked,
          DefaultAccess: savedMode,
          ...(picked && model && current?.Models?.includes(model) ? { Default: model } : {}),
        }
      }
      const ids = ready.map((id) => scans[selection.indexOf(id)]!.Agent)
      step = '保存偏好'
      await setup.measure(trace, 'save', '', () =>
        host('SavePreferences', {
          ...prefs,
          Products,
          DefaultAgent: ids[0] || '',
          ...(ready[0] && models[ready[0]] ? { ModelMode: 'fixed' } : {}),
        }),
      )
      for (const id of ready)
        trace('permission', Products[owner(id)]?.DefaultAccess ? 'enabled' : 'disabled', id)
      setSkipped(missing.map(name).join('、'))
      trace('route', 'start', '', ids.length)
      setConnected(ids)
    } catch {
      setup.log.current('next', 'error')
      tell(step + '失败。请重试，已保留本次选择。')
      setRetry(true)
    } finally {
      setup.clear()
      check(false)
    }
  }
  useEffect(() => {
    tell('')
    let closed = false
    setRetry(false)
    scan(true)
    fail(false)
    const pause = new Promise<void>((resolve) => setTimeout(resolve, 900))
    const trace = setup.begin(generation ? 'retry' : 'agents', 0)
    Promise.all([setup.measure(trace, 'discover', '', () => nativeAgents.discover()), pause])
      .then(([list]) => {
        if (closed) return
        const items = list.filter(
          (p, i) => list.findIndex((q) => owner(q.Agent) === owner(p.Agent)) === i,
        )
        trace('agents', 'shown', '', items.length)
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
        trace={setup.log.current}
        skipped={skipped}
        back={() => {
          setup.begin('back', 0)('agents', 'shown')
          setConnected(undefined)
        }}
        close={() => exit(connected)}
        done={async (id) => exit(connected, id)}
      />
    )
  return (
    <main className="sc-intro">
      {setup.progress}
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
            {retry && (
              <button className="sc-link" disabled={checking} onClick={connect}>
                重试
              </button>
            )}
          </p>
        )}
        <div className="sc-auto sc-yolo">
          <div className="sc-symbol">{yoloEnabled ? <ShieldAlert /> : <ShieldCheck />}</div>
          <div>
            <b>为所选 Agent 一键开启完全访问 / YOLO</b>
            <small>
              {yoloEnabled
                ? (() => {
                    const active = Object.keys(confirmedYolo).filter((pid) =>
                      selection.some((s) => owner(s) === pid),
                    )
                    return active.length
                      ? '已确认：' +
                          active.map((pid) => programNames[pid] || pid).join('、') +
                          '（仅影响新建普通会话，可在设置中关闭）'
                      : '当前已选列表中无已确认的 Agent，关闭后重新开启可重新核对。'
                  })()
                : '默认关闭。未开启时新建会话沿用各 Agent 的原生默认策略。'}
            </small>
          </div>
          <button
            role="switch"
            aria-label="为所选 Agent 一键开启完全访问 / YOLO"
            aria-checked={yoloEnabled}
            disabled={checking || loading || !selection.length}
            className="sc-switch sc-right"
            onClick={() => void toggleYolo()}
          >
            <i />
          </button>
        </div>
        <div className="sc-helpers">
          <ShieldCheck />
          部分 Agent 需安装 CLI 版本。
          <button
            className="sc-right"
            disabled={checking || loading}
            onClick={() => {
              choose({})
              setYoloEnabled(false)
              setConfirmedYolo({})
              rescan(generation + 1)
            }}
          >
            重新检测
          </button>
          <InstallationHelp />
        </div>
        {yoloReview &&
          createPortal(
            <Dialog
              title="为所选 Agent 一键开启完全访问 / YOLO？"
              busy={checking}
              close={() => {
                setup.log.current('confirm', 'cancelled')
                setYoloReview(undefined)
              }}
            >
              <div className="access-confirm sc-yolo-confirm">
                {yoloReview.eligible.length > 0 ? (
                  <>
                    <p>以下已选 Agent 将在新建普通会话时默认启用完全访问 / YOLO：</p>
                    <ul className="sc-yolo-list">
                      {yoloReview.eligible.map((item) => (
                        <li key={item.product}>
                          <strong>
                            {item.name} · {item.modeLabel}
                          </strong>
                          <span>{item.impact}</span>
                        </li>
                      ))}
                    </ul>
                  </>
                ) : (
                  <p>当前所选 Agent 均不支持批量开启完全访问 / YOLO，将保持原生默认策略。</p>
                )}
                {yoloReview.excluded.length > 0 && (
                  <>
                    <p>以下已选 Agent 不纳入批量开启：</p>
                    <ul className="sc-yolo-list muted">
                      {yoloReview.excluded.map((item) => (
                        <li key={item.agent}>
                          <strong>{item.name}</strong>
                          <span>{item.reason}</span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                <p>
                  开启后，新建普通会话可能读写工作区外文件、执行命令或减少确认（系统沙箱、组织限制和显式拒绝规则仍可能生效）。仅影响之后在
                  Argus 新建的普通会话，不改变已有会话、历史续聊、Bot 子任务，也不修改各 Agent
                  自身的全局配置。
                </p>
              </div>
              <footer>
                <button
                  data-initial-focus
                  onClick={() => {
                    setup.log.current('confirm', 'cancelled')
                    setYoloReview(undefined)
                  }}
                >
                  取消
                </button>
                <button
                  className="primary"
                  disabled={!yoloReview.eligible.length}
                  onClick={() => {
                    const next: Record<string, string> = {}
                    for (const item of yoloReview.eligible) next[item.product] = item.mode
                    setup.log.current('confirm', 'accepted', '', yoloReview.eligible.length)
                    setConfirmedYolo(next)
                    setYoloEnabled(true)
                    setYoloReview(undefined)
                  }}
                >
                  确认开启
                </button>
              </footer>
            </Dialog>,
            document.body,
          )}
        <div className="sc-foot">
          <button className="sc-link" disabled={checking} onClick={() => exit([])}>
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
