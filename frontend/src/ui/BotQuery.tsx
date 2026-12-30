import { useEffect, useState } from 'react'
import { Database } from 'lucide-react'
import { host } from '../client/projectBots.js'
import { useBotPort } from './BotPort.js'
import { Dialog } from './Controls.js'

type View = {
  Project: string
  Server: string
  Revision: string
  Space: string
  Tenant: string
  Subject: string
  Provider: string
  Model: string
  From: string
  Until: string
  Reason: string
  Options: { Tool: string; PlanID: string; GrantID: string; Expires: number; Timed: boolean }[]
}
export function BotQuery({ bot, thread }: { bot: string; thread: string }) {
  const port = useBotPort()
  const [open, show] = useState(false)
  const [view, set] = useState<View>()
  const [busy, wait] = useState(false)
  const [timed, limit] = useState(false)
  const [notice, note] = useState('')
  const mock = port !== host
  async function act(method = 'PreviewBotQueryGrant', ...args: (boolean | string)[]) {
    if (mock || busy) return
    wait(true)
    note('')
    try {
      set(await port<View>(method, bot, thread, ...args))
      if (method === 'RevokeBotQueryGrant') note('本地已停止接收。已送达的内容无法收回。')
      if (method === 'ConfirmBotQueryGrant')
        note('下一次发送时生效。请在对话中说明希望查询的内容。')
    } catch {
      set(undefined)
      note('无法核对当前许可，请刷新后再试。')
    } finally {
      wait(false)
    }
  }
  useEffect(() => {
    if (!open || mock || busy || !view?.Options.some((o) => o.GrantID)) return
    const timer = window.setTimeout(() => void act(), 4000)
    return () => window.clearTimeout(timer)
  }, [open, mock, busy, view])
  const active = view?.Options.some((o) => o.GrantID && o.Expires > Date.now())
  return (
    <>
      <button
        type="button"
        aria-label="主控只读查询"
        title="主控只读查询"
        onClick={() => {
          show(true)
          limit(false)
          void act()
        }}
      >
        <Database size={14} />
        {active ? '查询许可' : '只读查询'}
      </button>
      {open && (
        <Dialog title="主控只读查询" close={() => show(false)} busy={busy}>
          {mock ? (
            <p>演示模式不访问企业服务，也不会授予查询权限。</p>
          ) : view?.Reason ? (
            <p>{view.Reason}</p>
          ) : view ? (
            <>
              <p>
                {view.Server} · {view.Revision}　项目 {view.Project}
              </p>
              <p>
                {view.Tenant} / {view.Space} · 本周分配给 {view.Subject} 的问题单
              </p>
              <small>
                {view.From} 至 {view.Until}（不含）
              </small>
              <p>
                仅发送给当前主对话的 {view.Provider} / {view.Model}。每页 20 条，每轮最多 60 条、6
                次查询。
              </p>
              <label>
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={timed}
                  onChange={(e) => limit(e.target.checked)}
                />
                本对话连续授权 15 分钟
              </label>
              <p>
                默认仅下一次用户回合，最迟 15 分钟后失效。授权不会立即查数，不包含修改、派发或 Git
                操作。
              </p>
              {view.Options.map((o) => (
                <section key={o.Tool}>
                  <strong>{o.Tool === 'query_dts_list' ? 'DTS 列表' : 'DTS 详情'}</strong>
                  <p>
                    单号、标题、严重程度、状态
                    {o.Tool === 'query_dts_detail' ? '、摘要（按单号查询）' : ''}
                  </p>
                  {o.GrantID ? (
                    <>
                      <small>
                        {o.Timed ? '本对话' : '单回合'} · {new Date(o.Expires).toLocaleTimeString()}{' '}
                        前有效
                      </small>{' '}
                      <button
                        disabled={busy}
                        onClick={() => void act('RevokeBotQueryGrant', o.GrantID)}
                      >
                        撤回
                      </button>
                    </>
                  ) : (
                    <button
                      disabled={busy}
                      onClick={() => void act('ConfirmBotQueryGrant', o.PlanID, timed)}
                    >
                      仅授权{o.Tool === 'query_dts_list' ? '列表' : '详情'} ·{' '}
                      {timed ? '15 分钟' : '单回合'}
                    </button>
                  )}
                </section>
              ))}
            </>
          ) : busy ? (
            <p>正在核对来源与许可…</p>
          ) : null}
          {notice && <p role="status">{notice}</p>}
          <footer>
            {!mock && (
              <button disabled={busy} onClick={() => void act()}>
                刷新许可
              </button>
            )}
            <button disabled={busy} onClick={() => show(false)}>
              完成
            </button>
          </footer>
        </Dialog>
      )}
    </>
  )
}
