import { DeliveryFields, DeliveryMethods } from './DeliveryMethods.js'
import { useState, useRef } from 'react'
import { ArrowRightLeft, GitBranch, GitCommitHorizontal, Zap } from 'lucide-react'
import { Dialog } from './Controls.js'
import type { Navigation } from './useNavigation.js'
import type { CommitPlan, Session } from '../contracts/argus.js'
import {
  actionKey,
  changedFiles,
  destination,
  planError,
  shortTarget,
  submission,
} from '../client/actions.js'
import { agentName } from '../client/agents.js'
import './actions.css'

export function Wheel({
  nav,
  session,
  transfer,
}: {
  nav: Navigation
  session: Session
  transfer: () => void
}) {
  const [open, toggle] = useState(false)
  const [form, configure] = useState(false)
  const base = useRef<HTMLButtonElement>(null)
  const branch = session.workspace?.branch ?? nav.project!.branch
  const saved = nav.state.submissions?.[actionKey(session, branch)]
  const busy =
    nav.disabled ||
    !nav.online ||
    !!session.assignment ||
    session.status === 'running' ||
    !!session.pending ||
    !!session.queue?.length
  function edit() {
    if (busy) return
    toggle(false)
    configure(true)
  }
  function close() {
    toggle(false)
    configure(false)
    requestAnimationFrame(() => base.current?.focus({ preventScroll: true }))
  }
  const useSaved = saved && !planError(saved, branch)
  return (
    <>
      <div
        className={'quick-wheel ' + (open ? 'expanded' : '')}
        onMouseEnter={() => !form && toggle(true)}
        onMouseLeave={() => toggle(false)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault()
            close()
          }
        }}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) toggle(false)
        }}
      >
        <button
          ref={base}
          className="wheel-hub"
          aria-label="会话操作"
          aria-expanded={open}
          title="Ctrl + 鼠标左键重新配置提交"
          onClick={(e) => (e.ctrlKey ? edit() : toggle(true))}
        >
          <Zap size={17} />
        </button>
        {open && (
          <div className="wheel-disc">
            <button
              aria-label="切换 Agent"
              title={nav.state.openCode ? '切换 Agent' : '请先在设置中接入 OpenCode'}
              disabled={nav.disabled || !nav.state.openCode}
              onClick={() => {
                toggle(false)
                transfer()
              }}
            >
              <ArrowRightLeft size={17} />
              切换 Agent
            </button>
            <button
              aria-label="提交代码"
              title="Ctrl + 鼠标左键重新配置"
              disabled={busy}
              onClick={(e) => {
                if (!useSaved || e.ctrlKey || session.planPausedUntil) return edit()
                toggle(false)
                nav.commit()
              }}
            >
              <GitCommitHorizontal size={18} />
              提交代码
            </button>
          </div>
        )}
        {open && (
          <div className="submit-tip">
            <strong>提交代码</strong>
            <span>
              {session.planPausedUntil
                ? '额度暂停 · 仅可保存配置'
                : busy
                  ? '当前轮次结束后可提交'
                  : useSaved
                    ? saved.method + ' → ' + destination(saved) + (saved.sync ? ' · rebase' : '')
                    : '单击选择 git push 或 git mr'}
            </span>
            <span>
              <kbd>Ctrl</kbd> + 鼠标左键　重新配置
            </span>
          </div>
        )}
      </div>
      {form && (
        <SubmitDialog
          key={branch}
          nav={nav}
          session={session}
          branch={branch}
          saved={saved}
          busy={busy}
          close={close}
        />
      )}
    </>
  )
}

function SubmitDialog({
  nav,
  session,
  branch,
  saved,
  busy,
  close,
}: {
  nav: Navigation
  session: Session
  branch: string
  saved?: CommitPlan
  busy: boolean
  close: () => void
}) {
  const [method, choose] = useState<CommitPlan['method']>(saved?.method ?? 'git push')
  const [targets, update] = useState({
    'git push': saved?.method === 'git push' ? shortTarget(saved.branch) : branch,
    'git mr':
      saved?.method === 'git mr'
        ? shortTarget(saved.branch)
        : branch === 'develop'
          ? 'main'
          : 'develop',
  })
  const [sync, setSync] = useState(saved?.sync ?? false)
  const plan = { method, branch: targets[method], sync }
  const error = planError(plan, branch)
  const options = [...new Set([branch, 'develop', 'main', 'release/2.4'])]
    .filter((name) => method === 'git push' || name !== branch)
    .map((value) => ({ value, label: value, icon: <GitBranch size={14} /> }))
  return (
    <Dialog title="提交代码" close={close} busy={nav.busy}>
      <div className="submit-plan">
        <p>
          {nav.project?.name}　·　发送到当前 {agentName(session.agentId)} 会话
        </p>
        <DeliveryMethods method={method} choose={choose} />
        <DeliveryFields
          branch={branch}
          method={method}
          target={plan.branch}
          sync={sync}
          options={options}
          select={(value) => update({ ...targets, [method]: value })}
          setSync={setSync}
          busy={nav.busy}
          count={changedFiles(nav.state, session)}
          error={error || ''}
          prompt={error || submission(plan, branch)}
        />
        <p className="submit-state">
          {session.planPausedUntil
            ? '套餐额度已用尽，可先保存配置，恢复后再发送。'
            : '仅模拟发送提示词，不执行 Git。'}
        </p>
        {nav.error && <p role="alert">{nav.error}</p>}
      </div>
      <footer>
        <button disabled={busy || !!error} onClick={() => nav.commit(plan, close, true)}>
          仅保存配置
        </button>
        <button disabled={nav.busy} onClick={close}>
          取消
        </button>
        <button
          className="primary"
          disabled={busy || !!error || !!session.planPausedUntil}
          onClick={() => nav.commit(plan, close)}
        >
          保存并发送
        </button>
      </footer>
    </Dialog>
  )
}
