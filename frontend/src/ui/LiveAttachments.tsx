import { createPortal } from 'react-dom'
import { host } from '../client/projectBots.js'
import type { QuestionReply } from '../client/codexReply.js'
import type { LiveItem } from '../client/live.js'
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
          title="添加附件"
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

function SentImage({
  session,
  message,
  ordinal,
  name,
}: {
  session: string
  message: string
  ordinal: number
  name: string
}) {
  const ref = useRef<HTMLSpanElement>(null)
  const [file, set] = useState<File>()
  const [missing, fail] = useState(false)
  const [expanded, show] = useState(false)
  useEffect(() => {
    let live = true
    const watch = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return
        watch.disconnect()
        void host<{ MIME: string; Data: string }>('SentImage', session, message, ordinal)
          .then((image) => {
            if (live)
              set(
                new File([Uint8Array.from(atob(image.Data), (c) => c.charCodeAt(0))], name, {
                  type: image.MIME,
                }),
              )
          })
          .catch(() => {
            if (live) fail(true)
          })
      },
      { rootMargin: '160px' },
    )
    watch.observe(ref.current!)
    return () => {
      live = false
      watch.disconnect()
    }
  }, [session, message, ordinal, name])
  return (
    <span ref={ref} className="sent-image">
      {file ? (
        <button
          type="button"
          aria-label={'查看大图 ' + name + ' · ' + (ordinal + 1)}
          onClick={() => show(true)}
        >
          <FileImage file={file} />
          <span>{name}</span>
        </button>
      ) : (
        <small>
          {name} · {missing ? '预览不可用' : '加载预览…'}
        </small>
      )}
      {file &&
        expanded &&
        createPortal(<Preview file={file} close={() => show(false)} />, document.body)}
    </span>
  )
}

function AnsweredQuestions({ answers, text }: { answers: QuestionReply[]; text: string }) {
  const [expanded, setExpanded] = useState(false)
  return (
    <span className="recorded-answers" role="group" aria-label="已回答的提问">
      {answers.map(({ question, answer }, i) => (
        <span className="recorded-pair" key={i}>
          <span>{question}</span>
          <strong>{answer}</strong>
        </span>
      ))}
      <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        {expanded ? '收起原文' : '查看原文'}
      </button>
      {expanded && <code>{text}</code>}
    </span>
  )
}

export function SentContent({
  answers,
  session,
  item,
  visit,
}: {
  session: string
  answers?: QuestionReply[]
  item: LiveItem
  visit: (ref: string) => void
}) {
  const parts = answers
    ? []
    : item.Text.split(/(https?:\/\/[^\s<>"'，。！？、；：”“‘’（）【】《》]+)/gi)
  return (
    <>
      {!!item.References?.length && (
        <span className="sent-refs">
          {item.References.map((r) => (
            <span key={r.ID} title={r.Path || r.Name} data-kind={r.Kind}>
              {r.Kind === 'mention' ? '@' : r.Kind === 'skill' ? '$' : '/'}
              {r.Kind === 'mention' ? r.Name.split('/').pop() : r.Name}
            </span>
          ))}
        </span>
      )}
      {answers && (
        <AnsweredQuestions key={session + '/' + item.ID} answers={answers} text={item.Text} />
      )}
      {parts.map((text, i) => {
        if (i % 2 === 0) return text
        const url = text.replace(/[.,;:!?）\])}]+$/u, '')
        return (
          <span key={i}>
            <a
              href={url}
              onClick={(e) => {
                e.preventDefault()
                visit(url)
              }}
              onAuxClick={(e) => e.preventDefault()}
            >
              {url}
            </a>
            {text.slice(url.length)}
          </span>
        )
      })}
      {!!item.Files?.length && (
        <span className="sent-files">
          {item.Files.map((f, i) =>
            f.MIME?.startsWith('image/') ? (
              <SentImage
                key={session + '/' + item.ID + '/' + i}
                name={f.Name}
                session={session}
                message={item.ID}
                ordinal={i}
              />
            ) : (
              <small key={i} className="attachment-label">
                📎 {f.Name}
              </small>
            ),
          )}
        </span>
      )}
    </>
  )
}
