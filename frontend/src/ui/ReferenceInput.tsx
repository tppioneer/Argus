import { useState, useEffect, useLayoutEffect, useRef, useId, type ComponentProps } from 'react'
import { DraftInput } from './ComposerDraft.js'
import { PredictionHint } from './PredictionHint.js'
import { useComposerPrediction } from './useComposerPrediction.js'
import { references, type ToolReference, type InputScope } from '../client/extensions.js'
import {
  Wrench,
  X,
  ArrowUp,
  ArrowDown,
  CornerDownLeft,
  FolderOpen,
  Folder,
  FileCode2,
  Braces,
  FileText,
  Sparkles,
  GitCompare,
  Minimize2,
  Target,
  Box,
  SquareTerminal,
  ChevronRight,
  ScanSearch,
  GitBranch,
  PanelsTopLeft,
  TestTube2,
} from 'lucide-react'
import { Dialog } from './Controls.js'
import { AgentIcon } from './Agent.js'
import { useDirectory } from '../client/directory.js'
import './references.css'

type Props = ComponentProps<typeof DraftInput> & {
  predictionTurn?: string | null
  allowPrediction?: boolean
  scope: InputScope
  enabled: boolean
  selected: ToolReference[]
  onSelection: () => void
}
const local = (Name: string, Description: string): ToolReference => ({
  Name,
  Description,
  Kind: 'local',
  ID: 'local-' + Name,
  Agent: '',
  Stamp: '',
  Path: '',
  Scope: '',
})
const files = local('files', '引用项目文件或目录')
const skills = local('skills', '查找已安装的技能')
const model = local('model', '选择会话模型')
const isPath = (r: ToolReference) => r.Kind === 'mention' || r.Kind === 'directory'
function label(r: ToolReference) {
  if (isPath(r)) return r.Name.split('/').pop()
  return (r.Kind === 'skill' ? '$' : '/') + r.Name
}
function icon(r: ToolReference) {
  if (r.Kind === 'skill') {
    if (r.Name.includes('review')) return ScanSearch
    if (r.Name.includes('design')) return PanelsTopLeft
    if (r.Name.includes('test')) return TestTube2
    if (r.Name.includes('git')) return GitBranch
    return Sparkles
  }
  if (r.Kind === 'directory') return Folder
  if (r.Kind === 'mention') return r.Name.endsWith('.ts') ? Braces : FileCode2
  switch (r.Name) {
    case 'review':
      return GitCompare
    case 'compact':
      return Minimize2
    case 'init':
      return FileText
    case 'goal':
      return Target
    case 'files':
      return FolderOpen
    case 'model':
      return Box
    case 'skills':
      return Sparkles
    default:
      return SquareTerminal
  }
}
function options(
  rows: ToolReference[],
  trigger: string,
  q: string,
  canModel: boolean,
  agent: string,
) {
  if (trigger !== '/') return rows
  const builtin = rows.filter((r) => r.Kind === 'command' && r.Scope !== '自定义')
  const commands = rows.filter((r) => r.Scope === '自定义')
  const found = rows.filter((r) => r.Kind === 'skill')
  const shortcuts = [
    ...(canModel ? [model] : []),
    files,
    ...(!found.length && agent !== 'agy' ? [skills] : []),
  ].filter(
    (r) =>
      (r.Name + r.Description).includes(q.toLowerCase()) && !rows.some((c) => c.Name === r.Name),
  )
  return [
    ...builtin,
    ...shortcuts.slice(
      0,
      q || agent === 'dsh' || agent === 'agy' ? 3 : Math.max(0, 3 - builtin.length),
    ),
    ...commands,
    ...found.slice(0, q ? 12 : 2),
  ]
}
const category = (r: ToolReference) =>
  r.Kind === 'skill' ? '技能' : r.Scope === '自定义' ? '项目命令' : ''
export function ReferenceInput({
  scope,
  enabled,
  selected,
  onSelection,
  predictionTurn,
  allowPrediction,
  ...props
}: Props) {
  const { labels: programNames } = useDirectory()
  const { Session: session, Agent: agent } = scope
  const [choices, show] = useState<ToolReference[]>([])
  const [active, select] = useState(0)
  const [trigger, open] = useState('')
  const [hint, report] = useState('')
  const [notice, note] = useState('')
  const [status, view] = useState<{ Name: string; Count: number; State: string }[]>()
  const timer = useRef(0),
    generation = useRef(0)
  const range = useRef({ text: '', start: 0, end: 0, query: '' })
  const listId = useId()
  const prediction = useComposerPrediction(
    session,
    predictionTurn,
    !!allowPrediction && enabled && !props.readOnly && !selected.length && !trigger && !status,
    props.draft,
  )
  const el = () => props.input?.current
  function clear() {
    generation.current++
    clearTimeout(timer.current)
    show([])
    select(0)
    report('')
    open('')
  }
  useEffect(
    () => () => {
      clearTimeout(timer.current)
      generation.current++
    },
    [],
  )
  useLayoutEffect(() => {
    const old = selected.find((r) => r.Agent && r.Agent !== agent)?.Agent
    const keep = selected.filter((r) => !r.Agent || r.Agent === agent)
    if (keep.length !== selected.length) {
      selected.splice(0, selected.length, ...keep)
      onSelection()
      note(
        `草稿已保留，未确认可用的 ${programNames[old ?? ''] || '原 Agent'} 指令或技能已从本次输入移除。`,
      )
    }
  }, [agent, selected])
  useLayoutEffect(() => {
    clear()
  }, [scope.Program, enabled])
  function modelPicker() {
    return el()
      ?.closest('.composer')
      ?.querySelector<HTMLButtonElement>('.fixed-agent button[aria-label="分配模型"]')
  }
  function search(input: HTMLTextAreaElement) {
    clear()
    note('')
    if (!enabled || input.readOnly || input.selectionStart !== input.selectionEnd) return
    const end = input.selectionStart,
      text = input.value
    const prefix = text.slice(0, end)
    const match =
      prefix.match(/(?:^|\s|[\p{Script=Han}，。；：])(@)([^\r\n$@]{0,140}\/[^\s$@]{0,160})$/u) ??
      prefix.match(/(?:^|\s|[\p{Script=Han}，。；：])([$@/])([^\s$@]{0,160})$/u)
    if (!match) return
    const [, t = '', q = ''] = match,
      start = end - q.length - 1
    if (t === '/' && text.slice(0, start).trim()) return
    range.current = { text, start, end, query: q }
    open(t)
    report('正在读取候选…')
    const version = generation.current
    timer.current = window.setTimeout(async () => {
      let rows: ToolReference[] = []
      let failed = false
      try {
        rows = (await references.list(scope, t, q)) ?? []
      } catch {
        failed = true
      }
      if (version !== generation.current || el() !== input || input.value !== text) return
      const list = options(rows, t, q, !!modelPicker(), agent).filter(
        (r) => !selected.some((x) => x.ID === r.ID),
      )
      show(list)
      const onlyLocal = list.every((r) => r.Kind === 'local')
      report(
        failed
          ? '暂时无法核对原端目录'
          : agent === 'agy' && t !== '@' && onlyLocal
            ? '尚未确认原生指令和技能，仅显示 Argus 快捷操作。'
            : !list.length
              ? '没有匹配的候选'
              : t === '$' && (agent === 'zcode' || (agent === 'opencode-acp' && !session))
                ? '已从本机发现，实际调用以原端为准'
                : agent === 'opencode-acp' && !session && t === '/'
                  ? '会话连接后显示原生指令'
                  : '',
      )
    }, 110)
  }
  function remove(index: number) {
    selected.splice(index, 1)
    onSelection()
    clear()
    el()?.focus()
  }
  function insert(r: ToolReference) {
    const input = el(),
      at = range.current
    if (!input || input.value !== at.text || input.readOnly) {
      clear()
      return
    }
    let replacement = ''
    if (r.Kind === 'local') replacement = r.Name === 'files' ? '@' : r.Name === 'skills' ? '$' : ''
    else if (r.Kind === 'directory') replacement = '@' + r.Name + '/'
    else {
      if (selected.length >= 12) {
        report('本次最多选择 12 项')
        return
      }
      if (
        !isPath(r) &&
        selected.some(
          (x) => !isPath(x) && (agent !== 'codex' || x.Kind === 'command' || r.Kind === 'command'),
        )
      ) {
        report('请先移除已选指令或技能')
        return
      }
      selected.push(r)
      onSelection()
    }
    props.draft.set(at.text.slice(0, at.start) + replacement + at.text.slice(at.end))
    clear()
    requestAnimationFrame(() => {
      if (el() !== input) return
      if (r.Kind === 'local' && r.Name === 'model') {
        modelPicker()?.click()
        return
      }
      input.focus()
      input.setSelectionRange(at.start + replacement.length, at.start + replacement.length)
      if (replacement) search(input)
    })
  }
  // Clicking send with the picker open has the same semantics as Enter.
  useEffect(() => {
    const host = el()?.closest<HTMLElement>('.composer')
    if (!trigger || !host) return
    const accept = (e: MouseEvent) => {
      if (!(e.target instanceof Element && e.target.closest('.send,.add-next'))) return
      e.preventDefault()
      e.stopPropagation()
      if (e.type === 'click' && choices[active]) insert(choices[active]!)
    }
    host.addEventListener('mousedown', accept, true)
    host.addEventListener('click', accept, true)
    return () => {
      host.removeEventListener('mousedown', accept, true)
      host.removeEventListener('click', accept, true)
    }
  }, [trigger, choices, active])
  const title =
    trigger === '@'
      ? '引用文件'
      : trigger === '$'
        ? '可用技能'
        : choices.some((x) => x.Kind === 'command') && agent !== 'codex'
          ? '原生指令'
          : '快捷操作'
  return (
    <>
      {enabled && session && (
        <button
          className="native-status"
          aria-label="会话工具"
          title="会话工具"
          onClick={() =>
            void references
              .status(session)
              .then(view)
              .catch(() => view([]))
          }
        >
          <Wrench size={14} />
        </button>
      )}
      {status && (
        <Dialog title="会话工具" close={() => view(undefined)}>
          {!status.length && <p>当前连接未报告工具状态。可在设置 → 工具与技能中核对原端清单。</p>}
          {status.map((x, i) => (
            <p key={i}>
              {x.Name} · {x.State || '未报告'} · {x.Count} 个工具
            </p>
          ))}
          <small>最近一次连接核对 · 用 / 查找操作，$ 选择技能，@ 引用工作区路径。</small>
        </Dialog>
      )}
      {notice && !trigger && (
        <section className="input-note" role="status">
          {notice}
        </section>
      )}
      {!!selected.length && (
        <section className="reference-chips">
          {selected.map((r, n) => {
            const Icon = icon(r)
            return (
              <button
                type="button"
                key={r.ID}
                title={(r.Path || r.Name) + ' · 移除'}
                disabled={props.readOnly}
                data-kind={r.Kind}
                onClick={() => remove(n)}
              >
                <Icon size={14} />
                <span>{label(r)}</span>
                <X size={13} />
              </button>
            )
          })}
        </section>
      )}
      {trigger && (
        <section
          className="reference-options"
          aria-label="原生候选"
          data-key={trigger}
          onMouseDown={(e) => e.preventDefault()}
        >
          <div className="input-title">
            {title}
            <span>
              {trigger === '@' ? (
                <>
                  <FolderOpen size={15} />
                  {el()?.closest('main')?.querySelector('.live-path')?.textContent || '工作区'}
                </>
              ) : (
                <>
                  <AgentIcon id={agent} size={15} />
                  {programNames[agent] || agent}
                </>
              )}
            </span>
          </div>
          <div className="input-items" id={listId} role="listbox" aria-label={title}>
            {choices.map((r, n) => {
              const Icon = icon(r),
                name = label(r) ?? '',
                desc = isPath(r) ? r.Name.slice(0, -name.length) || '项目根目录' : r.Description
              const q = range.current.query,
                at = isPath(r) && q ? name.toLowerCase().indexOf(q.toLowerCase()) : -1
              const group = category(r)
              return (
                <div key={r.ID}>
                  {n > 0 && group && group !== category(choices[n - 1]!) && (
                    <div className="input-group">{group}</div>
                  )}
                  <button
                    id={listId + n}
                    role="option"
                    aria-selected={n === active}
                    data-kind={r.Kind}
                    type="button"
                    tabIndex={-1}
                    title={isPath(r) ? r.Name : r.Description}
                    onClick={() => insert(r)}
                    onPointerMove={() => select(n)}
                  >
                    <span className="input-symbol">
                      <Icon size={17} />
                    </span>
                    <span className="input-word">
                      {at < 0 ? (
                        name
                      ) : (
                        <>
                          {name.slice(0, at)}
                          <mark>{name.slice(at, at + q.length)}</mark>
                          {name.slice(at + q.length)}
                        </>
                      )}
                    </span>
                    <span className="input-desc">{desc}</span>
                    <span className="input-source">{r.Kind === 'skill' ? r.Scope : ''}</span>
                    {r.Kind === 'directory' ? (
                      <ChevronRight size={15} />
                    ) : (
                      <CornerDownLeft className="input-return" size={15} />
                    )}
                  </button>
                </div>
              )
            })}
            {hint && (
              <div role="status" className="input-hint">
                {hint}
              </div>
            )}
          </div>
          <div className="input-keys">
            <kbd>
              <ArrowUp size={12} />
            </kbd>
            <kbd>
              <ArrowDown size={12} />
            </kbd>
            选择<kbd>Enter</kbd>
            {trigger === '@' ? '引用' : '选中'}
            <kbd>Esc</kbd>关闭
            <span>{trigger === '@' ? '仅引用路径' : trigger === '$' ? '技能随消息发送' : ''}</span>
          </div>
        </section>
      )}
      {(prediction.loading || prediction.text) && <PredictionHint loading={prediction.loading} />}
      <DraftInput
        {...props}
        placeholder={prediction.text || props.placeholder}
        aria-description={
          prediction.text ? prediction.text + '　按 Tab 采纳，按 Esc 忽略。' : undefined
        }
        aria-keyshortcuts={prediction.text ? 'Tab Escape' : undefined}
        aria-controls={trigger ? listId : undefined}
        aria-activedescendant={choices[active] ? listId + active : undefined}
        onInput={(e) => {
          if (!(e.nativeEvent as InputEvent).isComposing) search(e.currentTarget)
        }}
        onCompositionStart={() => {
          prediction.compositionStart()
          clear()
        }}
        onCompositionEnd={(e) => {
          prediction.compositionEnd()
          search(e.currentTarget)
        }}
        onBlur={clear}
        onClick={(e) => search(e.currentTarget)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing || e.keyCode === 229) return
          if (
            trigger &&
            ['ArrowUp', 'ArrowDown', 'Enter', 'Escape', 'Tab'].includes(e.key) &&
            !e.shiftKey
          ) {
            e.preventDefault()
            e.stopPropagation()
            if (e.key === 'Escape') clear()
            else if (!choices.length) return
            else if (e.key === 'Enter' || e.key === 'Tab') {
              if (!e.repeat) insert(choices[active]!)
            } else {
              const n =
                (active + (e.key === 'ArrowDown' ? 1 : -1) + choices.length) % choices.length
              select(n)
              document.getElementById(listId + n)?.scrollIntoView({ block: 'nearest' })
            }
            return
          }
          if (prediction.keyDown(e)) return
          if (!e.currentTarget.value && e.key === 'Backspace' && selected.length && !e.repeat) {
            remove(selected.length - 1)
            return
          }
          if (['ArrowLeft', 'ArrowRight', 'Home', 'End', 'Enter', 'Escape'].includes(e.key)) clear()
          props.onKeyDown?.(e)
        }}
      />
    </>
  )
}
