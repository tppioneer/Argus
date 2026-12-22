import { shortTarget } from '../client/actions.js'
import { Dropdown } from './Dropdown.js'
import { ArrowRight, Files, GitBranch, MousePointerClick, RefreshCw, Send } from 'lucide-react'
import { Check, GitPullRequest, Upload } from 'lucide-react'
import './actions.css'
const methods = [
  { method: 'git push', description: '推送到远端分支', Icon: Upload },
  { method: 'git mr', description: '发起企业 PR', Icon: GitPullRequest },
] as const

type Method = (typeof methods)[number]['method']
export function DeliveryMethods({
  method,
  choose,
}: {
  method: Method
  choose: (m: Method) => void
}) {
  return (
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
  )
}

export function DeliveryFields({
  branch,
  method,
  target,
  sync,
  options,
  select,
  setSync,
  busy,
  count,
  error,
  prompt,
  load,
  live = false,
}: {
  branch: string
  method: Method
  target: string
  sync: boolean
  options: { value: string; label: string; icon?: React.ReactNode }[]
  select: (v: string) => void
  setSync: (v: boolean) => void
  busy: boolean
  count: number
  error: string
  prompt: string
  load?: () => void
  live?: boolean
}) {
  return (
    <>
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
            label={live ? 'Git 目标分支' : '目标分支'}
            heading={live ? '本地与 origin 跟踪分支' : '模拟远端分支'}
            options={options}
            prefix={method === 'git push' ? <span>origin/</span> : undefined}
            value={target}
            busy={busy}
            select={(name) => select(shortTarget(name))}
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
                target +
                '，再对当前分支执行 rebase'}
          </small>
        </span>
        <input type="checkbox" checked={sync} onChange={(e) => setSync(e.target.checked)} />
      </label>
      <details
        key={live ? JSON.stringify([method, target, sync]) : undefined}
        onToggle={(e) => {
          if (e.currentTarget.open) {
            load?.()
            e.currentTarget.scrollIntoView({ block: 'nearest' })
          }
        }}
      >
        <summary>
          <Files size={17} />
          <span>
            <strong>工作区有 {count} 个文件改动</strong>
            <small>由当前 Agent 预检并生成提交说明</small>
          </span>
          <Send size={15} />
          预览提示词
        </summary>
        <p className="prompt-text" aria-live="polite">
          {error || prompt}
        </p>
      </details>
      <div className="submit-hint">
        <MousePointerClick size={17} />
        <span>
          下次单击「提交代码」按此配置直接发送到当前会话。
          <br />
          <kbd>Ctrl</kbd> + 鼠标左键　重新配置
        </span>
      </div>
    </>
  )
}
