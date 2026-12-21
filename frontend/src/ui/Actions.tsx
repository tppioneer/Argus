import { useState, useRef } from 'react'
import { ArrowRightLeft, GitBranch, GitPullRequest, GitCommitHorizontal, Zap } from 'lucide-react'
import { Dialog } from './Controls.js'
import { Dropdown } from './Dropdown.js'
import type { Navigation } from './useNavigation.js'
import type { CommitPlan, Session } from '../contracts/argus.js'
import { actionKey, defaults, submission } from '../client/actions.js'
import { agentName } from '../client/agents.js'
import './actions.css'

export function OpenPreferences({ nav }: { nav: Navigation }) {
  const [apps, change] = useState(nav.state.openWith ?? defaults)
  return (
    <Dialog title="默认打开方式" close={nav.close} busy={nav.busy}>
      <div className="opener-settings">
        {(['web', 'md'] as const).map((k) => {
          const label = k === 'web' ? '网页链接' : 'Markdown 文档'
          const options =
            k === 'web'
              ? ['系统默认', 'Google Chrome', 'Microsoft Edge']
              : ['系统默认', 'Visual Studio Code', '记事本']
          return (
            <div key={k}>
              <strong>{label}</strong>
              <Dropdown
                label={label}
                heading="选择默认工具"
                busy={nav.disabled}
                value={apps[k]}
                options={options.map((value) => ({ value, label: value }))}
                select={(value) => change({ ...apps, [k]: value })}
              />
            </div>
          )
        })}
        <small>仅演示选定的外部程序，不启动应用。</small>
      </div>
      <footer>
        <button onClick={nav.close}>取消</button>
        <button className="primary" disabled={nav.disabled} onClick={() => nav.openWith(apps)}>
          保存打开方式
        </button>
      </footer>
    </Dialog>
  )
}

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
  const [plan, set] = useState<CommitPlan>(
    saved ?? { method: 'git push', branch: 'origin/main', sync: false },
  )
  const busy =
    nav.disabled ||
    !!session.planPausedUntil ||
    session.status === 'running' ||
    !!session.pending ||
    !!session.queue?.length
  const valid =
    /^([A-Za-z0-9_][A-Za-z0-9_.-]*)(\/[A-Za-z0-9_][A-Za-z0-9_.-]*)*$/.test(plan.branch) &&
    !plan.branch.includes('..')
  function close() {
    toggle(false)
    configure(false)
    requestAnimationFrame(() => base.current?.focus({ preventScroll: true }))
  }
  return (
    <>
      <div
        className={'quick-wheel ' + (open ? 'expanded' : '')}
        onMouseEnter={() => toggle(true)}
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
          onClick={() => toggle(true)}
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
                toggle(false)
                if (!saved || e.ctrlKey) {
                  set(saved ?? { method: 'git push', branch: 'origin/main', sync: false })
                  configure(true)
                } else nav.commit()
              }}
            >
              <GitCommitHorizontal size={18} />
              提交代码
            </button>
          </div>
        )}
        {open && (
          <small>
            {session.planPausedUntil
              ? nav.state.openCode
                ? '可切换 Agent 继续'
                : '请先在设置中接入 OpenCode'
              : busy
                ? '当前轮次结束后可提交'
                : 'Ctrl + 左键重新配置'}
          </small>
        )}
      </div>
      {form && (
        <Dialog title="提交代码" close={close} busy={nav.busy}>
          <div className="submit-plan">
            <p>
              {nav.project?.name} · 发送到当前 {agentName(session.agentId)} 会话
            </p>
            <div className="method">
              {(['git push', 'git mr'] as const).map((method) => (
                <button
                  key={method}
                  aria-pressed={plan.method === method}
                  onClick={() => set({ ...plan, method })}
                >
                  <GitPullRequest size={17} />
                  {method}
                </button>
              ))}
            </div>
            <div className="target">
              <span>
                <b>当前分支</b>
                <GitBranch size={15} />
                {branch}
              </span>
              <label>
                <b>目标分支</b>
                <input
                  aria-label="目标分支"
                  value={plan.branch}
                  onChange={(e) => set({ ...plan, branch: e.target.value })}
                />
              </label>
            </div>
            {!valid && <small>请输入分支名，例如 origin/main。</small>}
            <label>
              <input
                type="checkbox"
                checked={plan.sync}
                onChange={(e) => set({ ...plan, sync: e.target.checked })}
              />
              提交前同步目标分支并 rebase
            </label>
            <details>
              <summary>工作区有 {session.changes.length} 个文件改动 · 预览提示词</summary>
              <p>{submission(plan, branch)}</p>
            </details>
            <p className="submit-hint">
              下次点击按当前配置直接发送。Ctrl + 鼠标左键可重新配置。仅模拟发送提示词，不执行 Git。
            </p>
            {nav.error && <p role="alert">{nav.error}</p>}
          </div>
          <footer>
            <button onClick={close}>取消</button>
            <button
              className="primary"
              disabled={busy || !valid}
              onClick={() => nav.commit(plan, close)}
            >
              保存并发送
            </button>
          </footer>
        </Dialog>
      )}
    </>
  )
}
