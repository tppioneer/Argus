import { useBotPort } from './BotPort.js'
import { useState } from 'react'
import { FileCode2, ShieldCheck } from 'lucide-react'
import { type Batch } from '../client/projectBots.js'
import { Dialog } from './Controls.js'
import { programNames } from './AgentHistory.js'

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
  const host = useBotPort()
  const [visible, open] = useState(false),
    [busy, lock] = useState(false)
  const [preview, load] = useState<Preview>()
  const [paths, set] = useState<Record<string, string>>({})
  const [error, report] = useState('')
  const editable = (batch.Tasks ?? []).filter(
    (t) =>
      t.State === 'analyzed' && t.Attempt && ['codex', 'opencode-acp', 'dsh'].includes(t.Agent),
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
