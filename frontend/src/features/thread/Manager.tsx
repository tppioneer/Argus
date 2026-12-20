import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type ReactNode,
} from 'react'
import { Boxes, ChevronRight, Info, Plus, Search, Trash2, X } from 'lucide-react'
import { readThreadBots, repairBotDefaults, uid, type Model } from './store'
import { Toggle } from '../../components/ui'
import { guardrailsEnabled } from '../guardrails/config'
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
  models: Model[]
  onChange: (models: Model[]) => void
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
      onCancel={(e) => {
        e.stopPropagation()
        e.preventDefault()
        onClose()
      }}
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
        <p className="mgr-note">点击设置中心的「完成」后保存到本机。演示模式不会连接服务商。</p>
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
          <button type="button" className="ap-btn" onClick={onClose}>
            取消
          </button>
          <button className="ap-btn ap-primary">{item.id ? '保存' : '添加'}</button>
        </div>
      </form>
    </Sheet>
  )
}

export default function Manager({ models, onChange }: ManagerProps) {
  const [editing, setEditing] = useState<Model | null>(null)
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null)
  const [search, setSearch] = useState('')
  const [error, setError] = useState('')
  const enabled = models.filter((m) => m.enabled)
  function edit(item: Model) {
    setError('')
    setEditing(item)
  }
  function save(entry: Model) {
    onChange(
      entry.id
        ? models.map((m) => (m.id === entry.id ? entry : m))
        : [...models, { ...entry, id: 'models-' + uid() }],
    )
    setEditing(null)
    setSearch('')
  }
  function change(item: Model, remove = false) {
    setError('')
    const apply = () => {
      onChange(
        remove
          ? models.filter((m) => m.id !== item.id)
          : models.map((m) => (m.id === item.id ? { ...m, enabled: !m.enabled } : m)),
      )
      setEditing(null)
      setConfirmation(null)
    }
    if (!remove && !item.enabled) return apply()
    const fallback = enabled.find((m) => m.id !== item.id)
    if (!fallback) {
      setEditing(null)
      setError('请先启用其他模型，至少需要一个可用模型。')
      return
    }
    const affected = repairBotDefaults(readThreadBots(), models).filter(
      (bot) => bot.modelId === item.id,
    )
    if (!remove && !affected.length) return apply()
    const verb = remove ? '删除' : '停用'
    const note = affected.length
      ? '保存后，' + affected.length + ' 个 Bot 的默认模型将改为「' + fallback.name + '」。'
      : ''
    setConfirmation({
      title: verb + '「' + item.name + '」？',
      detail: note + '原会话会保留记录，继续对话前需要手动选择可用模型。',
      verb,
      apply,
    })
  }
  const results = models.filter((m) =>
    (m.name + ' ' + m.provider).toLowerCase().includes(search.trim().toLowerCase()),
  )
  const cancel = () => setConfirmation(null)
  return (
    <section className="mgr" aria-label="对话工作台模型目录">
      <div className="mgr-toolbar">
        <label className="ap-filter">
          <Search size={15} />
          <input
            aria-label="搜索模型"
            placeholder="搜索模型或服务商"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setError('')
            }}
          />
          {search && (
            <button aria-label="清除搜索" onClick={() => setSearch('')}>
              <X size={14} />
            </button>
          )}
        </label>
        <button
          className="ap-btn mgr-add"
          onClick={() => edit({ id: '', name: '', provider: '', enabled: true })}
        >
          <Plus size={16} />
          添加模型
        </button>
      </div>
      {error && (
        <p className="mgr-error" role="alert">
          {error}
        </p>
      )}
      <div className="ap-lines mgr-list">
        {results.map((item) => (
          <div className="mgr-row" key={item.id}>
            <button
              className="mgr-edit"
              onClick={() => edit(item)}
              aria-label={'编辑 ' + item.name}
              title={item.name + ' · ' + item.provider}
            >
              <Brand provider={item.provider} />
              <b>{item.name}</b>
              <span>{item.provider}</span>
            </button>
            <Toggle label={item.name} checked={item.enabled} onChange={() => change(item)} />
            <button
              className="mgr-detail"
              aria-label={item.name + ' 详情'}
              onClick={() => edit(item)}
            >
              <ChevronRight size={16} />
            </button>
          </div>
        ))}
        {!results.length && (
          <div className="mgr-empty">
            没有找到相符的模型<button onClick={() => setSearch('')}>清除搜索</button>
          </div>
        )}
      </div>
      <p className="ap-note">
        <Info size={14} />
        对话工作台已启用 {enabled.length} 个模型。
        {guardrailsEnabled
          ? '发送时仍需核验模型归属和仓库权限。'
          : '仅启用的模型会显示在对话的模型选择器中。'}
      </p>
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
            <button className="ap-btn" onClick={cancel}>
              取消
            </button>
            <button className="ap-btn mgr-danger" onClick={confirmation.apply}>
              {confirmation.verb}
            </button>
          </div>
        </Sheet>
      )}
    </section>
  )
}
