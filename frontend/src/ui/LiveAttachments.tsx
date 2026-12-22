import { useState, useEffect, useRef, type ClipboardEvent, type DragEvent } from 'react'
import { FileText, Plus, X } from 'lucide-react'
import { Dialog } from './Controls.js'
import './live-attachments.css'

function FileImage({ file }: { file: File }) {
  const [url, setURL] = useState('')
  useEffect(() => {
    const url = URL.createObjectURL(file)
    setURL(url)
    return () => URL.revokeObjectURL(url)
  }, [file])
  return url ? <img alt={file.name} src={url} /> : null
}
const picture = (f: File) => /^image\/(png|jpeg|webp|gif)$/.test(f.type)
function Preview({ file, close }: { file: File; close: () => void }) {
  const [text, set] = useState('')
  useEffect(() => {
    if (!picture(file))
      void file
        .slice(0, 256000)
        .text()
        .then(set)
        .catch(() => set('无法读取此文件'))
  }, [file])
  return (
    <Dialog title="附件预览" close={close}>
      <section className="attachment-preview">
        <strong>{file.name}</strong>
        {picture(file) ? <FileImage file={file} /> : <pre>{text}</pre>}
      </section>
    </Dialog>
  )
}

export async function encodeFiles(files: File[]) {
  return Promise.all(
    files.map(async (file) => {
      const bytes = new Uint8Array(await file.arrayBuffer())
      let data = ''
      for (let i = 0; i < bytes.length; i += 16384)
        data += String.fromCharCode(...bytes.subarray(i, i + 16384))
      return { Name: file.name, Data: btoa(data) }
    }),
  )
}

export function useAttachments(
  store: Map<string, File[]>,
  key: string,
  busy: boolean,
  report: (error: string) => void,
) {
  const [, refresh] = useState(0)
  const picker = useRef<HTMLInputElement>(null)
  const [preview, show] = useState<File>()
  const files = store.get(key) ?? []
  function replace(next: File[]) {
    if (next.length) store.set(key, next)
    else store.delete(key)
    report('')
    refresh((n) => n + 1)
  }
  function append(incoming: File[]) {
    if (busy || !incoming.length) return
    const all = [...(store.get(key) ?? []), ...incoming]
    if (all.length > 12 || all.reduce((n, f) => n + f.size, 0) > 8 * 1024 * 1024) {
      report('每条消息最多 12 个附件，共 8 MiB')
      return
    }
    replace(all)
  }
  function drag(e: DragEvent) {
    if (!e.dataTransfer.types.includes('Files')) return
    e.preventDefault()
    e.stopPropagation()
    e.dataTransfer.dropEffect = busy ? 'none' : 'copy'
    if (e.type === 'drop') append(Array.from(e.dataTransfer.files))
  }
  function paste(e: ClipboardEvent) {
    const images = Array.from(e.clipboardData.files).filter((f) => f.type.startsWith('image/'))
    if (!images.length) return
    e.preventDefault()
    append(images)
  }
  return {
    files,
    clear: () => replace([]),
    events: { onDragEnter: drag, onDragOver: drag, onDrop: drag, onPaste: paste },
    tray: files.length > 0 && (
      <section className="attachment-tray" aria-label="待发送附件">
        {files.map((file, i) => (
          <div key={i}>
            <button
              type="button"
              aria-label={'预览 ' + file.name}
              title={file.name}
              onClick={() => show(file)}
            >
              {picture(file) ? <FileImage file={file} /> : <FileText size={18} />}
              <span>{file.name}</span>
            </button>
            <button
              type="button"
              disabled={busy}
              aria-label={'移除 ' + file.name}
              onClick={() => replace(files.filter((_, index) => index !== i))}
            >
              <X size={14} />
            </button>
          </div>
        ))}
        {preview && files.includes(preview) && (
          <Preview file={preview} close={() => show(undefined)} />
        )}
      </section>
    ),
    add: (
      <>
        <input
          hidden
          type="file"
          multiple
          ref={picker}
          onChange={(e) => {
            append(Array.from(e.target.files ?? []))
            e.target.value = ''
          }}
        />
        <button
          type="button"
          className="attach"
          title="添加附件 · 可拖入文件或粘贴截图"
          aria-label="添加附件"
          disabled={busy}
          onClick={() => picker.current?.click()}
        >
          <Plus size={18} />
        </button>
      </>
    ),
  }
}
