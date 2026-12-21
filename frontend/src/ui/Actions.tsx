import { useState, useRef } from 'react'
import {
  ArrowRight,
  ArrowRightLeft,
  Check,
  Files,
  Globe2,
  FileText,
  GitBranch,
  GitPullRequest,
  GitCommitHorizontal,
  MousePointerClick,
  RefreshCw,
  Send,
  Upload,
  Zap,
} from 'lucide-react'
import { Dialog } from './Controls.js'
import { Dropdown } from './Dropdown.js'
import type { Navigation } from './useNavigation.js'
import type { CommitPlan, Session } from '../contracts/argus.js'
import {
  actionKey,
  changedFiles,
  defaults,
  destination,
  planError,
  shortTarget,
  submission,
} from '../client/actions.js'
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
              <strong>
                {k === 'web' ? <Globe2 size={16} /> : <FileText size={16} />}
                {label}
                <small>{k === 'web' ? 'HTTP / HTTPS' : '.md'}</small>
              </strong>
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
        <small>仅在 Argus 中生效。模拟模式不会启动应用或修改 Windows 默认设置。</small>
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

const methods = [
  { method: 'git push', description: '推送到远端分支', Icon: Upload },
  { method: 'git mr', description: '发起企业 PR', Icon: GitPullRequest },
] as const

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
        <div className="method">
          {methods.map(({ method: name, description, Icon }) => (
            <button
              key={name}
              aria-label={name}
              aria-pressed={method === name}
              onClick={() => choose(name)}
            >
              <Icon size={19} />
              <span>
                <strong>{name}</strong>
                <small>{description}</small>
              </span>
              {method === name && <Check size={16} />}
            </button>
          ))}
        </div>
        <div className="target">
          <div>
            <b>当前分支</b>
            <span title={branch}>
              <GitBranch size={15} />
              <span>{branch}</span>
            </span>
          </div>
          <ArrowRight size={16} />
          <div>
            <b>目标分支</b>
            <Dropdown
              key={method}
              editable
              label="目标分支"
              heading="模拟远端分支"
              options={options}
              prefix={method === 'git push' ? <span>origin/</span> : undefined}
              value={plan.branch}
              busy={nav.busy}
              select={(name) => update({ ...targets, [method]: shortTarget(name) })}
            />
          </div>
        </div>
        {error && <p role="alert">{error}</p>}
        <label className="sync-row">
          <RefreshCw size={18} />
          <span>
            <strong>提交前同步目标分支</strong>
            <small>
              {error
                ? '请先选择目标分支'
                : (sync ? '先获取' : '开启后获取') +
                  ' origin/' +
                  plan.branch +
                  '，再对当前分支执行 rebase'}
            </small>
          </span>
          <input type="checkbox" checked={sync} onChange={(e) => setSync(e.target.checked)} />
        </label>
        <details
          onToggle={(e) => {
            if (e.currentTarget.open) e.currentTarget.scrollIntoView({ block: 'nearest' })
          }}
        >
          <summary>
            <Files size={17} />
            <span>
              <strong>工作区有 {changedFiles(nav.state, session)} 个文件改动</strong>
              <small>由当前 Agent 预检并生成提交说明</small>
            </span>
            <Send size={15} />
            预览提示词
          </summary>
          <p className="prompt-text">{error || submission(plan, branch)}</p>
        </details>
        <div className="submit-hint">
          <MousePointerClick size={17} />
          <span>
            下次单击「提交代码」按此配置直接发送到当前会话。
            <br />
            <kbd>Ctrl</kbd> + 鼠标左键　重新配置
          </span>
        </div>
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
