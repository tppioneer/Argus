import { useBotPort } from './BotPort.js'
import { DeliveryFields, DeliveryMethods } from './DeliveryMethods.js'
import { useState, useEffect, useRef } from 'react'
import { host, type Batch } from '../client/projectBots.js'
import type { LiveSession } from '../client/live.js'
import { Dialog } from './Controls.js'
import { Dropdown } from './Dropdown.js'
export type Plan = { Method: string; Target: string; Sync: boolean }
export type Receipt = {
  Stage: string
  Commit: string
  Push: string
  MR: string
  Note: string
  Plan: Plan
}
export type Scope = {
  Session: string
  Directory: string
  Branches: string[] | null
  Branch: string
  Head: string
  Origin: string
  Remote: string
  Token: string
  Reason: string
  Count: number
  Owned: number
  Verified: boolean
  Saved: Plan | null
  Last: Receipt | null
}
const method = (p: Plan) =>
  p.Method === 'mr' ? '提交并创建 MR' : p.Method === 'push' ? '提交并推送' : '仅提交'
export const describe = (p: Plan) =>
  method(p) + ' · origin/' + p.Target + (p.Sync ? ' · rebase' : '')
export function submit(row: Scope, Plan: Plan, SaveOnly = false) {
  return host('SubmitGit', { Session: row.Session, Token: row.Token, Plan, SaveOnly })
}
function Settings({ p, set, branches }: { p: Plan; set: (p: Plan) => void; branches: string[] }) {
  return (
    <>
      <Dropdown
        label="交付方式"
        heading="最高动作"
        busy={false}
        value={p.Method}
        select={(v) => set({ Method: v, Target: '', Sync: false })}
        options={[
          { value: 'commit', label: '仅提交' },
          { value: 'push', label: 'git push · 提交并推送' },
          { value: 'mr', label: 'git mr · 提交并创建 MR' },
        ]}
      />
      {p.Method !== 'commit' && (
        <>
          <div className="target">
            {p.Method === 'mr' ? 'MR 合入目标' : '推送目标'} · origin /
            <Dropdown
              editable
              busy={false}
              label="Git 目标分支"
              heading="本地与 origin 跟踪分支"
              value={p.Target}
              options={branches.map((value) => ({ value, label: value }))}
              select={(target) => set({ ...p, Target: target.trim() })}
            />
          </div>
          <label>
            <input
              type="checkbox"
              checked={p.Sync}
              onChange={(e) => set({ ...p, Sync: e.target.checked })}
            />{' '}
            提交前同步目标分支 · fetch + rebase
          </label>
        </>
      )}
    </>
  )
}
export function GitForm({ row, close }: { row: Scope; close: () => void }) {
  const [p, set] = useState<Plan>(row.Saved || { Method: 'push', Target: row.Branch, Sync: false })
  const [preview, show] = useState(''),
    [error, tell] = useState(''),
    [busy, lock] = useState(false)
  const valid = !!p.Target && !!row.Token && (p.Method !== 'mr' || row.Branch !== p.Target)
  async function run(save: boolean) {
    lock(true)
    try {
      await submit(row, p, save)
      close()
    } catch (e) {
      tell(String(e))
    } finally {
      lock(false)
    }
  }

  const revision = useRef(0)
  const method = p.Method === 'mr' ? 'git mr' : 'git push'
  function change(next: Plan) {
    revision.current++
    set(next)
    show('')
    tell('')
  }
  function load() {
    const id = ++revision.current
    if (!valid) return
    host<string>('GitPrompt', row.Branch, p)
      .then((v) => {
        if (revision.current === id) show(v)
      })
      .catch((e) => {
        if (revision.current === id) tell(String(e))
      })
  }
  return (
    <Dialog title="提交代码" close={close} busy={busy}>
      <div className="submit-plan">
        <p title={row.Directory}>
          {row.Directory.split(/[\\/]/).pop()} · 发送到当前会话 · {row.Remote || '未设置 origin'}
        </p>
        <DeliveryMethods
          method={method}
          choose={(m) =>
            change({
              Method: m === 'git mr' ? 'mr' : 'push',
              Target: m === 'git push' ? row.Branch : '',
              Sync: p.Sync,
            })
          }
        />
        <DeliveryFields
          live
          branch={row.Branch || '未绑定分支'}
          method={method}
          target={p.Target}
          sync={p.Sync}
          options={(row.Branches ?? [])
            .filter((v) => p.Method !== 'mr' || v !== row.Branch)
            .map((value) => ({ value, label: value }))}
          select={(v) => change({ ...p, Target: v.trim() })}
          setSync={(v) => change({ ...p, Sync: v })}
          busy={busy}
          count={row.Count}
          error={error || (!valid ? '请核对目标分支' : '')}
          load={load}
          prompt={preview}
        />
        {row.Reason && <small role="status">{row.Reason}</small>}
      </div>
      <footer>
        <button disabled={busy} onClick={close}>
          取消
        </button>
        <button disabled={!valid || busy} onClick={() => run(true)}>
          仅保存配置
        </button>
        <button
          className="primary"
          disabled={busy || !valid || !!row.Reason || !row.Origin || !row.Owned}
          onClick={() => run(false)}
        >
          保存并发送
        </button>
      </footer>
    </Dialog>
  )
}
function Output({ r }: { r: Receipt }) {
  return (
    <small>
      {r.Stage === 'prompt'
        ? '正在生成提交说明'
        : r.Stage === 'git'
          ? '已下发，等待回执'
          : r.Note || '请核对交付记录'}{' '}
      {r.Commit?.slice(0, 12)} {r.Push && ' · origin/' + r.Push}{' '}
      {r.MR && ' · ' + r.MR + ' · 待人工合并'}
    </small>
  )
}
function TaskSources({ batch, id }: { batch: Batch; id: string }) {
  const task = batch.Tasks?.find((t) => t.SessionID === id)
  if (!task) return null
  function sources(numbers: number[]) {
    return numbers
      .map((n) => {
        const text = batch.Sources[n - 1] ?? ''
        return (
          text.match(/#\d+|\b\d{4,}\b/)?.[0] || (text.length > 64 ? text.slice(0, 64) + '…' : text)
        )
      })
      .join('、')
  }
  return (
    <div className="delivery-task">
      <b>{task.Title}</b>
      <small>
        验证范围 · 修订 {task.ScopeRevision} · {sources(task.Sources.slice(0, task.ScopeCount))}
      </small>
      {task.ScopeCount < task.Sources.length && (
        <div>待核对 · 不在本次交付内 · {sources(task.Sources.slice(task.ScopeCount))}</div>
      )}
    </div>
  )
}
// An explicit submission can be revisited after returning from its source session.
// Only remember IDs in this window. Delivery mode always starts at commit.
const submittedByBatch = new Map<string, string[]>()
export function Branches({ batch, sessions }: { batch: Batch; sessions: LiveSession[] }) {
  const host = useBotPort()
  const [rows, load] = useState<Scope[]>([]),
    [selected, pick] = useState<string[]>([]),
    [error, tell] = useState(''),
    [status, notify] = useState<string[]>([])
  const [p, set] = useState<Plan>({ Method: 'commit', Target: '', Sync: false })
  const [review, confirm] = useState(false),
    [busy, lock] = useState(false)
  const lastSubmission = useRef<string[]>(submittedByBatch.get(batch.ID) ?? [])
  const ids = (batch.Tasks ?? []).filter((t) => t.State === 'verified').map((t) => t.SessionID)
  const stamp = ids.map((id) => id + ':' + sessions.find((s) => s.ID === id)?.Seq).join(',')
  const [visible, toggle] = useState(false)
  useEffect(() => {
    if (!visible || !stamp) return
    pick([])
    confirm(false)
    tell('')
    let alive = true
    Promise.all(stamp.split(',').map((pair) => host<Scope>('GitPreview', pair.split(':')[0])))
      .then((data) => {
        if (alive) {
          load(data)
          confirm(false)
          pick(
            data
              .filter((r) => !r.Reason && lastSubmission.current.includes(r.Session))
              .map((r) => r.Session),
          )
        }
      })
      .catch((e) => tell(String(e)))
    return () => {
      alive = false
    }
  }, [stamp, visible, batch.Revision])
  const list = rows.filter((r) => selected.includes(r.Session))
  const valid =
    list.length > 0 &&
    list.every(
      (r) =>
        !r.Reason &&
        (p.Method === 'commit'
          ? r.Owned > 0
          : !!r.Remote &&
            !!p.Target &&
            (p.Method !== 'mr' || r.Branch !== p.Target) &&
            (r.Owned > 0 ||
              (!p.Sync &&
                !!r.Last?.Commit &&
                (!r.Last.Push || (p.Method === 'mr' && r.Last.Push === r.Branch))))),
    )
  async function send() {
    lock(true)
    const notes: string[] = []
    lastSubmission.current = []
    for (const r of list) {
      try {
        await host('SubmitGit', { Session: r.Session, Token: r.Token, Plan: p, SaveOnly: false })
        lastSubmission.current.push(r.Session)
      } catch (e) {
        notes.push(r.Branch + ' · ' + String(e))
      }
    }
    submittedByBatch.set(batch.ID, [...lastSubmission.current])
    notify(notes)
    lock(false)
    confirm(false)
    pick([...lastSubmission.current])
    set({ Method: 'commit', Target: '', Sync: false })
  }
  if (!ids.length) return null
  return (
    <div className="git-batch">
      <button className="guide" onClick={() => toggle(true)}>
        分支交付 · {ids.length} 项已验证
      </button>
      {ids.map((id) => {
        const s = sessions.find((s) => s.ID === id)
        return s?.Ship ? (
          <p key={id}>
            {s.TaskBranch} · <Output r={s.Ship} />
          </p>
        ) : null
      })}
      {visible && (
        <Dialog
          title={review ? '确认交付范围' : '选择待交付的分支'}
          close={() => {
            notify([])
            load([])
            toggle(false)
            confirm(false)
            pick([])
            set({ Method: 'commit', Target: '', Sync: false })
          }}
          busy={busy}
        >
          <div className="transfer-review git-form bot-deliver">
            <p>只交付所选分支，合并由人工完成。</p>
            {review && (
              <div className="role-tip">
                目标仓库　
                {[
                  ...new Set(
                    list.map((r) => (p.Method === 'commit' ? r.Directory : 'origin · ' + r.Remote)),
                  ),
                ].join('、')}
              </div>
            )}
            <div className="bot-levels">
              {['仅分析', '修改与测试', 'Commit', 'Push', '创建 MR'].map((label, i) => (
                <span
                  className={
                    i === (p.Method === 'mr' ? 4 : p.Method === 'push' ? 3 : 2) ? 'selected' : ''
                  }
                  key={label}
                >
                  {label}
                </span>
              ))}
            </div>
            <b>
              选择分支 · {list.length} / {rows.length}
            </b>
            {!review ? (
              <Settings
                branches={[...new Set(rows.flatMap((row) => row.Branches ?? []))]}
                p={p}
                set={set}
              />
            ) : (
              <b>
                {method(p)} {p.Method !== 'commit' && ' → origin/' + p.Target}{' '}
                {p.Sync && ' · 先 fetch 和 rebase'}
              </b>
            )}
            {(review ? list : rows).map((r) => {
              const s = sessions.find((x) => x.ID === r.Session)
              return (
                <section key={r.Session}>
                  <TaskSources batch={batch} id={r.Session} />
                  <label>
                    {!review && (
                      <input
                        type="checkbox"
                        checked={selected.includes(r.Session)}
                        disabled={!!r.Reason}
                        onChange={(e) => {
                          if (!e.target.checked)
                            lastSubmission.current = lastSubmission.current.filter(
                              (id) => id !== r.Session,
                            )
                          pick(
                            e.target.checked
                              ? [...selected, r.Session]
                              : selected.filter((id) => id !== r.Session),
                          )
                        }}
                      />
                    )}
                    <b>{r.Branch}</b>
                    {p.Method !== 'commit' && p.Target && ' → origin/' + p.Target} · {r.Owned}{' '}
                    项改动 · 测试通过
                  </label>
                  <small>
                    {r.Directory} · {r.Remote}
                  </small>
                  {s?.Ship ? <Output r={s.Ship} /> : r.Last && <Output r={r.Last} />}
                  {!r.Owned && r.Last?.Commit && p.Sync && <p>沿用已有提交时请关闭提交前同步。</p>}
                  {r.Reason && <p>{r.Reason}</p>}
                  <details>
                    <summary>核对差异和验证回执</summary>
                    {s?.Changes?.filter(
                      (x) =>
                        x.State === 'verified' ||
                        (x.State === 'scoped' &&
                          batch.Tasks?.some(
                            (t) => t.Integrated && t.ExecutionID === x.ExecutionID,
                          )),
                    ).map((x) => (
                      <div key={x.CommandID}>
                        <b>
                          {x.Path} {x.State === 'scoped' && '· 集成通过，单项全量'} · 退出码{' '}
                          {x.Exit}
                        </b>
                        <pre>{x.Before}</pre>
                        <pre>{x.After}</pre>
                      </div>
                    ))}
                  </details>
                  {review && (
                    <p>
                      {r.Owned
                        ? '预检 → 生成说明 → 提交'
                        : '沿用原提交 ' + r.Last?.Commit.slice(0, 12)}
                      {p.Method !== 'commit' &&
                        (r.Last?.Push && !r.Owned ? ' → 核对已推送分支' : ' → 推送')}
                      {p.Method === 'mr' && ' → 创建 MR，人工合并'}
                    </p>
                  )}
                </section>
              )
            })}
            {error && <p>{error}</p>}
            {review && <div className="role-tip">未选分支保留在本地，后续任务不继承本次授权。</div>}
            {status.map((v, i) => (
              <p key={i}>{v}</p>
            ))}
            <div className="review-actions">
              {review && (
                <button disabled={busy} onClick={() => confirm(false)}>
                  返回
                </button>
              )}
              <button
                className="primary"
                disabled={!valid || busy}
                onClick={() => {
                  notify([])
                  if (review) void send()
                  else confirm(true)
                }}
              >
                {review ? '确认交付 ' + list.length + ' 个分支' : '核对所选分支'}
              </button>
            </div>
          </div>
        </Dialog>
      )}
    </div>
  )
}
