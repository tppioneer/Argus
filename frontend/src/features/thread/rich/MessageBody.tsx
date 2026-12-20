import { useState, type ReactNode } from 'react'
import {
  Brain,
  WrapText,
  ChevronDown,
  Blocks,
  FileSearch,
  PenLine,
  Terminal,
  Camera,
  Check,
  Copy,
} from 'lucide-react'
import { calls, reasoning } from './samples'
import { SourceName, InlineCode, linkText } from './LocalLinks'
import type { ServiceDemo } from './localSamples'

// Format a small, inert subset of Markdown. Agent content remains React text.
function renderInline(text: string, service?: ServiceDemo) {
  return text
    .split(/(\*\*[^*\n]+\*\*|`[^`\n]+`)/g)
    .map((word, i) =>
      i % 2 === 0 ? (
        linkText(word, service)
      ) : word.startsWith('`') ? (
        <InlineCode key={i} text={word.slice(1, -1)} service={service} />
      ) : (
        <strong key={i}>{linkText(word.slice(2, -2), service)}</strong>
      ),
    )
}
export function MessageBody({
  text,
  toast,
  service,
}: {
  text: string
  toast: Toast
  service?: ServiceDemo
}) {
  const lines = text.split(/^(?:`{3})([a-zA-Z0-9+#_.-]*)[ \t]*\r?\n([\s\S]*?)^`{3}[ \t]*\r?$/gm)
  const result: ReactNode[] = []
  for (let i = 0; i < lines.length; i += 3) {
    if (lines[i].trim()) result.push(<Paragraphs key={i} text={lines[i]} service={service} />)
    if (lines[i + 2] !== undefined)
      result.push(
        <Snippet
          key={i + 1}
          language={lines[i + 1]}
          value={lines[i + 2].replace(/\r?\n$/, '')}
          toast={toast}
        />,
      )
  }
  return <div className="rr-prose">{result}</div>
}
function Snippet({ language, value, toast }: { language: string; value: string; toast: Toast }) {
  const [wrap, change] = useState(false)
  return (
    <div className="rr-art rr-standalone">
      <div className="rr-bar">
        <span>{language || '纯文本'}</span>
        <div className="rr-actions">
          <button
            type="button"
            className="rr-control"
            aria-label="自动换行"
            title="自动换行"
            aria-pressed={wrap}
            onClick={() => change(!wrap)}
          >
            <WrapText size={16} />
          </button>
          <CopyButton label="复制代码" value={value} toast={toast} />
        </div>
      </div>
      <Code value={value} wrap={wrap} />
    </div>
  )
}
function Paragraphs({ text, service }: { text: string; service?: ServiceDemo }) {
  const inline = (value: string) => renderInline(value, service)
  const blocks: ReactNode[] = []
  const parts = text.trim().split(/\n{2,}/)
  for (let i = 0; i < parts.length; i++) {
    const para = parts[i]
    if (/^#{1,3} /.test(para)) blocks.push(<h3 key={i}>{inline(para.replace(/^#+ /, ''))}</h3>)
    else if (para.startsWith('> '))
      blocks.push(<blockquote key={i}>{inline(para.slice(2))}</blockquote>)
    else if (/^[-*] /.test(para)) {
      blocks.push(
        <ul key={i}>
          {para.split(/\n(?=[-*] )/).map((line, n) => (
            <li key={n}>{inline(line.slice(2))}</li>
          ))}
        </ul>,
      )
    } else if (/^\d+\. /.test(para)) {
      const list = [para]
      while (/^\d+\. /.test(parts[i + 1] ?? '')) list.push(parts[++i])
      blocks.push(
        <ol key={i}>
          {list.map((item, j) => (
            <li key={j}>{inline(item.replace(/^\d+\. /, ''))}</li>
          ))}
        </ol>,
      )
    } else blocks.push(<p key={i}>{inline(para)}</p>)
  }
  return <>{blocks}</>
}
type Toast = (msg: string) => void
export function CopyButton({
  value,
  label,
  toast,
}: {
  value: string
  label: string
  toast: Toast
}) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      type="button"
      className="rr-control"
      title={label}
      aria-label={label}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value)
          setCopied(true)
          window.setTimeout(() => setCopied(false), 1600)
        } catch {
          toast('无法访问剪贴板，请选中内容后复制')
        }
      }}
    >
      {copied ? <Check size={16} color="var(--green)" /> : <Copy size={15} />}
    </button>
  )
}
type Props = { toast: Toast; thought?: string; duration?: string; withTools?: boolean }
export function ActivityTrace({
  toast,
  thought = reasoning,
  duration = '8 秒',
  withTools = true,
}: Props) {
  const [open, setOpen] = useState<'thought' | 'tools' | null>(null)
  const heading = (key: 'thought' | 'tools', icon: ReactNode, label: string) => (
    <button
      type="button"
      onClick={() => setOpen(open === key ? null : key)}
      aria-expanded={open === key}
    >
      {icon}
      {label}
      <ChevronDown size={13} />
    </button>
  )
  return (
    <section className="rr-activity" aria-label="执行过程">
      <div className="rr-disclosures">
        {heading('thought', <Brain size={16} />, '思考摘要 · ' + duration)}
        {withTools && heading('tools', <Blocks size={15} />, '调用工具 ' + calls.length + ' 次')}
      </div>
      {open === 'thought' && <div className="rr-thought">{thought}</div>}
      {open === 'tools' && (
        <div className="rr-calls">
          {calls.map(({ action, target, elapsed, input, output }, i) => {
            const Tool = [FileSearch, PenLine, Terminal, Camera][i]
            return (
              <details key={action}>
                <summary>
                  <Tool size={15} />
                  <b>{action}</b>
                  <code>
                    <SourceName target={target} />
                  </code>
                  <time>{elapsed}</time>
                  <Check aria-label="已完成" size={15} />
                  <ChevronDown size={13} />
                </summary>
                <div className="rr-call-body">
                  <div>
                    <code>{input}</code>
                    <CopyButton label={'复制' + action + '参数'} value={input} toast={toast} />
                  </div>
                  <pre>{output}</pre>
                </div>
              </details>
            )
          })}
        </div>
      )}
    </section>
  )
}

export function Code({ value, wrap }: { value: string; wrap: boolean }) {
  return (
    <pre className={'rr-code' + (wrap ? ' rr-wrapped' : '')} tabIndex={0}>
      {value.split('\n').map((line, i) => (
        <code key={i}>
          <span className="rr-n" aria-hidden>
            {i + 1}
          </span>
          <span>
            {line
              .split(/("[^"]*"|[A-Za-z]+(?==)|\{\d+\}|<\/?[A-Za-z]+|\/>|flowchart LR|-->|\[.*?\])/g)
              .map((v, j) =>
                j % 2 === 0 ? (
                  v
                ) : (
                  <span
                    key={j}
                    className={
                      v.startsWith('"') || v.startsWith('[')
                        ? 'rr-string'
                        : v.startsWith('{')
                          ? 'rr-num'
                          : v.endsWith('>') || v.startsWith('<') || v === 'flowchart LR'
                            ? 'rr-tag'
                            : 'rr-attr'
                    }
                  >
                    {v}
                  </span>
                ),
              )}
          </span>
        </code>
      ))}
    </pre>
  )
}
