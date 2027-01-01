import { useState } from 'react'
import { host } from '../client/projectBots.js'
import { Dropdown } from './Dropdown.js'

type Service = { Server: string; Target: string; Source: string; Agent: string }
type Preview = { ID: string; Rows: unknown[]; More: boolean }
const sample = (mr = false) =>
  JSON.stringify(
    {
      Kind: mr ? 'review' : 'dts',
      Params: {},
      Rows: 'items',
      Next: 'nextCursor',
      Cursor: 'cursor',
      Interval: 120,
      Fields: {
        id: 'id',
        resource: mr ? 'mrId' : 'id',
        revision: 'updatedAt',
        summary: 'title',
        actor: mr ? 'author.id' : 'actor.id',
        time: mr ? 'createdAt' : 'assignedAt',
        status: 'state',
        ...(mr
          ? {
              repo: 'repositoryId',
              sha: 'head.sha',
              branch: 'sourceBranch',
              target: 'targetBranch',
            }
          : { assignee: 'assignee.id', repo: 'repositoryId' }),
      },
    },
    null,
    2,
  )
export function SourceMapping({ refresh }: { refresh: () => Promise<void> }) {
  const [services, list] = useState<Service[]>()
  const [tools, show] = useState<string[]>([])
  const [index, choose] = useState('')
  const [tool, pick] = useState('')
  const [account, set] = useState('')
  const [config, edit] = useState(sample())
  const [preview, view] = useState<Preview>()
  const [note, report] = useState('')
  const [busy, lock] = useState(false)
  const svc = index ? services?.[Number(index)] : undefined
  async function run(f: () => Promise<void>) {
    if (busy) return
    lock(true)
    report('')
    try {
      await f()
    } catch (e) {
      report(e instanceof Error ? e.message : '请检查服务、读取权限与字段映射')
    } finally {
      lock(false)
    }
  }
  function reset() {
    view(undefined)
    report('')
  }
  if (!services)
    return (
      <>
        <button
          disabled={busy}
          onClick={() => run(async () => list(await host<Service[]>('SourceServices')))}
        >
          从已有 MCP 添加
        </button>
        {note && <p role="alert">{note}</p>}
      </>
    )
  return (
    <article>
      <strong>添加只读查询</strong>
      <p>读取工具清单可能启动本机程序。仅选择可信的用户级服务。</p>
      <div className="tool-filters">
        <Dropdown
          label="服务"
          heading="本机 MCP 服务"
          value={index}
          busy={busy}
          options={services.map((s, i) => ({
            label: s.Agent + ' · ' + s.Server,
            value: String(i),
          }))}
          select={(x) => {
            choose(x)
            pick('')
            show([])
            reset()
          }}
        />
        <button
          disabled={busy || !svc}
          onClick={() =>
            run(async () => {
              reset()
              show(await host<string[]>('SourceReadTools', svc))
            })
          }
        >
          读取清单
        </button>
      </div>
      {tools.length > 0 && (
        <>
          <div className="tool-filters">
            <Dropdown
              label="选择读取工具"
              heading="由你确认只读能力"
              value={tool}
              busy={busy}
              options={tools.map((n) => ({ value: n, label: n }))}
              select={(n) => {
                pick(n)
                reset()
              }}
            />
            <label>
              <input
                value={account}
                disabled={busy}
                aria-label="来源账号标识"
                placeholder="来源账号标识"
                onChange={(e) => {
                  set(e.target.value)
                  reset()
                }}
              />
            </label>
          </div>
          <button
            disabled={busy}
            onClick={() => {
              edit(sample())
              reset()
            }}
          >
            DTS 模板
          </button>
          <button
            disabled={busy}
            onClick={() => {
              edit(sample(true))
              reset()
            }}
          >
            MR 模板
          </button>
          <button
            disabled={!tool || busy}
            onClick={() =>
              run(async () => {
                await navigator.clipboard.writeText(
                  '请仅根据 ' +
                    tool +
                    ' 的只读工具定义与我提供的脱敏样本调整下面的 Argus JSON 映射。不要执行任何操作。Rows 是列表路径，Next 和 Cursor 是返回游标路径及入参名，无分页时同时置空。Fields 为列表行相对路径。保留稳定事件 ID、资源 ID 和修订。不要写凭据。只返回 JSON。\n' +
                    config,
                )
                report('已复制，交给 Agent 调整后将 JSON 粘贴回来。')
              })
            }
          >
            复制映射提示词
          </button>
          <textarea
            aria-label="查询配置"
            disabled={busy}
            rows={10}
            value={config}
            onChange={(e) => {
              edit(e.target.value)
              reset()
            }}
          />
          <small>
            不要填写密钥。预览将调用所选工具一次，工具是否只读须由你确认。保存后默认关闭。
          </small>
          <button
            disabled={busy || !account.trim() || !tool}
            onClick={() =>
              run(async () => {
                reset()
                const c = JSON.parse(config)
                view(
                  await host<Preview>('PreviewSourceMapping', {
                    ...c,
                    Params: JSON.stringify(c.Params),
                    Tool: tool,
                    Service: svc,
                    Account: account.trim(),
                  }),
                )
              })
            }
          >
            确认只读并预览
          </button>
          {preview && (
            <>
              <pre>{JSON.stringify(preview.Rows, null, 2)}</pre>
              <small>{preview.More ? '存在更多分页' : '当前页'} · 最多展示三条</small>
              <button
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    await host('ConfirmSourceMapping', preview.ID)
                    await refresh()
                    list(undefined)
                    reset()
                    choose('')
                    pick('')
                    show([])
                  })
                }
              >
                保存事件源
              </button>
            </>
          )}
        </>
      )}
      {!services.length && <p>未发现可接入的用户级 MCP 服务</p>}
      {note && <p role="status">{note}</p>}
      <button
        disabled={busy}
        onClick={() => {
          list(undefined)
          reset()
          show([])
          choose('')
          pick('')
        }}
      >
        取消
      </button>
    </article>
  )
}
