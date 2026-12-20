import type { ExampleCard } from './botPreferences'
import { useEffect, useRef, useState } from 'react'
import {
  type LucideIcon,
  FileText,
  ArrowUpRight,
  Bug,
  CircleDot,
  Eye,
  EyeOff,
  GitPullRequest,
  GripVertical,
  Inbox,
  ListFilter,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import { Dialog } from './TaskTypes'

type ExampleProps = {
  cards: ExampleCard[]
  choose: (text: string) => void
  save: (cards: ExampleCard[]) => void
}
type EditProps = {
  item: ExampleCard
  exists: boolean
  apply: (item: ExampleCard) => void
  close: () => void
  remove: () => void
}
const symbols: Record<string, [LucideIcon, string]> = {
  doc: [FileText, '文档'],
  dts: [Bug, '问题单'],
  mr: [GitPullRequest, '代码检视'],
  query: [ListFilter, '查询'],
  inbox: [Inbox, '待办'],
  issue: [CircleDot, 'Issue'],
  spark: [Sparkles, '灵感'],
}
function CardIcon({ type, size = 17 }: { type: string; size?: number }) {
  const [Icon] = symbols[type] || symbols.spark
  return (
    <span className={'be-symbol be-' + type}>
      <Icon size={size} />
    </span>
  )
}

export function EditExample({ item, exists, apply, close, remove }: EditProps) {
  const [draft, edit] = useState(item)
  const [confirm, ask] = useState(false)
  const patch = (d: Partial<ExampleCard>) => edit((c) => ({ ...c, ...d }))
  const disabled = !draft.title.trim() || !draft.text.trim()
  return (
    <Dialog kind="be-dialog" close={close}>
      <header>
        <h2>{exists ? '编辑示例' : '新增示例'}</h2>
        <button aria-label="关闭" onClick={close}>
          <X size={17} />
        </button>
      </header>
      <div className="be-modal-body">
        <div className="be-field">
          <span>卡片图标</span>
          <div className="be-icons">
            {Object.entries(symbols).map(([type, [, name]]) => (
              <button
                key={type}
                title={name}
                aria-label={name + '图标'}
                aria-pressed={draft.icon === type}
                onClick={() => patch({ icon: type })}
              >
                <CardIcon type={type} size={20} />
              </button>
            ))}
          </div>
        </div>
        <label className="be-field">
          <span>示例标题</span>
          <input
            aria-label="示例标题"
            value={draft.title}
            onChange={(e) => patch({ title: e.target.value })}
            placeholder="例如，处理问题单"
          />
        </label>
        <label className="be-field">
          <span>示例内容</span>
          <textarea
            aria-label="示例内容"
            rows={3}
            value={draft.text}
            onChange={(e) => patch({ text: e.target.value })}
            placeholder="点击卡片后填入输入框的内容…"
          />
        </label>
        <div className="be-show">
          <div>
            在首页显示<p>关闭后仍可从输入框的「示例」中选择。</p>
          </div>
          <div className="push" />
          <button
            role="switch"
            aria-label="在首页显示"
            aria-checked={draft.visible}
            className="be-toggle"
            onClick={() => patch({ visible: !draft.visible })}
          >
            <i />
          </button>
        </div>
      </div>
      <footer>
        {confirm ? (
          <>
            <span>要删除这条示例吗？</span>
            <div className="push" />
            <button className="be-cancel" onClick={() => ask(false)}>
              返回
            </button>
            <button className="be-delete" onClick={remove}>
              确认删除
            </button>
          </>
        ) : (
          <>
            {exists && (
              <button className="be-delete" onClick={() => ask(true)}>
                <Trash2 size={15} />
                删除
              </button>
            )}
            <div className="push" />
            <button className="be-cancel" onClick={close}>
              取消
            </button>
            <button
              className="primary"
              disabled={disabled}
              onClick={() =>
                apply({ ...draft, title: draft.title.trim(), text: draft.text.trim() })
              }
            >
              完成
            </button>
          </>
        )}
      </footer>
    </Dialog>
  )
}

export default function BotExamples({ cards, choose, save }: ExampleProps) {
  const [manage, toggle] = useState(false)
  const [editing, edit] = useState<ExampleCard | null>(null)
  const dragged = useRef<number | null>(null)
  const [over, target] = useState<number | null>(null)
  const shown = cards.filter((c) => c.visible)
  const close = () => edit(null)
  const exists = !!editing && cards.some((c) => c.id === editing.id)
  const replace = (c: ExampleCard) => save(cards.map((item) => (item.id === c.id ? c : item)))
  function move(from: number | null, to: number) {
    if (from == null || from === to || to < 0 || to >= cards.length) return
    const ordered = cards.slice()
    ordered.splice(to, 0, ...ordered.splice(from, 1))
    save(ordered)
  }
  function end() {
    target(null)
    dragged.current = null
  }
  useEffect(() => {
    if (!manage || editing) return
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.querySelector('dialog[open]')) toggle(false)
    }
    document.addEventListener('keydown', escape)
    return () => document.removeEventListener('keydown', escape)
  }, [manage, editing])
  return (
    <>
      <div className="bs-example-title be-title">
        {manage ? (
          <>
            <strong>首页示例</strong>
            <small>拖动排序</small>
            <div className="push" />
            <button
              aria-label="新增示例"
              onClick={() =>
                edit({
                  id: 'card-' + Date.now(),
                  title: '',
                  text: '',
                  icon: 'spark',
                  visible: true,
                })
              }
            >
              <Plus size={15} />
              新增示例
            </button>
            <button className="be-done" aria-label="完成编辑" onClick={() => toggle(false)}>
              完成
            </button>
          </>
        ) : (
          <>
            {shown.length ? '试试这样问' : '首页示例'}
            <div className="push" />
            <button aria-label="编辑示例" onClick={() => toggle(true)}>
              <Pencil size={13} />
              编辑示例
            </button>
          </>
        )}
      </div>
      {manage ? (
        <div className="be-list">
          {cards.map((c, i) => (
            <div
              key={c.id}
              data-example={c.id}
              className={
                'be-row' + (over === i ? ' be-over' : '') + (c.visible ? '' : ' be-hidden')
              }
              onDragOver={(e) => {
                if (dragged.current != null) {
                  e.preventDefault()
                  target(i)
                }
              }}
              onDrop={(e) => {
                e.preventDefault()
                move(dragged.current, i)
                end()
              }}
            >
              <button
                className="be-grip"
                draggable
                aria-label={'移动' + c.title}
                title="拖动排序，或用上下方向键移动"
                onDragStart={(e) => {
                  dragged.current = i
                  e.dataTransfer.setData('text/plain', c.id)
                  e.dataTransfer.effectAllowed = 'move'
                  e.dataTransfer.setDragImage(
                    e.currentTarget.closest('.be-row') ?? e.currentTarget,
                    24,
                    22,
                  )
                }}
                onDragEnd={end}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                    e.preventDefault()
                    move(i, i + (e.key === 'ArrowUp' ? -1 : 1))
                  }
                }}
              >
                <GripVertical size={17} />
              </button>
              <button className="be-line" onClick={() => edit(c)}>
                <CardIcon type={c.icon} />
                <b>{c.title}</b>
                <span>{c.text}</span>
              </button>
              {c.visible ? null : <small>已隐藏</small>}
              <button
                className="be-visibility"
                aria-label={c.title + '首页显示'}
                aria-pressed={c.visible}
                title={c.visible ? '从首页隐藏' : '在首页显示'}
                onClick={() => replace({ ...c, visible: !c.visible })}
              >
                {c.visible ? <Eye size={16} /> : <EyeOff size={16} />}
              </button>
              <button className="be-rename" aria-label={'编辑' + c.title} onClick={() => edit(c)}>
                <Pencil size={15} />
              </button>
            </div>
          ))}
          {!cards.length && <p className="be-empty">还没有输入示例，点击「新增示例」添加。</p>}
        </div>
      ) : (
        shown.length > 0 && (
          <div className="bs-examples be-examples">
            {shown.map((c) => (
              <div key={c.id} className="be-card" data-example={c.id}>
                <button className="be-pick" aria-label={c.text} onClick={() => choose(c.text)}>
                  <div>
                    <CardIcon type={c.icon} />
                    <b>{c.title}</b>
                    <ArrowUpRight size={16} />
                  </div>
                  <p>{c.text}</p>
                </button>
                <button
                  className="be-quick"
                  aria-label={'编辑' + c.title}
                  title="编辑卡片"
                  onClick={() => edit(c)}
                >
                  <Pencil size={14} />
                </button>
              </div>
            ))}
          </div>
        )
      )}
      {editing && (
        <EditExample
          item={editing}
          exists={exists}
          close={close}
          apply={(c) => {
            if (exists) replace(c)
            else save([...cards, c])
            close()
          }}
          remove={() => {
            save(cards.filter((c) => c.id !== editing.id))
            close()
          }}
        />
      )}
    </>
  )
}
