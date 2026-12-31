import { useDirectory } from '../client/directory.js'
import { host, type BotToolService } from '../client/projectBots.js'
import { createPortal } from 'react-dom'
import { ToolInstall } from './ToolInstall.js'
import { useState, useEffect } from 'react'
import {
  Search,
  RefreshCw,
  ChevronRight,
  Info,
  Tickets,
  BookOpen,
  GitMerge,
  Database,
  FileCode2,
  ArrowLeft,
} from 'lucide-react'
import {
  readCatalog,
  sampleToolCatalog,
  demoTools,
  nativeTools,
  agentNames,
  type Catalog,
  type ToolItem,
  type ToolTarget,
} from '../client/extensions.js'
import { Dropdown } from './Dropdown.js'
import './tool-center.css'

export type ToolProps = { projects?: { ID: string; Name: string }[] }
const kinds = ['mcp', 'skill', 'plugin']
const tabs = ['MCP 服务', '技能', '插件']
const icons = [Tickets, GitMerge, BookOpen, FileCode2, Database]
export function ToolCenter({
  actions,
  projects,
  jump,
}: {
  actions: HTMLDivElement | null
  jump: { key: number; tab: number; product: string }
} & ToolProps) {
  const mock = !projects
  const [tab, choose] = useState(jump.tab)
  const [project, scope] = useState('')
  const [agent, select] = useState('')
  const [provider, filter] = useState('')
  const [q, query] = useState('')
  const [index, refresh] = useState(0)
  const [data, load] = useState<Catalog>()
  const [detail, open] = useState<ToolItem>()
  const [check, show] = useState<ToolTarget>()
  const [note, report] = useState('')
  function go(n: number) {
    choose(n)
    filter('')
    query('')
    open(undefined)
  }
  useEffect(() => {
    go(jump.tab)
    select(jump.product ? 'product:' + jump.product : '')
    if (jump.product) scope('')
  }, [jump])
  useEffect(() => {
    let active = true
    open(undefined)
    load(undefined)
    report('')
    ;(mock ? Promise.resolve(demoTools()) : readCatalog(project))
      .then((r) => {
        if (active) load(r)
      })
      .catch(() => {
        if (active) report('清单不可用，请重新发现')
      })
    return () => {
      active = false
    }
  }, [project, index, mock])
  const directory = useDirectory()
  const targets = data?.Targets ?? []
  const product = agent.startsWith('product:') ? agent.slice(8) : ''
  const scoped = product
    ? targets.filter(
        (t) => directory.product(t.Agent) === product,
      )
    : targets
  const target = (i: ToolItem) => targets.find((t) => t.ID === i.TargetID)
  const current = detail && target(detail)
  const rows = (data?.Items ?? []).filter((i) => i.Kind === kinds[tab])
  const items = rows.filter(
    (i) =>
      (!agent || (product ? scoped.some((t) => t.ID === i.TargetID) : agent === i.TargetID)) &&
      (!provider || provider === i.Provider) &&
      i.Name.toLowerCase().includes(q.toLowerCase().trim()),
  )
  function dropdown(
    label: string,
    value: string,
    options: { value: string; label: string }[],
    set: (v: string) => void,
  ) {
    return (
      <Dropdown
        label={label}
        heading={label}
        value={value}
        select={set}
        options={[{ value: '', label }, ...options]}
        busy={false}
      />
    )
  }
  if (detail && current)
    return (
      <div
        className="tool-detail"
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation()
            open(undefined)
          }
        }}
      >
        <button onClick={() => open(undefined)}>
          <ArrowLeft size={16} />
          返回{tabs[tab]}
        </button>
        <h3>{detail.Name}</h3>
        <p>
          {(agentNames[current.Agent] ?? directory.labels[current.Agent])} · {current.Source} · {current.Channel} · {detail.State}
        </p>
        <p>
          {detail.Provider === '兼容目录'
            ? '.agents/mcp.json'
            : detail.Kind === 'skill'
              ? detail.Provider === '共享目录'
                ? current.Shared
                : current.Skills
              : current.Config}
        </p>
        <p>{current.Guide}</p>
        {detail.Kind === 'mcp' && current.Scope === 'user' && (
          <NativeInventory
            key={current.ID + detail.Name}
            mock={mock}
            target={current}
            name={detail.Name}
          />
        )}
        <button
          onClick={async () => {
            try {
              show(mock ? current : await nativeTools.check(project, current.ID))
            } catch {
              report('请重新发现')
            }
          }}
        >
          检查版本与命令
        </button>
        <p>
          {check?.ID === current.ID &&
            (check.Version || '未核实') + ' · ' + check.Commands.join('、')}
          {note}
        </p>
      </div>
    )
  return (
    <div className="tool-center">
      {actions &&
        createPortal(
          <ToolInstall
            targets={scoped}
            mock={mock}
            project={project}
            agent={product ? '' : agent}
            kind={kinds[tab]!}
            reload={() => refresh(index + 1)}
          />,
          actions,
        )}
      <div className="tool-tabs">
        {tabs.map((x, i) => (
          <button key={x} aria-pressed={tab === i} onClick={() => go(i)}>
            {x}
          </button>
        ))}
      </div>
      <div className="tool-filters">
        <label>
          <Search size={16} />
          <input
            type="search"
            placeholder={'搜索' + tabs[tab]}
            value={q}
            onChange={(e) => query(e.target.value)}
          />
        </label>
        {dropdown(
          '全部 Agent',
          agent,
          [
            ...(product ? [{ value: agent, label: (agentNames[product] ?? directory.labels[product]) + ' · 全部实例' }] : []),
            ...targets.map((t) => ({
              value: t.ID,
              label: (agentNames[t.Agent] ?? directory.labels[t.Agent]) + ' · ' + t.Source + ' · ' + t.ID.slice(0, 5),
            })),
          ],
          select,
        )}
        {dropdown(
          '全部来源',
          provider,
          [...new Set(rows.map((i) => i.Provider))].map((value) => ({ value, label: value })),
          filter,
        )}
        {!!projects?.length &&
          dropdown(
            '用户级',
            project,
            projects.map((p) => ({ value: p.ID, label: p.Name })),
            (v) => {
              if (!product) select('')
              scope(v)
            },
          )}
        <button
          onClick={() => {
            if (!product) select('')
            filter('')
            refresh(index + 1)
          }}
        >
          <RefreshCw size={15} />
          重新发现
        </button>
      </div>
      <div className="tool-list">
        <div className="tool-row">
          <span>{['服务', '技能', '插件'][tab]}名称</span>
          <span>来源</span>
          <span>提供方</span>
          <span>适用范围</span>
        </div>
        {items.map((i, n) => {
          const Icon = icons[n % icons.length]!
          const t = target(i)
          return (
            <button key={n} className="tool-row" onClick={() => open(i)}>
              <span>
                <i>
                  <Icon size={20} />
                </i>
                <span>
                  {i.Name}
                  <small>
                    {i.Detail}
                    {i.State === '已遮蔽' ? ' · 已遮蔽' : ''}
                  </small>
                </span>
              </span>
              <span>{i.Provider}</span>
              <span>
                {t && (agentNames[t.Agent] ?? directory.labels[t.Agent])}
                <small>{t?.Source}</small>
              </span>
              <span>{project ? '当前项目' : '用户级'}</span>
              <ChevronRight size={15} />
            </button>
          )
        })}
        {!items.length && (
          <p>
            {note ||
              (!data
                ? '正在发现…'
                : product && !scoped.length
                  ? '未发现该 Agent 的安装实例，请在「Agent 与模型」核对接入。'
                  : '暂无匹配项')}
          </p>
        )}
      </div>
      <p>
        <Info size={15} /> {mock ? 'Mock · 模拟数据。' : ''}
        清单仅反映原生配置。会话实际可用性需另行核对。
      </p>
      {data?.Warnings.map((w, i) => <small key={i}>{w}</small>)}
    </div>
  )
}

function NativeInventory({
  mock,
  target,
  name,
}: {
  mock: boolean
  target: ToolTarget
  name: string
}) {
  const [busy, lock] = useState(false)
  const [rows, set] = useState<BotToolService[]>()
  async function read() {
    lock(true)
    try {
      const data = mock
        ? sampleToolCatalog()
        : await host<BotToolService[]>('BotToolCatalog', '', target.Agent, target.ID, name)
      set(data.filter((r) => r.Server === name))
    } catch {
      set([])
    } finally {
      lock(false)
    }
  }
  const service = rows?.[0]
  return (
    <section className="native-inventory">
      <div>
        <strong>服务工具 {service?.Tools.length || ''}</strong>
        <button onClick={read} disabled={busy}>
          <RefreshCw size={14} />
          {busy ? '正在连接…' : rows ? '刷新清单' : '读取工具'}
        </button>
      </div>
      <p>
        {rows
          ? service?.Issue ||
            (service?.Tools.length
              ? '已连接 · 在「我的 Bot」中按工具授权。'
              : '暂无清单，请核对原生配置与登录。')
          : '读取可能启动本机程序，请确认来源可信。'}
      </p>
      {service?.Tools.map((t) => (
        <div key={t.Name}>
          <code>{t.Name}</code>
          <span>{t.Description || t.Title}</span>
        </div>
      ))}
    </section>
  )
}
