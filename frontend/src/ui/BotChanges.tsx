import { useDirectory } from '../client/directory.js'
import { useBotPort } from './BotPort.js'
import { useState } from 'react'
import { FileCode2, ShieldCheck } from 'lucide-react'
import { type Batch } from '../client/projectBots.js'
import { Dialog } from './Controls.js'

type Preview = {
  Token: string
  Repository: string
  Items: {
    TaskID: string
    Agent: string
    File: string
    Head: string
    Test: string
    Branch: string
  }[]
}
export function BotChanges({ batch }: { batch: Batch }) {
  return batch.Contract === 1 ? <DeliveryReview batch={batch} /> : <LegacyEdits batch={batch} />
}
function LegacyEdits({ batch }: { batch: Batch }) {
  const host = useBotPort()
  const [visible, open] = useState(false),
    [busy, lock] = useState(false)
  const [preview, load] = useState<Preview>()
  const [paths, set] = useState<Record<string, string>>({})
  const [error, report] = useState('')
  const { supports, labels: programNames } = useDirectory()
  const editable = (batch.Tasks ?? []).filter(
    (t) => t.State === 'analyzed' && t.Attempt && supports(t.Agent, 'changes'),
  )
  if (!editable.length) return null
  function close() {
    open(false)
    set({})
    load(undefined)
    report('')
  }
  async function submit() {
    lock(true)
    report('')
    const payload = {
      BatchID: batch.ID,
      Revision: batch.Revision,
      Paths: paths,
      Token: preview?.Token || '',
    }
    try {
      if (preview) {
        const notes = await host<string[]>('AuthorizeBotChanges', payload)
        if (notes.length) {
          report(notes.join(' · '))
          load(undefined)
        } else close()
      } else load(await host<Preview>('PreviewBotChanges', payload))
    } catch (e) {
      report(String(e))
      load(undefined)
    } finally {
      lock(false)
    }
  }
  return (
    <>
      <button className="guide" onClick={() => open(true)}>
        <ShieldCheck size={15} />
        核对修改范围
      </button>
      {visible && (
        <Dialog title="确认修改范围" close={close} busy={busy}>
          <div className="bot-modify">
            <p>仅继续选中的原子会话。每个任务使用独立工作树，确认差异后才写入，测试另行批准。</p>
            {preview && <div className="role-tip">项目仓库　{preview.Repository}</div>}
            <div className="bot-levels">
              {['仅分析', '修改与测试', 'Commit', 'Push', '创建 MR'].map((x, i) => (
                <span key={x} className={i === 1 ? 'selected' : ''}>
                  {x}
                </span>
              ))}
            </div>
            {editable.map((t) => {
              const row = preview?.Items.find((x) => x.TaskID === t.ID)
              if (preview && !row) return null
              return (
                <section key={t.ID}>
                  <label>
                    {!preview && (
                      <input
                        type="checkbox"
                        checked={t.ID in paths}
                        onChange={(e) => {
                          const next = { ...paths }
                          if (e.target.checked) next[t.ID] = ''
                          else delete next[t.ID]
                          set(next)
                        }}
                      />
                    )}
                    <b>{t.Title}</b>
                    <span>{programNames[t.Agent]}</span>
                  </label>
                  {t.ID in paths && (
                    <>
                      <small>{t.Branch}</small>
                      {row ? (
                        <>
                          <p>
                            <FileCode2 size={14} /> {row.File}
                          </p>
                          <small>
                            基线 {row.Head.slice(0, 12)}　·　{row.Test}
                          </small>
                        </>
                      ) : (
                        <input
                          aria-label={'修改文件 ' + t.Title}
                          placeholder="项目内的源文件相对路径"
                          value={paths[t.ID]}
                          onChange={(e) => set({ ...paths, [t.ID]: e.target.value })}
                        />
                      )}
                    </>
                  )}
                </section>
              )
            })}
            <div className="role-tip">
              仅修改与测试。本次不提交、不推送、不创建 MR，其他任务维持原授权。
            </div>
            {error && <p role="alert">{error}</p>}
            <div className="review-actions">
              <button disabled={busy} onClick={() => (preview ? load(undefined) : close())}>
                {preview ? '返回' : '取消'}
              </button>
              <button
                className="primary"
                disabled={
                  busy || !Object.keys(paths).length || Object.values(paths).some((x) => !x.trim())
                }
                onClick={submit}
              >
                {preview ? '确认 ' + preview.Items.length + ' 项修改' : '核对文件与基线'}
              </button>
            </div>
          </div>
        </Dialog>
      )}
    </>
  )
}

type Item = NonNullable<Batch['Tasks']>[number]
const outcomes: Record<string, string> = {
  reported: '执行者报告',
  checking: '待平台核对',
  passed: '通过',
  unavailable: '环境未就绪',
  failed: '未通过',
  unconfirmed: '待核实',
  not_run: '未执行',
  unknown: '待核实',
  stopped: '已停止',
  reconcile: '待核实',
  pending: '进行中',
}
export function TaskOutcome({ task }: { task: Item }) {
  const review = task.Review?.Result === task.ResultID ? task.Review : undefined
  const paths = new Set<string>()
  for (const fact of task.Evidence ?? []) {
    if (fact.ExecutionID !== task.ExecutionID) continue
    if (fact.Tool === 'native_change') paths.add(fact.Path)
    if (fact.Destination) paths.add(fact.Destination)
  }
  const check =
    review?.Pending === 'observe' ? '核对中' : (outcomes[review?.Validation ?? ''] ?? '无记录')
  const delivery =
    review?.Delivery === 'done'
      ? review.MR
        ? '已创建 MR'
        : review.Push
          ? '已推送'
          : '已提交'
      : (outcomes[review?.Delivery ?? ''] ?? (task.Mode === 'verify' ? '保留本地' : '未交付'))
  return (
    <div className="bt-evidence">
      <span>
        {task.State === 'analyzed'
          ? '已分析'
          : task.State === 'needs_review'
            ? '待核对'
            : task.State === 'verified'
              ? '已修改'
              : '已收到回执'}{' '}
        · {paths.size} 个文件
      </span>
      <span>验证 · {check}</span>
      <span>交付 · {delivery}</span>
    </div>
  )
}

function DeliveryReview({ batch }: { batch: Batch }) {
  const { labels: programNames } = useDirectory()
  const [shown, show] = useState(false)
  const rows = (batch.Tasks ?? []).filter((t) => t.ResultID && t.State !== 'deferred')
  if (!rows.length || batch.State !== 'done') return null
  return (
    <>
      <button className="guide" onClick={() => show(true)}>
        核对交付结果
      </button>
      {shown && (
        <Dialog title="交付结果" close={() => show(false)} busy={false}>
          <div className="bt-results">
            <small>
              已收齐 {rows.length} 项回执{batch.Target && ' · 目标分支 ' + batch.Target}
            </small>
            {rows.map((t) => (
              <section className="bt-result" key={t.ID}>
                <b>{t.Title}</b> <small>{programNames[t.Agent] ?? t.Agent}</small>
                <TaskOutcome task={t} />
                {t.Review?.EvidenceSource && <small>{t.Review.EvidenceSource}</small>}
                {t.Review?.Note && <p>{t.Review.Note}</p>}
                {t.Review?.Commit && (
                  <code>
                    {t.Review.Commit.slice(0, 12)} {t.Review.Push && ' · origin/' + t.Branch}{' '}
                    {t.Review.MR}
                  </code>
                )}
              </section>
            ))}
          </div>
          <div className="review-actions">
            <button onClick={() => show(false)}>关闭</button>
          </div>
        </Dialog>
      )}
    </>
  )
}
