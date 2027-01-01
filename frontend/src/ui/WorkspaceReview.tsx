import { useState } from 'react'
import { GitCompare, ArrowUpRight, History, ThumbsUp, ThumbsDown } from 'lucide-react'
import { host } from '../client/projectBots.js'
import { Dialog } from './Controls.js'
type Side = {
  Session: string
  Branch: string
  Title: string
  Start: number
  End: number
  Before: string
  After: string
  Action: string
}
export type Overlap = {
  ID: string
  Version: string
  Path: string
  Base: string
  Symbol: string
  Start: number
  End: number
  State: string
  Until: number
  Sides: [Side, Side]
}
type Props = {
  id: string
  rev: number
  links: Overlap[]
  visit: (id: string) => void
  reload: () => void
}
const verbs: Record<string, string> = { steer: '引导', enqueue: '加入队列', send: '发送' }
export function WorkspaceReview({ id, rev, links, visit, reload }: Props) {
  const [busy, lock] = useState(false),
    [info, note] = useState('')
  async function refresh() {
    lock(true)
    try {
      const found = await host<Overlap[] | null>('ReviewWorkspaces', id, rev)
      note(
        found?.length
          ? '已对照可核验的工作区。'
          : '未发现可核实的重叠。共享目录或缺少基线时，无法判断每段会话的改动归属。',
      )
      reload()
    } catch (e) {
      note(String(e))
    } finally {
      lock(false)
    }
  }
  return (
    <>
      <div className="ev-tools">
        <b>并发关联</b>
        <button onClick={refresh} disabled={busy}>
          <GitCompare size={14} /> {busy ? '正在核对…' : '核对工作区'}
        </button>
      </div>
      {info && <small>{info}</small>}
      {links.map((x) => (
        <WorkspaceCard key={x.ID} x={x} id={id} rev={rev} visit={visit} reload={reload} />
      ))}
    </>
  )
}
const interval = (range: { Start: number; End: number }) =>
  range.Start === range.End ? String(range.Start) : range.Start + '–' + range.End
function WorkspaceCard({ x, id, rev, visit, reload }: Omit<Props, 'links'> & { x: Overlap }) {
  const [dialog, open] = useState(''),
    [problem, warn] = useState(''),
    [busy, set] = useState(false)
  const [draft, edit] = useState(''),
    [to, target] = useState(0),
    [version, snapshot] = useState('')
  const who = x.Sides[to]!
  const start = Math.max(1, Math.min(...x.Sides.map((s) => s.Start)) - 2),
    end = Math.max(...x.Sides.map((s) => s.End)) + 2
  const offset = (a: number, b: number) => ({
    left: ((a - start) * 100) / (end - start + 1) + '%',
    width: ((b - a + 1) * 100) / (end - start + 1) + '%',
  })
  const done = ['resolved', 'useful', 'incorrect'].includes(x.State)
  async function act(action: string) {
    if (busy) return
    set(true)
    warn('')
    try {
      const sid = await host<string>('ActOnOverlap', {
        Project: id,
        Revision: rev,
        ID: x.ID,
        Version: dialog === 'draft' ? version : x.Version,
        Target: who.Session,
        Action: action,
        Text: draft,
      })
      open('')
      reload()
      if (sid) visit(sid)
    } catch (e) {
      warn(String(e))
    } finally {
      set(false)
    }
  }
  function suggest(i: number) {
    target(i)
    snapshot(x.Version)
    warn('')
    edit(
      '请先核对 ' +
        x.Path +
        ' 中 ' +
        x.Symbol +
        ' 的改动。另一段会话「' +
        x.Sides[1 - i]!.Title +
        '」也在调整基线第 ' +
        interval(x) +
        ' 行。请保留已有修改，优先复用现有接口，把本次变更限制在当前任务所需范围。',
    )
    open('draft')
  }
  const other = (
    {
      later: '提醒已暂缓',
      ignored: '已忽略',
      guided: '已发送协调消息，等待复核',
      useful: '已反馈',
      incorrect: '已标为误报',
    } as Record<string, string>
  )[x.State]
  return (
    <div className="ev-overlap">
      <div className="ev-head">
        <GitCompare size={17} />
        <b>{done ? '本次重叠已消除' : '两段会话改到了同一处'}</b>
        <small>{other || (!done ? '建议协调' : '已复核')}</small>
      </div>
      <strong>
        {x.Symbol}　·　第 {interval(x)} 行{done ? '已无重叠' : '重叠'}
      </strong>
      <small>
        {x.Path}　·　共同基线 {x.Base.slice(0, 7)}
      </small>
      {!done && (
        <div className="ev-chart">
          <div>
            <span>基线行号</span>
            <span className="ev-axis">
              {Array.from({ length: Math.min(end - start + 1, 9) }, (_, i) => (
                <small key={i}>
                  {Math.round(start + (i * (end - start)) / Math.min(end - start, 8))}
                </small>
              ))}
            </span>
          </div>
          {x.Sides.map((s) => (
            <div key={s.Session}>
              <span>{s.Title}</span>
              <div>
                <i style={offset(s.Start, s.End)} />
                <em style={offset(x.Start, x.End)} />
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="ev-pair">
        {x.Sides.map((s, i) => (
          <div key={s.Session}>
            <button onClick={() => visit(s.Session)}>
              {s.Title}
              <ArrowUpRight size={14} />
            </button>
            <small title={s.Branch}>{s.Branch}</small>
            <div>基线 {interval(s)} 行</div>
            {x.State === 'new' && s.Action && (
              <button onClick={() => suggest(i)}>向此会话拟一条消息</button>
            )}
          </div>
        ))}
      </div>
      {!done && (
        <div className="ev-note">
          建议先对照差异，确认由哪段会话维护 {x.Symbol}，再引导另一段会话复用该实现。
        </div>
      )}
      <small>
        {done
          ? '两处改动不再重叠，最终合并结果尚未验证。'
          : '请核对两边分工。实际合并是否冲突仍需验证，助手不会暂停任务。'}
      </small>
      <div className="ev-tools">
        {!done && <button onClick={() => open('diff')}>对照改动</button>}
        {x.State === 'new' && (
          <>
            <button onClick={() => act('later')} disabled={busy}>
              <History size={14} />
              30 分钟后提醒
            </button>
            <button onClick={() => act('ignored')} disabled={busy}>
              忽略本次
            </button>
          </>
        )}
        {x.State === 'resolved' && (
          <>
            <button onClick={() => act('useful')}>
              <ThumbsUp size={13} />
              有帮助
            </button>
            <button onClick={() => act('incorrect')}>
              <ThumbsDown size={13} />
              误报
            </button>
          </>
        )}
      </div>
      {problem && !dialog && <p role="alert">{problem}</p>}
      {dialog === 'diff' && (
        <Dialog title="对照工作区改动" close={() => open('')}>
          <div className="ev-body">
            <b>
              {x.Path} · {x.Symbol}
            </b>
            {x.Sides.map((s) => (
              <div key={s.Session}>
                <small>
                  {s.Title} · {interval(s)}
                </small>
                <pre className="ev-diff">− {s.Before}</pre>
                <pre className="ev-diff" data-add>
                  + {s.After}
                </pre>
              </div>
            ))}
            <small>每处最多显示 6 行，按共同基线对照。</small>
          </div>
        </Dialog>
      )}
      {dialog === 'draft' && (
        <Dialog title="向原会话发送协调消息" close={() => open('')} busy={busy}>
          <div className="ev-body">
            <b>
              {who.Title} · {who.Branch}
            </b>
            <small>仅此会话，沿用原模型与执行权限，可能消耗额度。</small>
            <textarea
              aria-label="协调消息"
              value={draft}
              rows={6}
              onChange={(e) => edit(e.target.value)}
            />
            {version !== x.Version && <small>工作区已变化，请重新对照后拟稿。</small>}
            {problem && <p role="alert">{problem}</p>}
          </div>
          <footer>
            <button disabled={busy} onClick={() => open('')}>
              取消
            </button>
            <button
              className="primary"
              disabled={busy || version !== x.Version || !draft.trim() || !who.Action}
              onClick={() => act(who.Action)}
            >
              确认{verbs[who.Action]}
            </button>
          </footer>
        </Dialog>
      )}
    </div>
  )
}
