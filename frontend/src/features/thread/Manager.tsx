import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type Dispatch,
  type FormEvent,
  type ReactNode,
  type SetStateAction,
} from 'react'
import { Boxes, ChevronLeft, ChevronRight, Plus, Search, Trash2, X } from 'lucide-react'
import type { Agent, Model } from './store'
import zai from '@lobehub/icons-static-svg/icons/zai.svg'
import openai from '@lobehub/icons-static-svg/icons/openai.svg'
import claude from '@lobehub/icons-static-svg/icons/claude-color.svg'
import gemini from '@lobehub/icons-static-svg/icons/gemini-color.svg'
import deepseek from '@lobehub/icons-static-svg/icons/deepseek-color.svg'
import qwen from '@lobehub/icons-static-svg/icons/qwen-color.svg'
import './manager.css'

type SheetProps = { title: string; onClose: () => void; children: ReactNode; compact?: boolean }
type EditorProps = {
  item: Model
  list: Model[]
  onSave: (entry: Model) => void
  onClose: () => void
  onDelete: () => void
}
type ManagerProps = {
  bots: Agent[]
  models: Model[]
  setBots: Dispatch<SetStateAction<Agent[]>>
  setModels: Dispatch<SetStateAction<Model[]>>
  toast: (message: string) => void
  onBack: () => void
}
type Confirmation = { title: string; detail: string; verb: string; apply: () => void }

const brands: [RegExp, string][] = [
  [/z\.ai/i, zai],
  [/openai|codex|chatgpt/i, openai],
  [/anthropic|claude/i, claude],
  [/gemini|google/i, gemini],
  [/deepseek/i, deepseek],
  [/qwen|阿里|通义/i, qwen],
]

function Brand({ provider }: { provider: string }) {
  const src = brands.find(([re]) => re.test(provider))?.[1]
  return (
    <span className="mgr-brand">
      {src ? (
        <img src={src} className={src === openai ? 'openai-mark' : ''} alt="" />
      ) : (
        <Boxes size={21} />
      )}
    </span>
  )
}

function Sheet({ title, onClose, children, compact }: SheetProps) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const modal = ref.current
    if (!modal) return
    modal.showModal()
    modal.querySelector('input')?.focus()
    return () => modal.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className={'mgr-sheet' + (compact ? ' mgr-alert' : '')}
      aria-label={title}
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose()
      }}
    >
      <div>
        <div className="mgr-sheet-top">
          <h2>{title}</h2>
          <button type="button" aria-label="关闭" className="mgr-icon-btn" onClick={onClose}>
            <X size={17} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

function Editor({ item, list, onSave, onClose, onDelete }: EditorProps) {
  const [draft, setDraft] = useState(item)
  const [error, setError] = useState('')
  const update = (key: 'provider' | 'name', value: string) => {
    setDraft((prev) => ({ ...prev, [key]: value }))
    setError('')
  }
  const field = (key: 'provider' | 'name') => ({
    value: draft[key] || '',
    onChange: (e: ChangeEvent<HTMLInputElement>) => update(key, e.target.value),
  })
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const entry = { ...draft, name: draft.name.trim(), provider: draft.provider.trim() }
    if (!entry.name || !entry.provider) return setError('请填写完整的名称和服务商')
    const duplicate = list.some(
      (x) =>
        x.id !== entry.id &&
        x.name.toLowerCase() === entry.name.toLowerCase() &&
        x.provider.toLowerCase() === entry.provider.toLowerCase(),
    )
    if (duplicate) return setError('该服务商下已存在同名模型')
    onSave(entry)
  }
  return (
    <Sheet title={item.id ? '编辑模型' : '添加模型'} onClose={onClose}>
      <form className="mgr-form" onSubmit={submit}>
        <label>
          模型名称
          <input {...field('name')} placeholder="例如 GPT-5.4" required maxLength={72} />
        </label>
        <label>
          服务商
          <input {...field('provider')} placeholder="例如 OpenAI" maxLength={48} required />
        </label>
        <p className="mgr-note">模型信息仅保存在本地，演示模式不会连接服务商。</p>
        {error && (
          <p className="mgr-error" role="alert">
            {error}
          </p>
        )}
        <div className="mgr-actions">
          {item.id && list.length > 1 && (
            <button type="button" className="mgr-remove" onClick={onDelete}>
              <Trash2 size={15} />
              删除
            </button>
          )}
          <button type="button" className="mgr-btn" onClick={onClose}>
            取消
          </button>
          <button className="mgr-btn mgr-primary">{item.id ? '保存' : '添加'}</button>
        </div>
      </form>
    </Sheet>
  )
}

export default function Manager({ bots, models, setBots, setModels, toast, onBack }: ManagerProps) {
  const [editing, setEditing] = useState<Model | null>(null)
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null)
  const [search, setSearch] = useState('')
  const enabled = models.filter((m) => m.enabled)
  const create = () => setEditing({ id: '', name: '', provider: '', enabled: true })
  const save = (entry: Model) => {
    if (entry.id) setModels((prev) => prev.map((x) => (x.id === entry.id ? entry : x)))
    else setModels((prev) => [...prev, { ...entry, id: 'models-' + Date.now() }])
    setSearch('')
    setEditing(null)
    toast(entry.id ? '已保存更改' : '已添加 ' + entry.name)
  }
  const toggle = (item: Model) => {
    setModels((prev) => prev.map((m) => (m.id === item.id ? { ...m, enabled: !m.enabled } : m)))
    toast((item.enabled ? '已停用 ' : '已启用 ') + item.name)
  }
  const change = (item: Model, remove: boolean) => {
    if (!remove && !item.enabled) return toggle(item)
    const fallback = enabled.find((m) => m.id !== item.id)
    const affected = bots.filter((b) => b.modelId === item.id)
    if (!fallback) return toast('请先启用其他模型，至少需要一个可用模型')
    if (!remove && !affected.length) return toggle(item)
    const verb = remove ? '删除' : '停用'
    setConfirmation({
      title: verb + '「' + item.name + '」？',
      detail: affected.length
        ? '使用此模型的 ' + affected.length + ' 个 Bot 将改用 ' + fallback.name + '。'
        : '这项操作无法撤销。',
      verb,
      apply: () => {
        if (affected.length)
          setBots((prev) =>
            prev.map((b) => (b.modelId === item.id ? { ...b, modelId: fallback.id } : b)),
          )
        if (remove) {
          setModels((prev) => prev.filter((x) => x.id !== item.id))
          toast('已删除 ' + item.name)
        } else toggle(item)
        setConfirmation(null)
        setEditing(null)
      },
    })
  }
  const results = models.filter((x) =>
    [x.name, x.provider]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  )
  const cancel = () => setConfirmation(null)
  return (
    <section className="mgr">
      <div className="mgr-top">
        <button className="mgr-icon-btn" onClick={onBack} aria-label="返回对话" title="返回对话">
          <ChevronLeft size={20} />
        </button>
        <h1>
          <span>Agent 中心</span>
          <ChevronRight size={14} />
          模型管理
        </h1>
        <button className="mgr-btn mgr-primary" onClick={create}>
          <Plus size={16} />
          添加模型
        </button>
      </div>
      <div className="mgr-scroll">
        <div className="mgr-content">
          <div className="mgr-toolbar">
            <strong>
              所有模型
              <span>{models.length}</span>
            </strong>
            <div className="mgr-search">
              <Search size={15} />
              <input
                aria-label="搜索模型"
                placeholder="搜索模型或服务商"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {search && (
                <button aria-label="清除搜索" onClick={() => setSearch('')}>
                  <X size={14} />
                </button>
              )}
            </div>
          </div>
          <div className="mgr-list">
            {results.map((item) => (
              <div className="mgr-row" key={item.id}>
                <button
                  className="mgr-edit"
                  onClick={() => setEditing(item)}
                  aria-label={'编辑 ' + item.name}
                >
                  <Brand provider={item.provider} />
                  <div className="mgr-label">
                    <div>
                      <b>{item.name}</b>
                    </div>
                    <p>{item.provider}</p>
                  </div>
                </button>
                <button
                  className="mgr-toggle"
                  aria-label={item.name}
                  role="switch"
                  aria-checked={item.enabled}
                  onClick={() => change(item, false)}
                >
                  <span />
                </button>
                <button
                  className="mgr-detail"
                  aria-label={item.name + ' 详情'}
                  onClick={() => setEditing(item)}
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            ))}
            {!results.length && (
              <div className="mgr-empty">
                <Search size={24} />
                <p>没有找到相符的模型</p>
                {search && <button onClick={() => setSearch('')}>清除搜索</button>}
              </div>
            )}
          </div>

          <p className="mgr-note">
            已启用 {enabled.length} 个模型。仅启用的模型会显示在对话的模型选择器中。
          </p>
        </div>
      </div>
      {editing && (
        <Editor
          item={editing}
          list={models}
          onSave={save}
          onClose={() => setEditing(null)}
          onDelete={() => change(editing, true)}
        />
      )}
      {confirmation && (
        <Sheet title={confirmation.title} onClose={cancel} compact>
          <p className="mgr-note">{confirmation.detail}</p>
          <div className="mgr-actions">
            <button className="mgr-btn" onClick={cancel}>
              取消
            </button>
            <button className="mgr-btn mgr-danger" onClick={confirmation.apply}>
              {confirmation.verb}
            </button>
          </div>
        </Sheet>
      )}
    </section>
  )
}
