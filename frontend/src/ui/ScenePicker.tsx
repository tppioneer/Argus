import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Dropdown } from './Dropdown.js'
import {
  BUILTIN_SCENES,
  builtinScene,
  decodeScene,
  encodeZip,
  type Scene,
} from './scenes.js'
import { paintScene } from './snow.js'
import './scenes.css'

type Pack = { id: string; name: string; zip: string }
type Settings = { selected: string; reduced: boolean; packs: Pack[] }
const key = 'argus.scene.v1'
function restore(): Settings {
  try {
    const data = JSON.parse(localStorage.getItem(key) || 'null')
    if (
      data &&
      typeof data.selected === 'string' &&
      typeof data.reduced === 'boolean' &&
      Array.isArray(data.packs) &&
      data.packs.every(
        (p: Pack) =>
          p && typeof p.id === 'string' && typeof p.name === 'string' && typeof p.zip === 'string',
      )
    )
      return data
  } catch {
    /* Ignore inaccessible WebView storage on startup. */
  }
  return { selected: '', reduced: false, packs: [] }
}
let saved = restore()
const listeners = new Set<() => void>()
function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
async function load(settings: Settings) {
  const id = settings.selected
  const pack = settings.packs.find((p) => p.id === id)
  if (pack) return decodeScene(Uint8Array.from(atob(pack.zip), (s) => s.charCodeAt(0)))
  const builtin = builtinScene(id)
  if (!builtin) throw new Error('装扮已移除')
  const response = await fetch(builtin.url)
  return decodeScene(new Uint8Array(await response.arrayBuffer()))
}
function usePack(settings: Settings) {
  const [scene, set] = useState<Scene>()
  const [failure, report] = useState('')
  useEffect(() => {
    let active = true
    report('')
    set(undefined)
    if (settings.selected)
      void load(settings).then(
        (result) => {
          if (active) set(result)
        },
        () => {
          if (active) report('未能加载此装扮，请重新导入或选择其他装扮。')
        },
      )
    return () => {
      active = false
    }
  }, [settings.selected, settings.packs])
  return { scene: scene?.id === settings.selected ? scene : undefined, failure }
}
export function useSceneDraft() {
  const [draft, edit] = useState(saved)
  const [error, report] = useState('')
  const [busy, wait] = useState(false)
  const { scene, failure } = usePack(draft)
  const loading = busy || (!!draft.selected && !scene && !failure)
  function select(id: string) {
    report('')
    edit({ ...draft, selected: id })
  }
  async function add(file: File) {
    wait(true)
    try {
      if (file.size > 1048576 || !file.name.toLowerCase().endsWith('.zip'))
        throw new Error('请选择 1 MiB 以内的 ZIP')
      const bytes = new Uint8Array(await file.arrayBuffer())
      const { id, name } = await decodeScene(bytes)
      if (builtinScene(id) || draft.packs.some((p) => p.id === id))
        throw new Error('装扮 ID 已存在，请修改清单或先移除旧包。')
      const packs = [...draft.packs, { id, name, zip: encodeZip(bytes) }]
      if (JSON.stringify(packs).length > 2500000)
        throw new Error('本地装扮空间不足，请先移除不用的装扮。')
      report('')
      edit({ ...draft, packs, selected: id })
    } catch (e) {
      report(
        e instanceof Error && /[\u4e00-\u9fff]/.test(e.message)
          ? e.message
          : '无法读取装扮，请检查 ZIP、清单和 PNG 素材。',
      )
    } finally {
      wait(false)
    }
  }
  function commit() {
    if (loading || (failure && draft.selected !== saved.selected)) return false
    if (saved === draft) return true
    try {
      localStorage.setItem(key, JSON.stringify(draft))
    } catch {
      report('装扮保存失败，请检查本地存储空间。')
      return false
    }
    saved = draft
    listeners.forEach((fn) => fn())
    return true
  }
  return {
    scene,
    draft,
    edit,
    select,
    add,
    error: error || failure,
    dirty: draft !== saved,
    commit,
    loading,
    reset: () => {
      report('')
      edit({ ...draft, selected: '', reduced: false })
    },
  }
}
function Canvas({
  scene,
  reduced,
  preview = false,
}: {
  scene: Scene
  reduced: boolean
  preview?: boolean
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => paintScene(ref.current!, scene, reduced, preview), [scene, reduced, preview])
  return <canvas className="argus-scene" ref={ref} aria-hidden="true" />
}
export function ConversationScene() {
  const prefs = useSyncExternalStore(subscribe, () => saved)
  const { scene } = usePack(prefs)
  return scene ? <Canvas scene={scene} reduced={prefs.reduced} /> : null
}
export function ScenePicker({ model }: { model: ReturnType<typeof useSceneDraft> }) {
  const input = useRef<HTMLInputElement>(null)
  const { scene, draft, edit, select, add, error, loading } = model
  return (
    <div className="pref-group scene-picker">
      <div className="pref-row">
        <div>
          <strong>主题装扮</strong>
          <small>仅用于主会话</small>
        </div>
        <button type="button" onClick={() => input.current?.click()} disabled={loading}>
          导入 ZIP
        </button>
        <input
          ref={input}
          type="file"
          hidden
          accept=".zip"
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file) void add(file)
          }}
        />
        <Dropdown
          label="主题装扮"
          heading="主题装扮"
          placement="floating"
          value={draft.selected}
          options={[
            { label: '关闭', value: '' },
            ...BUILTIN_SCENES.map((entry) => ({ label: entry.label, value: entry.id })),
            ...draft.packs.map((p) => ({ label: p.name, value: p.id, description: p.id })),
          ]}
          select={select}
          busy={loading}
        />
      </div>
      {error && <p role="alert">{error}</p>}
      {scene && (
        <div className="scene-preview">
          <Canvas scene={scene} reduced={draft.reduced} preview />
          <span>
            预览 · {scene.author} · {scene.release}
          </span>
        </div>
      )}
      {draft.selected && (
        <div className="pref-row">
          <label>
            <input
              type="checkbox"
              checked={draft.reduced}
              onChange={(e) => edit({ ...draft, reduced: e.target.checked })}
            />{' '}
            减少动态效果
          </label>
          {!builtinScene(draft.selected) && (
            <button
              type="button"
              onClick={() => {
                edit({
                  ...draft,
                  selected: '',
                  packs: draft.packs.filter((p) => p.id !== draft.selected),
                })
              }}
            >
              移除装扮
            </button>
          )}
        </div>
      )}
    </div>
  )
}
