import { useEffect, useState } from 'react'
import { Check, FileCode2, Server, TriangleAlert } from 'lucide-react'
import {
  agentNames,
  demoCopy,
  toolCopy,
  type Catalog,
  type ToolItem,
  type CopyPreview,
  type CopyChoice,
  type CopyResult,
} from '../client/extensions.js'
import { AgentIcon } from './Agent.js'
import { Dialog } from './Controls.js'
import { Dropdown } from './Dropdown.js'
import './tool-copy.css'

const agentLabel = (id: string) => (id === 'dsh' ? 'DeepSeek Harness' : (agentNames[id] ?? id))
type Props = {
  data: Catalog
  item: ToolItem
  initial: string
  project: string
  projects?: { ID: string; Name: string }[]
  close: (refresh: boolean) => void
}

export function ToolCopy({ data, item, initial, project, projects, close }: Props) {
  const mock = !projects
  const mcp = item.Kind === 'mcp'
  const [source, choose] = useState(initial)
  const [destination, scope] = useState(project)
  const [auth, include] = useState(true)
  const [plan, load] = useState<CopyPreview>()
  const [problem, report] = useState('')
  const [selected, pick] = useState<string[]>([])
  const [busy, lock] = useState(false)
  const [results, record] = useState<Record<string, CopyResult & { Agent: string }>>({})
  const [retry, retryFailed] = useState(false)
  const [overwrite, agree] = useState(false)
  const options = [
    { value: '', label: '用户级' },
    ...(projects ?? []).map((p) => ({ value: p.ID, label: p.Name })),
  ]
  const label = (id: string) => options.find((o) => o.value === id)?.label ?? '项目级'
  const done = Object.keys(results).length > 0
  const failed = Object.keys(results).filter((id) => !results[id]?.OK)
  const finished = done && !retry
  const dismiss = () => {
    if (!busy) close(done)
  }
  useEffect(() => {
    if (finished) return
    let active = true
    load(undefined)
    report('')
    pick([])
    agree(false)
    const request = !mock
      ? toolCopy.preview(project, destination, item.Group, source, auth)
      : Promise.resolve(demoCopy(data, item.Group, source))
    request
      .then((p) => {
        if (!active) return
        load(p)
        if (retry)
          pick(
            p.Targets.filter((t) => t.Ticket && results[t.Target]?.OK === false).map(
              (t) => t.Target,
            ),
          )
      })
      .catch(() => {
        if (active) report('无法安全转换此来源，请在原端核对配置、权限或技能文件。')
      })
    return () => {
      active = false
    }
  }, [project, destination, item.Group, source, auth, mock, data, retry, finished])
  const available = (plan?.Targets ?? []).filter((t) => !retry || results[t.Target]?.OK === false)
  // A shared install can change discovery in all other targets. Apply it last.
  const chosen = available
    .filter((t) => selected.includes(t.Target) && t.Ticket)
    .sort((a, b) => Number(a.Shared) - Number(b.Shared))
  const enabled = available.filter((t) => t.Ticket)
  const all = enabled.length > 0 && enabled.length === chosen.length
  const replace = chosen.some((t) => t.Overwrite)
  const origins = (plan?.Sources ?? []).map((s) => {
    const t = data.Targets.find((a) => a.ID === s.Target)
    const agent = t?.Agent ?? ''
    const name = agentLabel(agent)
    const identical = plan!.Sources.some(
      (o) => o.ID !== s.ID && data.Targets.find((a) => a.ID === o.Target)?.Agent === agent,
    )
    const title = name + (identical ? ' · ' + s.Provider + ' ' + s.Target.slice(0, 5) : '')
    return {
      value: s.ID,
      label: title,
      icon: <AgentIcon id={agent} size={18} />,
      content: (
        <>
          {title}
          <time>
            修改于{' '}
            {new Date(s.Modified * 1000).toLocaleString('zh-CN', {
              month: '2-digit',
              day: '2-digit',
              hour: '2-digit',
              minute: '2-digit',
              hour12: false,
            })}
          </time>
        </>
      ),
    }
  })
  const origin = origins.find((o) => o.value === plan?.Source)
  function toggle(t: CopyChoice) {
    pick((old) => (old.includes(t.Target) ? old.filter((x) => x !== t.Target) : [...old, t.Target]))
    agree(false)
  }
  async function confirm() {
    if (busy || !chosen.length || (replace && !overwrite)) return
    lock(true)
    const next = { ...results }
    for (const t of chosen) {
      try {
        next[t.Target] = {
          Agent: t.Agent,
          ...(projects ? await toolCopy.confirm(t) : { OK: true, Status: '模拟复制完成' }),
        }
      } catch {
        next[t.Target] = { Agent: t.Agent, OK: false, Status: '复制失败，请复查后重试' }
      }
    }
    if (plan) choose(plan.Source)
    record(next)
    retryFailed(false)
    lock(false)
  }
  return (
    <Dialog title={mcp ? '复制 MCP 服务' : '复制技能'} close={dismiss} busy={busy}>
      <div className="tool-copy">
        <div className="copy-object">
          <i>{mcp ? <Server size={21} /> : <FileCode2 size={21} />}</i>
          <div>
            <b>{item.Name}</b>
            <small>
              {!projects ? '模拟数据 · ' : ''}
              {item.Detail}
            </small>
          </div>
        </div>
        {finished ? (
          <div className="copy-results" role="status">
            {Object.entries(results).map(([id, r]) => {
              return (
                <div key={id}>
                  <AgentIcon id={r.Agent} size={19} />
                  <span>
                    {agentLabel(r.Agent)}
                    <small>{r.Status}</small>
                  </span>
                  {r.OK ? <Check size={18} /> : <TriangleAlert size={18} />}
                </div>
              )
            })}
          </div>
        ) : (
          <>
            {plan?.Different && (
              <div className="copy-alert">
                <TriangleAlert size={16} />
                {mcp ? '服务配置' : '技能内容'}不同，请选择复制来源。
              </div>
            )}
            {mcp && item.Detail.includes('stdio') && (
              <div className="copy-alert">
                <TriangleAlert size={16} />
                目标 Agent 可能启动本地命令，请确认来源可信。
              </div>
            )}
            <strong>复制来源</strong>
            <div className="copy-source">
              {plan ? (
                <Dropdown
                  label="复制来源"
                  heading=""
                  value={plan.Source}
                  triggerLabel={origin ? origin.label + ' · ' + label(project) : '请选择来源 Agent'}
                  select={choose}
                  options={origins}
                  busy={busy || done || origins.length === 1}
                />
              ) : (
                <small role="status">{problem || '正在核对来源和目标…'}</small>
              )}
            </div>
            <div className="copy-row">
              <strong>{mcp ? '配置' : '安装'}范围</strong>
              <Dropdown
                label="目标范围"
                heading="目标范围"
                value={destination}
                options={options}
                select={scope}
                busy={busy || done}
              />
            </div>
            {mcp && (
              <label className="copy-consent">
                <input
                  type="checkbox"
                  checked={auth}
                  onChange={(e) => include(e.target.checked)}
                  disabled={busy || done}
                />
                同时复制认证信息
              </label>
            )}
            {project && !destination && (
              <div className="copy-alert">
                <TriangleAlert size={16} />
                复制到用户级后，其他项目也可能使用此配置。
              </div>
            )}
            {destination && (
              <div className="copy-alert">
                <TriangleAlert size={16} />
                {auth && mcp
                  ? '密钥可能随项目文件提交到 Git，请核对写入位置。'
                  : '目标文件可能随项目提交到 Git。'}
              </div>
            )}
            {plan?.Source && (
              <>
                <div className="copy-row">
                  <strong>目标 Agent</strong>
                  <button
                    disabled={!enabled.length || busy}
                    onClick={() => {
                      pick(all ? [] : enabled.map((t) => t.Target))
                      agree(false)
                    }}
                  >
                    {all ? '取消全选' : '全选'}
                  </button>
                </div>
                {available.length ? (
                  <div className="copy-targets">
                    {available.map((t) => (
                      <label
                        key={t.Target}
                        title={t.Path}
                        data-picked={selected.includes(t.Target)}
                      >
                        <AgentIcon id={t.Agent} size={20} />
                        <span>{agentLabel(t.Agent)}</span>
                        {t.Ticket ? (
                          <>
                            {t.Overwrite && <small>版本不同</small>}
                            {t.Shared && <small>共享目录</small>}
                            <input
                              type="checkbox"
                              checked={selected.includes(t.Target)}
                              disabled={busy}
                              onChange={() => toggle(t)}
                            />
                          </>
                        ) : (
                          <small>{t.Status}</small>
                        )}
                      </label>
                    ))}
                  </div>
                ) : (
                  <small>未发现其他目标实例。</small>
                )}
                {chosen.length > 0 && (
                  <details open={!!destination}>
                    <summary>写入位置</summary>
                    {chosen.map((t) => (
                      <small key={t.Target}>
                        {agentLabel(t.Agent)} · {t.Path}
                      </small>
                    ))}
                  </details>
                )}
                {chosen.some((t) => t.Shared) && <small>共享目录可能被其他 Agent 同时读取。</small>}
                {replace && (
                  <label className="copy-consent">
                    <input
                      type="checkbox"
                      checked={overwrite}
                      disabled={busy}
                      onChange={(e) => agree(e.target.checked)}
                    />
                    备份后覆盖所选同名技能，可从操作记录还原
                  </label>
                )}
                {mcp && (
                  <small>
                    {auth
                      ? '将复制兼容的服务凭据。OAuth 可能需要重新登录。'
                      : '只复制服务配置，请在目标端设置凭据。'}
                  </small>
                )}
              </>
            )}
          </>
        )}
        <footer>
          <span>
            {finished
              ? '成功 ' + (Object.keys(results).length - failed.length) + ' · 失败 ' + failed.length
              : '已选择 ' + chosen.length + ' 个 Agent'}
          </span>
          <button disabled={busy} onClick={dismiss}>
            {done ? '完成' : '取消'}
          </button>
          {finished ? (
            failed.length > 0 && (
              <button
                className="primary"
                onClick={() => {
                  load(undefined)
                  retryFailed(true)
                }}
              >
                重试失败项
              </button>
            )
          ) : (
            <button
              className="primary"
              onClick={confirm}
              disabled={busy || !chosen.length || (replace && !overwrite)}
            >
              {busy ? '复制中…' : '确认复制'}
            </button>
          )}
        </footer>
      </div>
    </Dialog>
  )
}
