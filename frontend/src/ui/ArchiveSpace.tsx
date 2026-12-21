import { useState, useEffect } from 'react'
import { host } from '../client/projectBots.js'
import { Dialog } from './Controls.js'
type Row = {
  ID: string
  Title: string
  Directory: string
  Project: string
  Bytes: number
  Branch: string
  Token: string
  Archived: boolean
  Block: string
  Protect: string
}
const size = (n: number) =>
  n < 1024
    ? n + ' B'
    : n < 1048576
      ? (n / 1024).toFixed(1) + ' KB'
      : (n / 1048576).toFixed(1) + ' MB'
export function ArchiveSpace({ close }: { close: () => void }) {
  const [items, set] = useState<Row[]>([]),
    [selected, pick] = useState<string[]>([]),
    [clean, enable] = useState(false),
    [review, confirm] = useState(false),
    [done, result] = useState<string[]>([]),
    [error, tell] = useState(''),
    [busy, lock] = useState(true)
  useEffect(() => {
    host<Row[]>('ArchivePreview')
      .then((rows) => {
        set(rows)
        pick(rows.filter((r) => !r.Archived && !r.Protect && !r.Block).map((r) => r.ID))
      })
      .catch((e) => tell(String(e)))
      .finally(() => lock(false))
  }, [])
  const scope = items.filter((r) => selected.includes(r.ID))
  const removable = scope.filter((r) => !r.Protect && !r.Block)
  const removing = clean && removable.length > 0
  async function submit() {
    if (removing && !review) {
      confirm(true)
      return
    }
    lock(true)
    try {
      result(
        await host<string[]>(
          'Archive',
          scope.map((r) => ({ ID: r.ID, Token: r.Token, Clean: removing && !r.Protect })),
        ),
      )
    } catch (e) {
      tell(String(e))
    } finally {
      lock(false)
    }
  }
  return (
    <Dialog title={review ? '核对清理范围' : '回收空间'} busy={busy} close={close}>
      <div className="transfer-review">
        <p>
          {items.filter((x) => x.Archived).length} 个已归档 · 专属工作树{' '}
          {size(items.reduce((n, r) => n + r.Bytes, 0))}
        </p>
        {error && <p role="alert">{error}</p>}
        {done.length ? (
          <>
            {done.map((v, i) => (
              <p key={i}>{v}</p>
            ))}
            <button className="primary" onClick={close}>
              完成
            </button>
          </>
        ) : (
          <>
            {!review && (
              <label>
                <input
                  type="checkbox"
                  checked={clean}
                  onChange={(e) => {
                    enable(e.target.checked)
                    if (!e.target.checked) pick(scope.filter((r) => !r.Archived).map((r) => r.ID))
                  }}
                />{' '}
                同时清理工作区
              </label>
            )}
            {Array.from(new Set((review ? scope : items).map((r) => r.Project))).map((project) => (
              <section className="archive-project" key={project}>
                <b>{project}</b>
                {(review ? scope : items)
                  .filter((r) => r.Project === project)
                  .map((r) => (
                    <div key={r.ID}>
                      <label>
                        {!review && (
                          <input
                            type="checkbox"
                            checked={selected.includes(r.ID)}
                            disabled={!!r.Block || (r.Archived && (!clean || !!r.Protect))}
                            onChange={(e) =>
                              pick(
                                e.target.checked
                                  ? [...selected, r.ID]
                                  : selected.filter((id) => id !== r.ID),
                              )
                            }
                          />
                        )}
                        {r.Title} {r.Archived ? ' · 已归档' : ''}
                      </label>
                      <details>
                        <summary>
                          {r.Branch || '本地会话'} ·{' '}
                          {r.Block ||
                            r.Protect ||
                            (removing && selected.includes(r.ID)
                              ? '清理 ' + size(r.Bytes)
                              : '保留 ' + size(r.Bytes))}
                        </summary>
                        <p>{r.Directory || r.Project}</p>
                      </details>
                    </div>
                  ))}
              </section>
            ))}
            {!removable.length && (
              <small>当前选择没有可清理的专属工作树。含改动的已结束会话可以单独归档。</small>
            )}
            <p>
              归档 {scope.filter((r) => !r.Archived).length} 个会话 ·{' '}
              {removing
                ? '移除 ' +
                  removable.length +
                  ' 个工作树，预计释放 ' +
                  size(removable.reduce((n, r) => n + r.Bytes, 0)) +
                  '，保留分支'
                : '保留全部文件，不释放空间'}
            </p>
            <div className="review-actions">
              <button disabled={busy} onClick={() => (review ? confirm(false) : close())}>
                {review ? '返回' : '取消'}
              </button>
              <button disabled={busy || !scope.length} className="primary" onClick={submit}>
                {review ? '确认归档并清理' : removing ? '核对清理范围' : '仅归档'}
              </button>
            </div>
          </>
        )}
      </div>
    </Dialog>
  )
}
