import type { Root, Element } from 'hast'
import { CopyText, MessageLink, MessageBlock, MessageImage } from './MessageParts.js'
import { Children, createContext, isValidElement, useContext, type ReactNode } from 'react'
const embedded = /^data:image\/(?:png|jpeg|gif|webp);base64,[a-z0-9+/=]+$/i
import Markdown, { defaultUrlTransform } from 'react-markdown'
import gfm from 'remark-gfm'
import { X, Maximize2, Minimize2 } from 'lucide-react'
import { sourceLanguage } from '../client/sources.js'
import { SourceLines } from './Inspector.js'
import { Dialog } from './Controls.js'
import { memo, useLayoutEffect, useRef, useState } from 'react'
export type CodePage = { Path: string; Text: string; Line?: number; External?: boolean }
const link =
  /((?:https?:\/\/|(?:localhost|(?:\d{1,3}\.){3}\d{1,3}):\d+)[^\s<>"，。！？）]*|(?:[A-Za-z]:)?[\w\p{L}\p{N}@./\\-]+\.(?:go|tsx?|jsx?|mjs|cjs|py|java|kt|rs|c|h|cpp|hpp|cs|ps1|json|sql|sh|css|html|ya?ml|md)\b(?:#L\d+(?:-L?\d+)?|:\d+(?::\d+)?)?)/giu
// Attach citations to the rendered ending, never to the Markdown source.
// Keep links and emphasis intact, including punctuation after a formatted word.
function attachCitations() {
  return (tree: Root) => {
    let parent: Root | Element = tree
    while (true) {
      // Lists and quotes can end in a formatting newline in the HTML tree.
      const end: Root['children'][number] | undefined = [...parent.children]
        .reverse()
        .find((child) => child.type !== 'text' || child.value.trim())
      if (end?.type !== 'element' || !['ul', 'ol', 'li', 'blockquote', 'p'].includes(end.tagName))
        break
      parent = end
    }
    const tail: Element = {
      type: 'element',
      tagName: 'span',
      properties: { dataCitationTail: true },
      children: [],
    }
    if (parent.type === 'element' && (parent.tagName === 'p' || parent.tagName === 'li')) {
      const last = parent.children.at(-1)
      if (last?.type === 'text') {
        const suffix =
          last.value.match(
            /(?:[\p{Script=Han}]{1,4}|[\p{Script=Latin}\p{Number}_-]{1,14})?[\p{Punctuation}]{0,4}$/u,
          )?.[0] ?? ''
        if (suffix) {
          last.value = last.value.slice(0, -suffix.length)
          tail.children.unshift({ type: 'text', value: suffix })
          if (!last.value) parent.children.pop()
        }
      }
      const previous = parent.children.at(-1)
      if (
        previous?.type === 'element' &&
        ['strong', 'em', 'code', 'a', 'del'].includes(previous.tagName)
      ) {
        parent.children.pop()
        tail.children.unshift(previous)
      }
    }
    parent.children.push(tail)
  }
}

export function linkedText(value: ReactNode, visit?: (path: string) => void): ReactNode {
  if (!visit) return value
  if (typeof value === 'string') {
    return value.split(link).map((t, i) =>
      i % 2 ? (
        <MessageLink key={i} value={t} visit={visit}>
          {t}
        </MessageLink>
      ) : (
        t
      ),
    )
  }
  return Array.isArray(value)
    ? value.map((x, i) => (typeof x === 'string' ? <span key={i}>{linkedText(x, visit)}</span> : x))
    : value
}

type ReplyProps = {
  citations?: ReactNode
  text: string
  visit?: (path: string) => void
  streaming?: boolean
}

// The transcript keeps the full stream. For a long, unfinished answer coalesce
// Markdown parsing (including large tables) while more chunks are arriving.
// A final reply bypasses the timer, even when the last update is very short.
export const LiveReply = memo(function LiveReply(props: ReplyProps) {
  if (props.streaming && props.text.length > 4096) return <LongStream {...props} />
  return <MarkdownReply {...props} />
})

function LongStream(props: ReplyProps) {
  const [rendered, display] = useState(props.text)
  const latest = useRef(props.text)
  const timer = useRef<number | undefined>(undefined)
  useLayoutEffect(() => {
    latest.current = props.text
    if (timer.current === undefined && props.text !== rendered) {
      timer.current = window.setTimeout(() => {
        timer.current = undefined
        display(latest.current)
      }, 80)
    }
  }, [props.text, rendered])
  useLayoutEffect(() => () => window.clearTimeout(timer.current), [])
  return <MarkdownReply {...props} text={rendered} />
}

const InsideLink = createContext(false)

function InlineValue({ value, visit }: { value: string; visit?: ReplyProps['visit'] }) {
  if (useContext(InsideLink)) return <code>{value}</code>
  // Preserve real links, including file references with their line number.
  const path = /^(?:[a-z]:[\\/]|\\\\|~[\\/]|[.]{1,2}[\\/]|[/])/i.test(value)
  const file =
    /^(?:[a-z]:[\\/])?[^<>|"\r\n]+\.(?:go|tsx?|jsx?|mjs|cjs|py|java|kt|rs|c|h|cpp|hpp|cs|ps1|json|sql|sh|css|html|ya?ml|md)(?:#L\d+(?:-L?\d+)?|:\d+(?::\d+)?)?$/i.test(
      value,
    )
  if (
    visit &&
    ((file && (path || !/\s/.test(value))) ||
      /^(?:https?:\/\/|localhost:|(?:\d{1,3}\.){3}\d{1,3}:)\S+$/i.test(value))
  )
    return (
      <code>
        <MessageLink value={value} visit={visit}>
          {value}
        </MessageLink>
      </code>
    )
  return (
    <span className="literal-copy">
      <code>{value}</code>
      <CopyText value={value} label={path ? '复制路径' : '复制行内代码'} />
    </span>
  )
}

const MarkdownReply = memo(function MarkdownReply({
  text,
  visit,
  streaming,
  citations,
}: ReplyProps) {
  const componentsCode = ({ children }: { children?: ReactNode }) => (
    <InlineValue value={String(children)} visit={visit} />
  )
  const pieces = (value: ReactNode) => linkedText(value, visit)
  return (
    <article className="live-rich">
      <Markdown
        skipHtml
        urlTransform={(value, key) =>
          key === 'href' && /^[a-z]:(?:[\\/]|%5c)/i.test(value)
            ? value.replace(/%5c/gi, '\\')
            : key === 'src' && value.length < 4000000 && embedded.test(value)
              ? value
              : defaultUrlTransform(value)
        }
        remarkPlugins={[gfm]}
        rehypePlugins={citations ? [attachCitations] : undefined}
        components={{
          span: ({ node, children }) =>
            node?.properties.dataCitationTail ? (
              <span className="citation-tail">
                {children}
                {citations}
              </span>
            ) : (
              <span>{children}</span>
            ),
          a: ({ href, children }) =>
            href ? (
              <MessageLink value={href} visit={visit}>
                <InsideLink.Provider value={true}>{children}</InsideLink.Provider>
              </MessageLink>
            ) : (
              children
            ),
          img: ({ src, alt }) =>
            typeof src === 'string' && src ? (
              embedded.test(src) ? (
                <MessageImage src={src} alt={alt || '图片'} />
              ) : (
                <MessageLink value={src} visit={visit}>
                  {alt || '打开图片'}
                </MessageLink>
              )
            ) : (
              alt
            ),
          table: ({ children }) => (
            <div className="reply-table" tabIndex={0} role="region" aria-label="回答表格">
              <table>{children}</table>
            </div>
          ),
          p: ({ node, children }) => {
            const first = node?.children[0]
            const literal =
              node?.children.length === 1 && first?.type === 'element' && first.tagName === 'code'
            return <p className={literal ? 'value-line' : undefined}>{pieces(children)}</p>
          },
          li: ({ node: _node, children, ...props }) => <li {...props}>{pieces(children)}</li>,
          td: ({ node: _node, children, ...props }) => <td {...props}>{pieces(children)}</td>,
          code: componentsCode,
          pre: ({ node, children }) => {
            const child = node?.children[0]
            const meta = child?.type === 'element' ? child.data?.meta : undefined
            const filename =
              typeof meta === 'string'
                ? meta.match(/^(?:title=|filename=)?["']?([^"'\s]+\.[A-Za-z0-9]+)["']?$/)?.[1]
                : undefined
            const code = Children.toArray(children)[0]
            if (!isValidElement<{ className?: string; children: ReactNode }>(code))
              return <pre>{children}</pre>
            return (
              <MessageBlock
                filename={filename}
                streaming={streaming}
                lang={code.props.className?.replace(/^language-/, '') || ''}
                text={String(code.props.children).replace(/\n$/, '')}
              />
            )
          },
        }}
      >
        {text}
      </Markdown>
    </article>
  )
})
export function CodePreview({
  page,
  close,
  back,
}: {
  page: CodePage
  close: () => void
  back: boolean
}) {
  const [wide, set] = useState(false)
  const body = (
    <section className="inspector live-diff">
      <header>
        {back && <button onClick={close}>文件变更</button>}
        <b>代码 · 只读</b>
        <button aria-label={wide ? '退出放大' : '放大查看'} onClick={() => set(!wide)}>
          {wide ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
        </button>
        <button aria-label="关闭代码" onClick={close}>
          <X size={15} />
        </button>
      </header>
      <div className="source-path">
        {page.Path} · {sourceLanguage(page.Path)}
      </div>
      <SourceLines
        key={page.Path + '#' + page.Line}
        initialLine={page.Line}
        text={page.Text}
        language={sourceLanguage(page.Path)}
      />
    </section>
  )
  return wide ? (
    <Dialog custom title="代码" close={() => set(false)}>
      {body}
    </Dialog>
  ) : (
    body
  )
}
