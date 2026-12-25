import { useEffect, useState } from 'react'
import { Radio, X, Copy } from 'lucide-react'
import type { Observation, Source } from '../client/boards.js'
import { names } from '../client/subscriptions.js'
import { AgentIcon } from './Agent.js'
import { Dialog } from './Controls.js'

const service: Record<string, string> = {
  codex: 'App Server · WebSocket',
  opencode: 'OpenCode · HTTP 服务',
  dsh: 'DSH Web · 原 Host',
}
export function ObservationDialog({ port, close }: { port: Observation; close: () => void }) {
  const [rows, setRows] = useState<Source[]>()
  const [active, select] = useState('')
  const [busy, lock] = useState(false)
  const [notice, warn] = useState('')
  const [revision, refresh] = useState(0)
  useEffect(() => {
    let closed = false,
      timer = 0
    async function read() {
      try {
        const next = await port.sources()
        if (!closed) setRows(next)
      } catch {
        if (!closed) warn('无法读取来源，请重新打开。')
      }
      if (!closed) timer = window.setTimeout(() => void read(), 2000)
    }
    void read()
    return () => {
      closed = true
      clearTimeout(timer)
    }
  }, [port, revision])
  async function toggle(row: Source, data?: FormData) {
    lock(true)
    warn('')
    try {
      await port.toggle(
        row.Token,
        Number(data?.get('port') || 0),
        String(data?.get('secret') || ''),
        !row.Enabled,
      )
      select('')
      refresh((v) => v + 1)
    } catch {
      warn('无法更改观测，请核对项目来源和连接信息。')
    } finally {
      lock(false)
    }
  }
  async function copy(text: string, agent: string) {
    try {
      if (window.wails) await window.wails.Clipboard.SetText(text)
      else await navigator.clipboard.writeText(text)
      warn(
        '已复制，请合并到项目 ' +
          (agent === 'agy' ? '.agents/hooks.json' : '.zcode/config.json') +
          ' 并在原客户端检查信任设置。',
      )
    } catch {
      warn('复制失败，请检查剪贴板权限。')
    }
  }
  return (
    <Dialog title="原端观测" custom close={close} busy={busy}>
      <div className="wb-edit wb-watch">
        <div className="wb-edit-title">
          <i>
            <Radio size={21} />
          </i>
          <div>
            <h2>原端观测</h2>
            <p>按项目连接原客户端，所有台面共享。仅查看状态，答复留在原端。</p>
          </div>
          <button aria-label="关闭" disabled={busy} onClick={close}>
            <X size={17} />
          </button>
        </div>
        <div className="wb-feeds">
          {!rows && <p>正在读取来源…</p>}
          {rows?.length === 0 && (
            <p>暂无可观测的原端会话。请先从 Agent 同步项目，再把会话关联到台面。</p>
          )}
          {rows?.map((row) => {
            const hook = !service[row.Agent],
              dsh = row.Agent === 'dsh',
              selected = row.Token === active
            return (
              <section key={row.Token}>
                <div className="wb-source">
                  <AgentIcon id={row.Agent} size={22} />
                  <div title={row.Directory + ' · ' + row.Label}>
                    <strong>
                      {names[row.Agent]} · {row.Project}
                    </strong>
                    <small>
                      {row.Count} 个会话 · {row.Status}
                    </small>
                    {row.Observed > 0 && (
                      <small>
                        {row.Enabled ? '最近观测' : '最近同步'}{' '}
                        {new Date(row.Observed).toLocaleString('zh-CN', { hour12: false })}
                      </small>
                    )}
                  </div>
                  {row.Snippet && (
                    <button
                      className="wb-btn"
                      disabled={busy}
                      onClick={() => void copy(row.Snippet, row.Agent)}
                    >
                      <Copy size={14} />
                      复制配置
                    </button>
                  )}
                  <button
                    className="wb-btn"
                    disabled={busy}
                    onClick={() => {
                      warn('')
                      if (row.Enabled) void toggle(row)
                      else select(selected ? '' : row.Token)
                    }}
                  >
                    {row.Enabled ? '停止' : selected ? '收起' : '设置'}
                  </button>
                </div>
                {selected && !row.Enabled && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault()
                      if (!busy) void toggle(row, new FormData(e.currentTarget))
                    }}
                  >
                    <p>
                      {row.Directory} · {row.Label}
                    </p>
                    {hook ? (
                      <p>
                        开启后复制 Hook 配置，手动合并到项目的{' '}
                        {row.Agent === 'agy' ? '.agents/hooks.json' : '.zcode/config.json'}
                        。仅接收新事件，停止后可移除配置。
                      </p>
                    ) : (
                      <>
                        <p>仅连接受信任的本机 {service[row.Agent]}。请确认它正在运行这些会话。</p>
                        <div className="wb-connection">
                          <label className="wb-name">
                            127.0.0.1 端口
                            <input
                              required
                              inputMode="numeric"
                              name="port"
                              pattern="[0-9]{1,5}"
                              maxLength={5}
                              placeholder="端口号"
                            />
                          </label>
                          {row.Agent !== 'codex' && (
                            <label className="wb-name">
                              {dsh ? '连接令牌' : 'opencode 密码（可选）'}
                              <input
                                autoComplete="off"
                                type="password"
                                required={dsh}
                                maxLength={4096}
                                name="secret"
                              />
                            </label>
                          )}
                        </div>
                      </>
                    )}
                    {!row.Enabled && (
                      <button className="wb-btn blue" disabled={busy}>
                        开启观测
                      </button>
                    )}
                  </form>
                )}
              </section>
            )
          })}
        </div>
        {notice && <p role="status">{notice}</p>}
        <p>仅本次启动有效，凭据不保存。没有原端证据的会话不计入完成数。</p>
      </div>
    </Dialog>
  )
}
