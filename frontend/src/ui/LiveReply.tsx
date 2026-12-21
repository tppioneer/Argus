import Markdown from 'react-markdown'
import gfm from 'remark-gfm'
import { X, Maximize2, Minimize2 } from 'lucide-react'
import { sourceLanguage } from '../client/sources.js'
import { highlight, SourceLines } from './Inspector.js'
import { Dialog } from './Controls.js'
import { useState } from 'react'
export type CodePage = { Path: string; Text: string; External?: boolean }
const link =
  /((?:https?:\/\/|(?:localhost|(?:\d{1,3}\.){3}\d{1,3}):\d+)[^\s<>"，。！？）]*|(?:[A-Za-z]:)?[\w@./\\-]+\.(?:go|tsx?|jsx?|mjs|cjs|py|java|kt|rs|c|h|cpp|hpp|cs|ps1|json|sql|sh|css|html|ya?ml|md)\b)/gi
export function LiveReply({ text, visit }: { text: string; visit: (path: string) => void }) {
  const pieces = (v: React.ReactNode): React.ReactNode =>
    typeof v === 'string'
      ? v.split(link).map((t, i) =>
          i % 2 ? (
            <button key={i} className="guide" onClick={() => visit(t)}>
              {t}
            </button>
          ) : (
            t
          ),
        )
      : Array.isArray(v)
        ? v.map((x, i) => <span key={i}>{typeof x === 'string' ? pieces(x) : x}</span>)
        : v
  return (
    <article className="live-rich">
      <Markdown
        skipHtml
        remarkPlugins={[gfm]}
        components={{
          a: ({ href, children }) => (
            <button className="guide" onClick={() => href && visit(decodeURI(href))}>
              {children}
            </button>
          ),
          img: ({ src, alt }) => (
            <button className="guide" onClick={() => typeof src === 'string' && visit(src)}>
              {alt || '打开图片'}
            </button>
          ),
          table: ({ children }) => (
            <div className="reply-table" tabIndex={0} role="region" aria-label="回答表格">
              <table>{children}</table>
            </div>
          ),
          p: ({ children }) => <p>{pieces(children)}</p>,
          code: ({ children, className }) => {
            const v = String(children)
            return (
              <code>
                {className || v.includes('\n')
                  ? v.split('\n').map((line, i) => (
                      <span key={i}>
                        {highlight(line, 'code')}
                        {'\n'}
                      </span>
                    ))
                  : pieces(v)}
              </code>
            )
          },
          pre: ({ children }) => <pre>{children}</pre>,
        }}
      >
        {text}
      </Markdown>
    </article>
  )
}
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
      <SourceLines text={page.Text} language={sourceLanguage(page.Path)} />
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
