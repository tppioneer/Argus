import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronsUpDown,
  CircleAlert,
  Files,
  RefreshCw,
  GitBranch,
  GitPullRequest,
  MessageSquareText,
  MousePointerClick,
  Send,
  Upload,
  X,
} from 'lucide-react'
import { Button, Toggle } from '../../../components/ui'
import type { Project } from '../store'
import { branchError, publishPrompt, type PublishSettings } from './publish'
import './publish.css'

type Method = PublishSettings['method']
type Props = {
  changeCount: number
  source: string
  project: Project
  agent: string
  saved?: PublishSettings
  blocked: string
  workspaceChanged: boolean
  dismiss: () => void
  save: (settings: PublishSettings, send: boolean) => void
}

const modes = [
  { method: 'push', icon: Upload, description: '推送到远端分支' },
  { method: 'mr', icon: GitPullRequest, description: '发起企业 PR' },
] as const

function TargetBranch({
  source,
  settings,
  change,
  error,
}: {
  source: string
  settings: PublishSettings
  change: (target: string) => void
  error: string
}) {
  const { method, target } = settings
  const input = useRef<HTMLInputElement>(null)
  const [index, highlight] = useState(-1)
  const choices = [...new Set([source, 'develop', 'main', 'release/2.4'])].filter(
    (b) => method === 'push' || b !== source,
  )
  const opened = index >= 0
  function select(value: string) {
    change(value)
    highlight(-1)
    input.current?.focus()
  }
  const toggle = () => {
    input.current?.focus()
    highlight(opened ? -1 : Math.max(0, choices.indexOf(target)))
  }
  return (
    <div
      className="qa-branch-field"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) highlight(-1)
      }}
    >
      <label htmlFor="qa-destination">目标分支</label>
      <div className={'qa-branch-edit' + (error ? ' qa-invalid' : '')}>
        {method === 'push' && <span>origin/</span>}
        <input
          ref={input}
          id="qa-destination"
          aria-label="目标分支"
          role="combobox"
          aria-expanded={opened}
          aria-invalid={!!error}
          aria-controls={opened ? 'qa-suggestions' : undefined}
          aria-activedescendant={opened ? 'qa-branch-' + index : undefined}
          spellCheck={false}
          autoComplete="off"
          placeholder="选择或输入分支名"
          value={target}
          onChange={(e) => {
            change(e.target.value)
            highlight(-1)
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault()
              const step = e.key === 'ArrowDown' ? 1 : -1
              highlight(
                opened
                  ? (index + step + choices.length) % choices.length
                  : step === 1
                    ? 0
                    : choices.length - 1,
              )
            } else if (opened && e.key === 'Enter') {
              e.preventDefault()
              select(choices[index])
            } else if (opened && e.key === 'Escape') {
              e.preventDefault()
              e.stopPropagation()
              highlight(-1)
            }
          }}
        />
        <button type="button" aria-label="选择目标分支" aria-expanded={opened} onClick={toggle}>
          <ChevronsUpDown />
        </button>
      </div>
      {opened && (
        <div id="qa-suggestions" className="qa-suggestions" role="listbox" aria-label="示例分支">
          {choices.map((value, i) => (
            <button
              type="button"
              role="option"
              id={'qa-branch-' + i}
              key={value}
              aria-selected={target === value}
              className={index === i ? 'qa-highlight' : ''}
              tabIndex={-1}
              onMouseEnter={() => highlight(i)}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => select(value)}
            >
              <GitBranch />
              {value}
              {value === target && <Check />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export function PublishDialog({
  changeCount,
  project,
  source,
  saved,
  agent,
  blocked,
  workspaceChanged,
  dismiss,
  save,
}: Props) {
  const modal = useRef<HTMLDialogElement>(null)
  const [method, choose] = useState<Method>(saved?.method ?? 'push')
  const [branches, setBranches] = useState({
    push: saved?.method === 'push' ? saved.target : source,
    mr: saved?.method === 'mr' ? saved.target : source === 'develop' ? 'main' : 'develop',
  })
  const [rebase, setRebase] = useState(saved?.rebase ?? false)
  const settings = { method, target: branches[method], rebase }
  const error = branchError(settings.target, method, source)
  const prompt = publishPrompt(settings, source)
  const [preview, expand] = useState(false)
  const previewArea = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const element = modal.current!
    element.showModal()
    return () => element.close()
  }, [])
  useEffect(() => {
    if (preview) previewArea.current?.scrollIntoView({ block: 'nearest' })
  }, [preview])
  return (
    <dialog
      className="au-dialog qa-publish"
      aria-label="提交代码"
      ref={modal}
      onCancel={(e) => {
        e.preventDefault()
        dismiss()
      }}
    >
      <div className="au-dialog-title">
        <strong>提交代码</strong>
        <button type="button" aria-label="关闭" onClick={dismiss}>
          <X />
        </button>
      </div>
      <div className="au-dialog-content">
        <div className="qa-workspace">
          <MessageSquareText />
          {project.name}
          <span />
          发送到当前 {agent} 会话
        </div>
        <div className="qa-methods" aria-label="提交方式" role="group">
          {modes.map(({ method: id, icon: Icon, description }) => (
            <button
              type="button"
              key={id}
              aria-label={'git ' + id}
              aria-pressed={id === method}
              onClick={() => choose(id)}
            >
              <Icon />
              <span>
                <strong>git {id}</strong>
                <small>{description}</small>
              </span>
              {method === id && (
                <i>
                  <Check />
                </i>
              )}
            </button>
          ))}
        </div>
        <div className="qa-branches">
          <div>
            <div>当前分支</div>
            <div className="qa-source-branch">
              <GitBranch />
              <span title={source}>{source}</span>
            </div>
          </div>
          <ArrowRight />
          <TargetBranch
            key={method}
            source={source}
            settings={settings}
            error={error}
            change={(value) => setBranches({ ...branches, [method]: value })}
          />
        </div>
        {error && (
          <p className="qa-form-error" role="alert">
            {error}
          </p>
        )}
        <label className="qa-sync-option">
          <RefreshCw aria-hidden="true" />
          <span>
            <strong>提交前同步目标分支</strong>
            <small>
              {rebase ? '先拉取' : '开启后拉取'}
              {error ? '目标分支' : <b> origin/{settings.target}</b>}，再对当前分支执行 rebase
            </small>
          </span>
          <Toggle label="提交前同步目标分支" checked={rebase} onChange={setRebase} />
        </label>
        <div className="qa-prompt-preview">
          <div className="qa-change-row">
            <Files aria-hidden="true" />
            <div>
              <strong className="qa-change-count">工作区有 {changeCount} 个文件改动</strong>
              <small>由当前 Agent 预检并生成提交说明</small>
            </div>
            <button type="button" aria-expanded={preview} onClick={() => expand(!preview)}>
              <Send />
              预览提示词
              <ChevronDown />
            </button>
          </div>
          {preview && (
            <div className="qa-prompt-text" ref={previewArea}>
              {prompt || error}
            </div>
          )}
        </div>
        <div className="qa-remember">
          <MousePointerClick />
          <div>
            下次单击「{method === 'push' ? '提交并推送' : '提交并创建 MR'}
            」，直接发送提示词到当前会话。
            <div>
              <kbd>Ctrl</kbd> + 鼠标左键<span>重新配置</span>
            </div>
          </div>
        </div>
        {blocked && (
          <div className="qa-publish-blocked" role="status">
            <CircleAlert />
            {blocked}
          </div>
        )}
      </div>
      <div className="au-dialog-actions">
        <Button
          variant="quiet"
          disabled={!!error || workspaceChanged}
          onClick={() => save(settings, false)}
        >
          仅保存配置
        </Button>
        <Button variant="secondary" onClick={dismiss}>
          取消
        </Button>
        <Button disabled={!!blocked || !prompt} onClick={() => save(settings, true)}>
          保存并发送
        </Button>
      </div>
    </dialog>
  )
}
