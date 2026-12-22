import { useMemo, useState } from 'react'
import { Maximize2, Minimize2, X, FileCode2, ShieldCheck } from 'lucide-react'
import { lineDiff } from '../client/results.js'
import type { ChangeRecord, LiveSession } from '../client/live.js'
import { TestResults } from './Verification.js'
import { sourceLanguage } from '../client/sources.js'
import { highlight, SourceLines, InspectorTabs, type InspectorView } from './Inspector.js'
import { Dialog } from './Controls.js'
import { Dropdown } from './Dropdown.js'
import './live-change.css'

export function ChangeApproval({
  markRead,
  seen,
  review,
  owner,
  command,
  busy,
  submit,
  note,
  edit,
  preview,
  later,
}: {
  markRead: () => void
  seen: boolean
  review: ChangeRecord
  owner: LiveSession
  command: boolean
  busy: boolean
  submit: (action: string, text?: string, test?: string) => void
  note: string
  edit: (value: string) => void
  preview: () => void
  later?: () => void
}) {
  const revising = !command && !!note.trim()
  const [mode, choose] = useState('full')
  const [filter, setFilter] = useState('')
  const test = mode === 'scope' ? filter.trim() : ''
  const pattern = test.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const [deferred, defer] = useState(false)
  if (deferred)
    return (
      <button className="review-toggle secondary" onClick={() => defer(false)}>
        继续核对{command ? '命令' : '方案'} · {review.Path}
      </button>
    )
  return (
    <section className="live-approval">
      <div className="approval-context">
        <b>
          <ShieldCheck size={15} />
          {command ? '允许在此项目运行测试吗？' : '确认修改方案 v' + review.Version}
        </b>
        <small>
          {owner.Workspace || owner.Directory}{' '}
          {owner.TaskBranch ? ' · ' + owner.TaskBranch : review.Branch && ' · ' + review.Branch}
        </small>
        {command ? (
          <>
            {owner.TaskID && owner.Workspace && review.Args?.[0] === '--test' && (
              <Dropdown
                label="验证范围"
                heading="验证范围"
                busy={busy}
                value={mode}
                select={choose}
                options={[
                  { value: 'full', label: '本树全量' },
                  { value: 'scope', label: '相关测试与基线对照' },
                ]}
              />
            )}
            {mode === 'scope' ? (
              <>
                <input
                  className="test-name"
                  value={filter}
                  maxLength={120}
                  onChange={(e) => setFilter(e.target.value)}
                  placeholder="输入测试名称片段，按字面匹配"
                  aria-label="测试名称片段"
                />
                <code>
                  临时基线 {review.Commit.slice(0, 10)} 和本树全量 · {review.Program} --test
                  --test-reporter=tap
                </code>
                <code>
                  本树相关 · {review.Program} --test --test-reporter=tap --test-name-pattern=
                  {pattern || '…'}
                </code>
              </>
            ) : (
              <code>
                {review.Program} {review.Args?.join(' ')}
              </code>
            )}
            <p>
              验证 {review.Path}。执行项目测试代码，可能写文件、启动进程或联网。仅允许可信项目。
            </p>
          </>
        ) : (
          <>
            {later ? (
              <details
                className="focus-source"
                onToggle={(e) => {
                  if (e.currentTarget.open) markRead()
                }}
              >
                <summary>{review.Path} · 展开本版文件</summary>
                <b>修改前</b>
                <pre>{review.Before}</pre>
                <b>修改后</b>
                <pre>{review.After}</pre>
              </details>
            ) : (
              <button className="link" onClick={preview}>
                <FileCode2 size={15} />
                {review.Path} · 查看差异
              </button>
            )}
            {later && <p>{review.Summary}</p>}
            <small>确认后只替换此文件　基线 {review.Base.slice(0, 10)}</small>
          </>
        )}
      </div>
      {!command && (
        <input
          type="text"
          value={note}
          disabled={busy}
          placeholder="补充要求，调整后重新核对…"
          aria-label="调整方案"
          onChange={(e) => edit(e.target.value)}
        />
      )}
      <div className="decision-buttons">
        <button
          className="secondary"
          disabled={busy}
          onClick={() => (later ? later() : defer(true))}
        >
          稍后处理
        </button>
        <button
          className="secondary reject"
          disabled={busy || revising}
          onClick={() => submit('reject')}
        >
          拒绝
        </button>
        {revising ? (
          <button className="primary" disabled={busy} onClick={() => submit('revise', note)}>
            发送调整
          </button>
        ) : (
          <button
            className="primary"
            disabled={busy || (!command && !seen) || (mode === 'scope' && !test)}
            title={!command && !seen ? '请先查看本版差异并标记已查看' : undefined}
            onClick={() => submit(command ? 'run' : 'approve', '', test)}
          >
            {command ? '仅允许本次' : '开始修复'}
          </button>
        )}
      </div>
    </section>
  )
}

export function EditFile({
  readOnly,
  path,
  close,
  save,
}: {
  readOnly: boolean
  path: string
  close: () => void
  save: (value: string) => void
}) {
  const [value, set] = useState(path)
  return (
    <Dialog title={readOnly ? '查阅文件' : '修改文件'} close={close}>
      <div className="live-edit">
        <label>
          项目相对路径
          <input
            value={value}
            onChange={(e) => set(e.target.value)}
            placeholder="例如 src/sum.js"
            aria-label="项目相对路径"
          />
        </label>
        <p>
          发送时会将指定文件全文和你的要求交给当前模型。支持 64 KiB 以内的
          Go、JavaScript、TypeScript 和 Python 源码。请勿发送凭据。
        </p>
        <p>
          {readOnly ? '仅此条消息附加快照，工具保持关闭。' : '先看方案和差异。写入与测试分别确认。'}
        </p>
        <div className="decision-buttons">
          <button className="secondary" onClick={() => save('')}>
            仅分析
          </button>
          <button className="primary" disabled={!value.trim()} onClick={() => save(value.trim())}>
            选择文件
          </button>
        </div>
      </div>
    </Dialog>
  )
}

export function ChangeReview({
  changes,
  select,
  x,
  close,
  wide,
  expand,
  seen,
  mark,
}: {
  changes: ChangeRecord[]
  select: (id: string) => void
  x: ChangeRecord
  close: () => void
  wide: boolean
  expand: () => void
  seen: boolean
  mark: () => void
}) {
  const [tab, choose] = useState<InspectorView['tab']>('diff')
  const language = sourceLanguage(x.Path)
  const rows = useMemo(() => {
    if (x.Before.split('\n').length * x.After.split('\n').length > 2400000) return null
    return lineDiff({ path: x.Path, before: x.Before, after: x.After, language: 'code' })
  }, [x.Path, x.Before, x.After])
  const body = (
    <section className="inspector live-diff">
      <header>
        <InspectorTabs tab={tab} choose={choose} path={x.Path} live />
        <button aria-label={wide ? '退出放大' : '放大查看'} onClick={expand}>
          {wide ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
        </button>
        <button aria-label="关闭差异" onClick={close}>
          <X size={16} />
        </button>
      </header>

      <div className="inspector-context">
        v{x.Version} · {x.Branch || '当前工作区'} · 只读
        {rows && (
          <span className="line-stats">
            <b>+{rows.filter((r) => r.kind === 'added').length}</b> −
            {rows.filter((r) => r.kind === 'removed').length}
          </span>
        )}
        <button className="guide" onClick={mark} aria-pressed={seen}>
          {seen ? '已查看' : '标记已查看'}
        </button>
      </div>
      <div className="source-path">
        <Dropdown
          label="变更文件"
          heading="本会话的变更和版本"
          busy={false}
          value={x.CommandID}
          select={select}
          options={changes.map((c) => ({
            value: c.CommandID,
            label: c.Path + ' · v' + c.Version,
            description: c.Branch || c.Summary,
          }))}
        />
        <small>{language}</small>
      </div>
      {tab === 'verification' ? (
        <div className="verify-log">
          {x.Tests ? (
            <TestResults change={x} />
          ) : x.Exit != null ? (
            <>
              <h3 className="test-state">测试输出 · 退出码 {x.Exit}</h3>
              <pre>{x.Output}</pre>
            </>
          ) : (
            <p>本次变更暂无验证输出</p>
          )}
        </div>
      ) : tab === 'code' ? (
        <SourceLines key={x.CommandID} text={x.After} language={language} />
      ) : (
        <div key={x.CommandID} className="source-viewport" tabIndex={0}>
          {rows ? (
            <div className="source-table">
              {rows.map((row, i) => (
                <div key={i} className={'source-row ' + row.kind}>
                  <span>{row.old}</span>
                  <span>{row.next}</span>
                  <i>{row.kind === 'added' ? '+' : row.kind === 'removed' ? '−' : ''}</i>
                  <code>{highlight(row.text, language)}</code>
                </div>
              ))}
            </div>
          ) : (
            <>
              <b>修改前</b>
              <pre>{x.Before}</pre>
              <b>修改后</b>
              <pre>{x.After}</pre>
            </>
          )}
        </div>
      )}
    </section>
  )
  return wide ? (
    <Dialog custom title="文件变更" close={expand}>
      {body}
    </Dialog>
  ) : (
    body
  )
}
