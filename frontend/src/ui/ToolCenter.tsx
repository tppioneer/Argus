import { EventSources } from './EventSources.js'
import { useDirectory } from '../client/directory.js'
import { host, type BotToolService } from '../client/projectBots.js'
import { createPortal } from 'react-dom'
import { AgentIcon } from './Agent.js'
import { ToolCopy } from './ToolCopy.js'
import { ToolInstall } from './ToolInstall.js'
import { useState, useEffect } from 'react'
import {
  Search,
  RefreshCw,
  Ellipsis,
  Copy,
  Eye,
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
const tabs = ['MCP 服务', '技能', '插件', '事件源']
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
  const [copy, startCopy] = useState<{ item: ToolItem; initial: string }>()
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
  const scoped = product ? targets.filter((t) => directory.product(t.Agent) === product) : targets
  const target = (i: ToolItem) => targets.find((t) => t.ID === i.TargetID)
  const current = detail && target(detail)
  const rows = (data?.Items ?? []).filter((i) => i.Kind === kinds[tab])
  const items = rows.filter(
    (i) =>
      (!agent || (product ? scoped.some((t) => t.ID === i.TargetID) : agent === i.TargetID)) &&
      (!provider || provider === i.Provider) &&
      i.Name.toLowerCase().includes(q.toLowerCase().trim()),
  )
  const groups = new Map<string, ToolItem[]>()
  for (const item of items) {
    const group = groups.get(item.Group)
    if (group) group.push(item)
    else groups.set(item.Group, [item])
  }
  const copyDialog = copy && data && (
    <ToolCopy
      data={data}
      item={copy.item}
      initial={copy.initial}
      projects={projects}
      project={project}
      close={(changed) => {
        startCopy(undefined)
        if (changed) refresh((i) => i + 1)
      }}
    />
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
          if (!copy && e.key === 'Escape') {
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
        {copyDialog}
        {detail.Kind !== 'plugin' && (
          <>
            <div className="tool-instances">
              {rows
                .filter((row) => row.Group === detail.Group)
                .map((row) => {
                  const t = target(row)!
                  return (
                    <button
                      key={row.ID}
                      aria-pressed={row.ID === detail.ID}
                      onClick={() => {
                        open(row)
                        show(undefined)
                      }}
                    >
                      <AgentIcon id={t.Agent} />
                      {agentNames[t.Agent]} · {row.Provider} · {row.State}
                    </button>
                  )
                })}
            </div>
            <button onClick={() => startCopy({ item: detail, initial: detail.ID })}>
              <Copy size={16} />
              复制到…
            </button>
          </>
        )}
        <p>
          {agentNames[current.Agent] ?? directory.labels[current.Agent]} · {current.Source} ·{' '}
          {current.Channel} · {detail.State}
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
      {copyDialog}
      {tab !== 3 && actions &&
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
      {tab===3 ? <EventSources mock={mock} /> : <>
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
            ...(product
              ? [
                  {
                    value: agent,
                    label: (agentNames[product] ?? directory.labels[product]) + ' · 全部实例',
                  },
                ]
              : []),
            ...targets.map((t) => ({
              value: t.ID,
              label:
                (agentNames[t.Agent] ?? directory.labels[t.Agent]) +
                ' · ' +
                t.Source +
                ' · ' +
                t.ID.slice(0, 5),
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
          <span>{['服务', '技能', '插件', '事件源'][tab]}名称</span>
          <span>{tab === 0 ? '已配置 Agent' : '已安装 Agent'}</span>
          <span>适用范围</span>
          <span>操作</span>
        </div>
        {[...groups.values()].map((group, n) => {
          const i = group[0]!
          const Icon = icons[n % icons.length]!
          const products = new Map<string, ToolItem>()
          for (const row of group) {
            const t = target(row)!
            const key = directory.product(t.Agent)
            if (!products.has(key) || products.get(key)?.Provider === '共享目录')
              products.set(key, row)
          }
          const shared = group.some((row) => row.Provider === '共享目录')
          return (
            <div
              className="tool-row"
              key={i.Group}
              onClick={(e) => {
                if (!(e.target as Element).closest('button,.dropdown')) open(i)
              }}
            >
              <button className="tool-name" onClick={() => open(i)}>
                <i>
                  <Icon size={20} />
                </i>
                <span>
                  {i.Name}
                  <small>
                    {i.Detail}
                    {shared ? ' · 共享目录' : ''}
                    {i.State === '已遮蔽' ? ' · 已遮蔽' : ''}
                  </small>
                </span>
              </button>
              <div className="tool-brands">
                {[...products].map(([key, row]) => {
                  const t = target(row)!
                  const title = agentNames[t.Agent] + ' · ' + row.Provider + ' · ' + row.State
                  return (
                    <button
                      key={key}
                      data-shared={row.Provider === '共享目录' && t.Shared !== t.Skills}
                      title={title}
                      aria-label={title}
                      onClick={() => open(row)}
                    >
                      <AgentIcon id={t.Agent} size={20} />
                    </button>
                  )
                })}
              </div>
              <span>{project ? projects?.find((p) => p.ID === project)?.Name : '用户级'}</span>
              <Dropdown
                label={i.Name + ' 操作'}
                heading=""
                value=""
                triggerLabel={<Ellipsis size={19} />}
                busy={false}
                options={[
                  { value: 'detail', label: '查看详情', icon: <Eye size={16} /> },
                  ...(tab === 2
                    ? []
                    : [{ value: 'copy', label: '复制到…', icon: <Copy size={16} /> }]),
                ]}
                select={(action) =>
                  action === 'copy' ? startCopy({ item: i, initial: '' }) : open(i)
                }
              />
            </div>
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
        {tab === 1 ? '浅色图标表示仅在共享目录中发现。' : '清单仅反映原生配置。'}
        会话实际可用性需另行核对。
      </p>
      {data?.Warnings.map((w, i) => (
        <small key={i}>{w}</small>
      ))}
      </>}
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
