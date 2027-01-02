import { useEffect, useState } from 'react'
import {
  Bot,
  Check,
  GitMerge,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Tickets,
  Info,
  Wrench,
} from 'lucide-react'
import type { ProjectBot, BotTool, BotToolService, BotMessage } from '../client/projectBots.js'
import { agentNames } from '../client/extensions.js'
import { useBotPort } from './BotPort.js'
import { Dialog } from './Controls.js'
import './bot-tools.css'

const same = (a: BotTool, b: BotTool) =>
  a.Name === b.Name && a.Source === b.Source && a.Server === b.Server
function SymbolIcon({ name }: { name: string }) {
  const Icon = /git/i.test(name) ? GitMerge : /dts/i.test(name) ? Tickets : Wrench
  return <Icon size={16} color={Icon === GitMerge ? '#e07838' : 'var(--accent)'} />
}
export function ToolPicker({
  worker,
  bot,
  project,
  close,
  save,
}: {
  worker?: boolean
  bot: ProjectBot
  project: string
  close: () => void
  save: (tools: BotTool[]) => Promise<void>
}) {
  const call = useBotPort()
  const id = bot.HostAgent || 'codex'
  const [chosen, set] = useState(bot.Tools ?? [])
  const [rows, list] = useState<BotToolService[]>()
  const [query, search] = useState('')
  const [error, report] = useState('')
  const [waiting, wait] = useState('')
  const [saving, busy] = useState(false)
  useEffect(() => {
    let live = true
    call<BotToolService[]>('BotToolCatalog', bot.ProjectID, id, bot.Program, '')
      .then((x) => {
        if (live) list(x)
      })
      .catch(() => {
        if (live) {
          report('无法读取配置，请在设置 → 工具与技能中检查服务。')
          list([])
        }
      })
    return () => {
      live = false
    }
  }, [call, id, bot.ProjectID, bot.Program])
  async function refresh(server: string) {
    wait(server)
    report('')
    try {
      const [row] = await call<BotToolService[]>(
        'BotToolCatalog',
        bot.ProjectID,
        id,
        bot.Program,
        server,
      )
      if (!row) throw Error()
      list((prev) => prev?.map((x) => (x.Server === server ? row : x)))
    } catch {
      report('清单未刷新，请核对原生配置。')
    } finally {
      wait('')
    }
  }
  const match = (v: string) => v.toLowerCase().includes(query.trim().toLowerCase())
  const removed = (bot.Tools ?? []).filter((t) => !chosen.some((c) => same(c, t))).length
  return (
    <Dialog
      title={worker ? '选择子任务 MCP 工具' : bot.ID ? '管理主控 MCP 工具' : '选择主控 MCP 工具'}
      close={close}
      busy={saving}
    >
      <div className="grant-editor">
        <div className="grant-crumb">
          <Bot size={16} />
          {bot.Name || '新 Bot'}　/　{project}　/　{agentNames[id]}
        </div>
        <div className="grant-note">
          <b>
            <SlidersHorizontal size={16} />
            {worker ? '仅用于此 Bot 的工程子任务' : '仅对此 Bot 的主对话生效'}
          </b>
          <div>
            {worker
              ? '只向原生会话开放所选 MCP 工具。交付仍须单独授权。'
              : '主控仅可使用已授权的工具查询信息。'}
          </div>
        </div>
        <div className="grant-search">
          <Search size={16} />
          <input
            aria-label="搜索服务或工具"
            value={query}
            placeholder="搜索服务、工具名或说明"
            onChange={(e) => search(e.target.value)}
          />
          <span>用户级配置</span>
        </div>
        <div className="grant-list">
          {!rows
            ? '正在读取配置…'
            : !rows.length
              ? '未发现用户级服务。请前往设置 → 工具与技能添加 MCP 服务。'
              : null}
          {rows?.map((row) => {
            const items = row.Tools.filter((t) =>
              match(row.Server + ' ' + t.Name + ' ' + t.Title + ' ' + t.Description),
            )
            if (!match(row.Server) && !items.length && row.Tools.length) return null
            const count = chosen.filter((t) => t.Source === row.Source).length
            return (
              <section key={row.Source}>
                <div className="grant-head">
                  <SymbolIcon name={row.Server} />
                  <strong>{row.Server}</strong>
                  <span>
                    已选 {count}
                    {row.Tools.length ? ' / ' + row.Tools.length : ''}
                  </span>
                  <button
                    disabled={!!waiting || saving}
                    onClick={() => refresh(row.Server)}
                    aria-label={'读取 ' + row.Server + ' 工具清单'}
                  >
                    <RefreshCw size={13} />
                    {waiting === row.Server ? '连接中' : !row.Tools.length ? '读取工具' : ''}
                  </button>
                </div>
                {row.Issue && <p>{row.Issue}</p>}
                {!row.Tools.length && !row.Issue && (
                  <p>
                    读取时将连接{row.Transport === 'stdio' ? '并启动本机服务' : '远程服务'}
                    ，请确认来源可信。
                  </p>
                )}
                {items.map((t) => {
                  const ref = { Server: row.Server, Name: t.Name, Source: row.Source }
                  const checked = chosen.some((c) => same(c, ref))
                  return (
                    <button
                      type="button"
                      key={t.Name}
                      className="grant-tool"
                      role="checkbox"
                      aria-checked={checked}
                      disabled={saving}
                      onClick={() =>
                        set(checked ? chosen.filter((c) => !same(c, ref)) : [...chosen, ref])
                      }
                    >
                      <i>{checked && <Check size={14} />}</i>
                      <span>
                        {t.Title || t.Name}
                        {t.Title && <code>{t.Name}</code>}
                      </span>
                      <small>{t.Description}</small>
                    </button>
                  )
                })}
              </section>
            )
          })}
          {chosen
            .filter(
              (t) =>
                !rows?.some((r) => r.Source === t.Source && r.Tools.some((x) => x.Name === t.Name)),
            )
            .map((t) => (
              <button
                className="grant-tool"
                key={t.Source + t.Name}
                role="checkbox"
                aria-checked="true"
                onClick={() => set(chosen.filter((c) => !same(t, c)))}
              >
                <i>
                  <Check size={14} />
                </i>
                <span>
                  {t.Server} · {t.Name}
                </span>
                <small>已保存 · 清单待刷新</small>
              </button>
            ))}
        </div>
        <p className="grant-crumb">
          <Info size={15} />
          {worker
            ? '选择后返回执行配置，保存时生效。'
            : bot.ID
              ? '更改将停止此 Bot 运行中的主控回合。已发送的数据无法收回。'
              : '新增工具默认不勾选。子 Agent 不继承这里的授权。'}
        </p>
        {error && <p role="alert">{error}</p>}
      </div>
      <div className="review-actions grant-footer">
        <span>
          已选 {chosen.length} 项{removed > 0 ? '　·　移除 ' + removed + ' 项' : ''}
        </span>
        {bot.ID && (
          <button disabled={saving} onClick={() => set([])}>
            清空选择
          </button>
        )}
        <button disabled={saving} onClick={close}>
          取消
        </button>
        <button
          className="primary"
          disabled={saving || !!waiting}
          onClick={async () => {
            busy(true)
            try {
              await save(chosen)
            } catch (e) {
              report(String(e))
            } finally {
              busy(false)
            }
          }}
        >
          {bot.ID ? '保存更改' : '完成选择'}
        </button>
      </div>
    </Dialog>
  )
}
export function ToolHistory({ messages, close }: { messages: BotMessage[]; close: () => void }) {
  const events = messages.filter((m) => m.Ref?.startsWith('mcp-tool/'))
  return (
    <Dialog title="工具调用记录" close={close}>
      <div className="grant-editor">
        <div className="grant-list">
          {events.length
            ? events.map((m) => (
                <div className="grant-head" key={m.ID}>
                  <Wrench size={15} />
                  {m.Body}
                  <span>{new Date(m.Stamp * 1000).toLocaleTimeString()}</span>
                </div>
              ))
            : '当前主对话暂无外部工具调用记录。'}
        </div>
        <p className="grant-crumb">仅展示当前主对话收到的调用记录，不另存完整参数和返回内容。</p>
      </div>
    </Dialog>
  )
}
