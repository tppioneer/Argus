import { SourceMapping } from './SourceMapping.js'
import { useEffect, useState } from 'react'
import { PackageOpen, Radio } from 'lucide-react'
import { host } from '../client/projectBots.js'

export type Source = {
  Instance: string
  ID: string
  Name: string
  Version: string
  Account: string
  Events: string[]
  Permissions: string[]
  Hash: string
  Runtime: string
  Revision: number
  Enabled: boolean
  Health: string
}
export function EventSources({ mock }: { mock: boolean }) {
  const [rows, set] = useState<Source[]>([])
  const [path, edit] = useState('')
  const [preview, show] = useState<Source>()
  const [note, report] = useState('')
  const [busy, lock] = useState(false)
  const [remove, confirm] = useState('')
  const refresh = () => host<Source[]>('EventSources').then(set)
  useEffect(() => {
    if (mock) return
    const load = () => void refresh().catch(() => report('暂时无法读取来源'))
    load()
    const timer = window.setInterval(load, 8000)
    return () => clearInterval(timer)
  }, [mock])
  async function act(fn: () => Promise<unknown>) {
    if (busy || mock) return
    lock(true)
    report('')
    try {
      await fn()
      confirm('')
      await refresh()
    } catch (e) {
      report(e instanceof Error ? e.message : '请检查来源、协议和当前状态后重试')
    } finally {
      lock(false)
    }
  }
  return (
    <section className="tool-detail event-sources">
      <h3>事件源</h3>
      <p>从本机接收工作动态。安装后默认关闭，启用后先观察。只安装你信任的程序。</p>
      {mock ? (
        <p>Mock · 企业消息示例 · 仅演示，不启动程序</p>
      ) : (
        <>
          <div className="tool-filters">
            <label>
              <PackageOpen size={16} />
              <input
                aria-label="插件包完整路径"
                placeholder="粘贴本机 ZIP 插件包路径"
                value={path}
                onChange={(e) => {
                  edit(e.target.value)
                  show(undefined)
                }}
              />
            </label>
            <button
              disabled={busy || !path.trim()}
              onClick={() =>
                act(async () => show(await host<Source>('PreviewEventSource', path.trim())))
              }
            >
              核对插件包
            </button>
          </div>
          <SourceMapping refresh={refresh} />
          {note && <p role="alert">{note}</p>}
          {preview && (
            <article>
              <strong>
                {preview.Name} · {preview.Version} · {preview.Runtime}
              </strong>
              <p>
                {preview.Account} · {preview.Events.join('、')}
              </p>
              <p>声明的权限 · {preview.Permissions.join('、')}</p>
              <small>SHA-256 · {preview.Hash}</small>
              <p>本机程序可以使用当前 Windows 账户的权限。请先向发布方核对摘要。</p>
              <button
                disabled={busy}
                onClick={() =>
                  act(async () => {
                    await host('InstallEventSource', path.trim(), preview.Hash, preview.Revision)
                    show(undefined)
                    edit('')
                  })
                }
              >
                信任并安装
              </button>
              <button onClick={() => show(undefined)}>取消</button>
            </article>
          )}
          {rows.map((r) => {
            const action = (kind: string) =>
              act(() => host('SetEventSource', r.Instance, r.Revision, kind))
            return (
              <article key={r.Instance}>
                <p>
                  <Radio size={16} />
                  <strong>
                    {r.Name} · {r.Version}
                  </strong>{' '}
                  {r.Health}
                </p>
                <small>
                  {r.Runtime} · {r.Account} · {r.Events.join('、')} · {r.Permissions.join('、')}
                </small>
                {remove === r.Instance ? (
                  <>
                    <p>停止接收并卸载插件，保留原任务、历史和同步位置。</p>
                    <button disabled={busy} onClick={() => action('remove')}>
                      确认卸载
                    </button>
                    <button onClick={() => confirm('')}>取消</button>
                  </>
                ) : (
                  <div>
                    <button
                      disabled={busy}
                      onClick={() => action(r.Enabled ? 'disable' : 'enable')}
                    >
                      {r.Enabled ? '停用' : '启用观察'}
                    </button>
                    {r.Runtime === 'bridge' && r.Enabled && (
                      <button
                        disabled={busy}
                        onClick={() =>
                          act(async () => {
                            const file = await host<string>(
                              'PairEventBridge',
                              r.Instance,
                              r.Revision,
                            )
                            report('配对文件已生成 · 旧配对失效 · ' + file)
                          })
                        }
                      >
                        生成本机配对文件
                      </button>
                    )}
                    <button disabled={busy} onClick={() => confirm(r.Instance)}>
                      卸载
                    </button>
                  </div>
                )}
              </article>
            )
          })}
          {!rows.length && !preview && <p>尚未安装事件源</p>}
        </>
      )}
    </section>
  )
}
