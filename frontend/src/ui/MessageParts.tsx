import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  WrapText,
  ChevronDown,
  ChevronUp,
  Copy,
  Check,
  FileSearch,
  ChevronRight,
  ExternalLink,
  FileCode2,
} from 'lucide-react'
import { AgentIcon } from './Agent.js'
import { Dialog } from './Controls.js'
import { highlight } from './Inspector.js'
import './message-parts.css'
export function Speaker({
  id,
  name,
  model,
  received,
}: {
  id: string
  name: string
  model: string
  received?: number
}) {
  return (
    <h3 className="speaker">
      <AgentIcon id={id} size={23} />
      {name}
      <small>{model}</small>
      {!!received && (
        <small title={new Date(received).toLocaleString()}>
          ·　
          {new Date(received).toLocaleTimeString('zh-CN', {
            hour: '2-digit',
            minute: '2-digit',
            hour12: false,
          })}
        </small>
      )}
    </h3>
  )
}
export function ToolTrace({
  text,
  more = [],
  open,
  remember,
}: {
  text: string
  more?: string[]
  open?: boolean
  remember?: (open: boolean) => void
}) {
  return (
    <details className="tool" open={open} onToggle={(e) => remember?.(e.currentTarget.open)}>
      <summary>
        <FileSearch size={16} />
        {more.length
          ? '工具调用 · ' + (more.length + 1) + ' 次'
          : '工具调用 · ' + text.split(/[，\n]/)[0]?.slice(0, 65)}
        <ChevronRight size={14} />
      </summary>
      <p>{text}</p>
      {more.map((t, i) => (
        <p key={i}>{t}</p>
      ))}
    </details>
  )
}
export function CopyText({ value, label }: { value: string; label: string }) {
  const [state, set] = useState('')
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  async function copy() {
    try {
      if (window.wails) await window.wails.Clipboard.SetText(value)
      else await navigator.clipboard.writeText(value)
      set('已复制')
    } catch {
      set('复制失败')
    }
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => set(''), 1600)
  }
  return (
    <button className="copy-text" title={state || label} aria-label={state || label} onClick={copy}>
      {state === '已复制' ? <Check size={14} /> : <Copy size={14} />}
      {state}
    </button>
  )
}
export function MessageLink({
  value,
  children,
  visit,
}: {
  value: string
  children: ReactNode
  visit?: (path: string) => void
}) {
  if (!visit) {
    return (
      <span className="bot-link" title={value}>
        {children}
        <CopyText value={value} label="复制链接地址" />
      </span>
    )
  }
  const web = /^(https?:|localhost:|\d+\.)/i.test(value)
  const hint = web ? '用浏览器打开' : /\.md$/i.test(value) ? '用默认应用打开' : '在右侧只读查看'
  return (
    <span className="message-link">
      <button className="guide" title={hint + ' · ' + value} onClick={() => visit(value)}>
        {web ? <ExternalLink size={13} /> : <FileCode2 size={13} />}
        {children}
      </button>
      <CopyText label={web ? '复制网址' : '复制路径'} value={value} />
    </span>
  )
}
export function MessageImage({ src, alt }: { src: string; alt: string }) {
  const [wide, zoom] = useState(false)
  return (
    <>
      <button className="inline-figure" aria-label={'放大' + alt} onClick={() => zoom(true)}>
        <img src={src} alt={alt} loading="lazy" />
      </button>
      {wide && (
        <Dialog title={alt || '图片'} close={() => zoom(false)}>
          <img className="figure-full" src={src} alt={alt} />
        </Dialog>
      )}
    </>
  )
}
function chart(text: string) {
  try {
    const data = JSON.parse(text)
    const a: number[] = Array.isArray(data) ? data : data.values
    if (!Array.isArray(a) || !a.length || a.length > 500 || !a.every(Number.isFinite)) return ''
    const min = Math.min(...a),
      range = Math.max(...a) - min || 1
    const x = (i: number) => 36 + (i * 540) / Math.max(1, a.length - 1)
    const y = (v: number) => 188 - ((v - min) * 158) / range
    const pts = a.map((v, i) => x(i) + ',' + y(v))
    const labels = a.flatMap((v, i) =>
      i % Math.ceil(a.length / 9)
        ? []
        : [
            `<circle cx="${x(i)}" cy="${y(v)}" r="4" fill="#2879ff"/><text x="${x(i)}" y="${y(v) - 10}">${v}</text><text x="${x(i)}" y="217">${String(
              data.labels?.[i] ?? i + 1,
            )
              .replace(/[<>&]/g, '')
              .slice(0, 9)}</text>`,
          ],
    )
    return (
      'data:image/svg+xml;charset=utf-8,' +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 612 235" text-anchor="middle" font-size="12" fill="#314059"><rect width="612" height="235" fill="white"/><path d="M36 194 H576" stroke="#bfcbdb"/><polyline fill="none" stroke="#2879ff" stroke-width="2" points="${pts.join(' ')}"/>${labels.join('')}</svg>`,
      )
    )
  } catch {
    return ''
  }
}
export function MessageBlock({
  filename,
  lang,
  text,
  streaming = false,
}: {
  filename?: string
  lang: string
  text: string
  streaming?: boolean
}) {
  const [wrap, toggle] = useState(false)
  const [collapsed, fold] = useState(false)
  const [source, show] = useState(false)
  const [diagram, set] = useState('')
  const image = useMemo(() => {
    if (streaming || text.length > 16000) return ''
    if (lang === 'chart') return chart(text)
    return lang === 'mermaid' ? diagram : ''
  }, [text, lang, streaming, diagram])
  useEffect(() => {
    set('')
    if (streaming || text.length > 16000 || lang !== 'mermaid') return
    const worker = new Worker(new URL('./diagram.worker.ts', import.meta.url), { type: 'module' })
    const stop = () => worker.terminate()
    const timer = setTimeout(stop, 5000)
    worker.onmessage = ({ data }) => {
      set(data)
      stop()
    }
    worker.onerror = stop
    worker.postMessage(text)
    return () => {
      clearTimeout(timer)
      stop()
    }
  }, [text, lang, streaming])
  if (lang === 'summary')
    return (
      <details className="tool">
        <summary>
          工作摘要
          <ChevronRight size={14} />
        </summary>
        <p>{text}</p>
      </details>
    )
  return (
    <div className="message-block">
      <div>
        {filename && (
          <span className="code-file">
            <FileCode2 size={14} />
            {filename}
          </span>
        )}
        <b>{lang || '代码'}</b>
        {image && <button onClick={() => show(!source)}>{source ? '查看图形' : '查看源码'}</button>}
        {(!image || source) && (
          <button
            aria-label="自动换行"
            title="自动换行"
            aria-pressed={wrap}
            onClick={() => toggle(!wrap)}
          >
            <WrapText size={15} />
          </button>
        )}
        <CopyText label="复制代码" value={text} />
        <button
          aria-label={collapsed ? '展开代码' : '收起代码'}
          title={collapsed ? '展开代码' : '收起代码'}
          aria-expanded={!collapsed}
          onClick={() => fold(!collapsed)}
        >
          {collapsed ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
        </button>
      </div>
      {collapsed ? null : image && !source ? (
        <MessageImage src={image} alt={lang === 'chart' ? '数据图表' : '流程图'} />
      ) : (
        <pre className={wrap ? 'wrap-code' : undefined}>
          <code>
            {text.length > 32000 || (streaming && text.length > 4096) ? text : text.split('\n').map((line, i) => (
              <span className="code-line" key={i} data-line={i + 1}>
                {highlight(line, lang)}
              </span>
            ))}
          </code>
        </pre>
      )}
    </div>
  )
}
