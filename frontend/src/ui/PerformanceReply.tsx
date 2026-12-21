import { useRef, useState, type ReactNode } from 'react'
import {
  Brain,
  Blocks,
  Check,
  ChartLine,
  ChevronDown,
  CodeXml,
  Copy,
  Download,
  FileCode2,
  Image,
  Maximize2,
  Table2,
  Workflow,
  WrapText,
  ZoomIn,
  ZoomOut,
  Braces,
  FileSearch,
  FilePen,
  Terminal,
  Camera,
} from 'lucide-react'
import type {
  PerformanceReply as Result,
  Message,
  OpenWith,
  SourceReference,
} from '../contracts/argus.js'
import { csv, mermaid } from '../client/performance.js'
import { Chart, Flow } from './PerformanceFigures.js'
import { highlight } from './Inspector.js'
import { ReplyBody } from './ReplyBody.js'
import { Dialog } from './Controls.js'
import orbit from './orbit-v1.svg'
import './performance.css'

function Action({
  label,
  click,
  active,
  children,
}: {
  label: string
  click: () => void
  active?: boolean
  children: ReactNode
}) {
  return (
    <button title={label} aria-label={label} aria-pressed={active} onClick={click}>
      {children}
    </button>
  )
}

function SelectText({ text, label }: { text: string; label: string }) {
  const field = useRef<HTMLTextAreaElement>(null)
  const [visible, toggle] = useState(false)
  function select() {
    toggle(true)
    requestAnimationFrame(() => field.current?.select())
  }
  return (
    <div className="artifact-copy">
      <Action label={label} click={select}>
        <Copy size={15} />
      </Action>
      {visible && (
        <div>
          <span>已选中，按 Ctrl+C 复制</span>
          <textarea
            ref={field}
            readOnly
            aria-label={label + '内容'}
            value={text}
            onBlur={() => toggle(false)}
          />
        </div>
      )}
    </div>
  )
}

function Trace({ data, reveal }: { data: Result; reveal: (index: number) => void }) {
  const [summary, toggle] = useState(false),
    [tools, expand] = useState(false)
  return (
    <div className="work-trace">
      <div>
        <button aria-expanded={summary} onClick={() => toggle(!summary)}>
          <Brain size={16} />
          思考摘要 · {data.seconds} 秒<ChevronDown size={13} />
        </button>
        <button aria-expanded={tools} onClick={() => expand(!tools)}>
          <Blocks size={16} />
          调用工具 {data.tools.length} 次<ChevronDown size={13} />
        </button>
      </div>
      {summary && <blockquote>{data.summary}</blockquote>}
      {tools && (
        <div className="trace-tools">
          {data.tools.map((tool, i) => (
            <Tool key={i} tool={tool} reveal={reveal} />
          ))}
        </div>
      )}
    </div>
  )
}

function Tool({
  tool,
  reveal,
}: {
  tool: Result['tools'][number]
  reveal: (index: number) => void
}) {
  const [expanded, toggle] = useState(false)
  const { source, name, target } = tool
  const Icon = { 读取文件: FileSearch, 编辑文件: FilePen, 截取页面: Camera }[name] ?? Terminal
  return (
    <div>
      <div className="trace-row">
        <button
          aria-label={name + '详情'}
          aria-expanded={expanded}
          onClick={() => toggle(!expanded)}
        >
          <Icon size={15} />
          {name}
        </button>
        {source === undefined ? (
          <code>{target}</code>
        ) : (
          <button className="trace-path" onClick={() => reveal(source)}>
            {target}
          </button>
        )}
        <button
          aria-label={name + '耗时与输出'}
          aria-expanded={expanded}
          onClick={() => toggle(!expanded)}
        >
          {tool.seconds} 秒<Check size={15} />
          <ChevronDown size={13} />
        </button>
      </div>
      {expanded && (
        <div className="trace-output">
          <div>
            <code>{tool.args}</code>
            <SelectText label="复制调用参数" text={tool.args} />
          </div>
          <pre>{tool.output}</pre>
        </div>
      )}
    </div>
  )
}

const tabs = [
  { label: '图表', Icon: ChartLine },
  { label: '代码', Icon: CodeXml },
  { label: '图片', Icon: Image },
  { label: '流程图', Icon: Workflow },
] as const
type Tab = (typeof tabs)[number]['label']
function Source({
  text,
  wrap,
  open,
  path,
}: {
  text: string
  wrap: boolean
  open?: () => void
  path: string
}) {
  const language = open ? 'TSX' : 'Mermaid'
  return (
    <div className="artifact-code">
      <div>
        <FileCode2 size={15} />
        {open ? <button onClick={open}>{path}</button> : path}
        <span>{language}</span>
      </div>
      <pre className={wrap ? 'wrapped' : ''} tabIndex={0}>
        {text.split('\n').map((line, i) => (
          <code key={i}>
            <span>{i + 1}</span>
            <span>{highlight(line, language)}</span>
          </code>
        ))}
      </pre>
    </div>
  )
}
function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 30000)
}

function Results({
  data,
  file,
  reveal,
}: {
  data: Result
  file: SourceReference
  reveal: () => void
}) {
  const [tab, choose] = useState<Tab>('图表')
  const [table, swap] = useState(false),
    [wrap, fold] = useState(false),
    [source, code] = useState(false)
  const [large, expand] = useState(false),
    [scale, zoom] = useState(100)
  const image = { 'orbit-v1': orbit }[data.image]
  const flow = mermaid(data)
  const title =
    tab === '图片'
      ? 'home.svg'
      : tab === '流程图'
        ? '首屏加载流程'
        : tab === '代码'
          ? file.path
          : '首屏最大内容绘制 · LCP'
  function close() {
    expand(false)
    zoom(100)
  }
  function viewCode() {
    if (large) close()
    requestAnimationFrame(reveal)
  }
  function body(full: boolean) {
    return (
      <div className={'artifact' + (full ? ' expanded' : '')}>
        <div className="artifact-bar">
          {!full && (
            <div className="artifact-tabs" role="group" aria-label="回复结果">
              {tabs.map(({ label, Icon }) => (
                <button key={label} aria-pressed={tab === label} onClick={() => choose(label)}>
                  <Icon size={16} />
                  {label}
                </button>
              ))}
            </div>
          )}
          <div className="artifact-actions">
            {tab === '图表' && (
              <>
                <Action
                  label={table ? '查看折线图' : '查看数据表'}
                  click={() => swap(!table)}
                  active={table}
                >
                  {table ? <ChartLine size={16} /> : <Table2 size={16} />}
                </Action>
                <Action
                  label="下载 CSV"
                  click={() =>
                    download('lcp.csv', '\uFEFF' + csv(data.runs), 'text/csv;charset=utf-8')
                  }
                >
                  <Download size={16} />
                </Action>
              </>
            )}
            {tab === '代码' && (
              <>
                <Action label="自动换行" active={wrap} click={() => fold(!wrap)}>
                  <WrapText size={16} />
                </Action>
                <SelectText label="复制代码" text={file.text ?? ''} />
              </>
            )}
            {tab === '图片' && (
              <>
                {full && (
                  <>
                    <Action label="缩小图片" click={() => zoom(Math.max(50, scale - 25))}>
                      <ZoomOut size={16} />
                    </Action>
                    <button onClick={() => zoom(100)} title="重置缩放">
                      {scale}%
                    </button>
                    <Action label="放大图片" click={() => zoom(Math.min(300, scale + 25))}>
                      <ZoomIn size={16} />
                    </Action>
                  </>
                )}
                <a href={image} download="home.svg" aria-label="下载图片" title="下载图片">
                  <Download size={16} />
                </a>
              </>
            )}
            {tab === '流程图' && (
              <>
                <Action
                  label={source ? '查看流程图' : '查看 Mermaid 源码'}
                  active={source}
                  click={() => code(!source)}
                >
                  {source ? <Workflow size={16} /> : <Braces size={16} />}
                </Action>
                <SelectText label="复制 Mermaid" text={flow} />
                {source && (
                  <Action
                    label="下载 Mermaid"
                    click={() => download('首屏加载流程.mmd', flow, 'text/plain;charset=utf-8')}
                  >
                    <Download size={16} />
                  </Action>
                )}
              </>
            )}
            {!full && (
              <Action label={'放大' + tab} click={() => expand(true)}>
                <Maximize2 size={16} />
              </Action>
            )}
          </div>
        </div>
        {tab === '图表' && <Chart data={data} table={table} />}
        {tab === '代码' && (
          <Source text={file.text ?? ''} wrap={wrap} open={viewCode} path={file.path} />
        )}
        {tab === '图片' && (
          <>
            <div className="artifact-image">
              {full ? (
                <img src={image} alt="首屏封面大图" style={{ width: scale + '%' }} />
              ) : (
                <button onClick={() => expand(true)}>
                  <img src={image} alt="查看首屏封面大图" />
                </button>
              )}
            </div>
            <div className="artifact-caption">
              首页首屏<span>home.svg　·　1440 × 640</span>
            </div>
          </>
        )}
        {tab === '流程图' &&
          (source ? (
            <Source text={flow} wrap={true} path="首屏加载流程.mmd" />
          ) : (
            <>
              <Flow data={data} />
              <div className="artifact-caption">
                浏览器选择一张合适的封面图，再优先加载。<span>Mermaid</span>
              </div>
            </>
          ))}
      </div>
    )
  }
  return (
    <>
      {body(false)}
      {large && (
        <Dialog title={title} close={close}>
          {body(true)}
        </Dialog>
      )}
    </>
  )
}

function inline(line: string) {
  return line
    .split(/(\*\*[^*]+\*\*|`[^`]+`)/)
    .map((part, i) =>
      part.startsWith('**') ? (
        <strong key={i}>{part.slice(2, -2)}</strong>
      ) : part.startsWith('`') ? (
        <code key={i}>{part.slice(1, -1)}</code>
      ) : (
        part
      ),
    )
}
function Explanation({ text }: { text: string }) {
  const lines = text.split('\n')
  const elements: ReactNode[] = []
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!
    if (line.startsWith('## ')) elements.push(<h4 key={i}>{inline(line.slice(3))}</h4>)
    else if (line.startsWith('> '))
      elements.push(<blockquote key={i}>{inline(line.slice(2))}</blockquote>)
    else if (/^\d+\. /.test(line)) {
      const start = i
      while (/^\d+\. /.test(lines[i + 1] ?? '')) i++
      elements.push(
        <ol key={start}>
          {lines.slice(start, i + 1).map((s, j) => (
            <li key={j}>{inline(s.replace(/^\d+\. /, ''))}</li>
          ))}
        </ol>,
      )
    } else elements.push(<p key={i}>{inline(line)}</p>)
  }
  return <div className="reply-explanation">{elements}</div>
}

export function AgentReply({
  message,
  apps,
  reveal,
  active,
  streaming,
  children,
}: {
  message: Message
  apps?: OpenWith
  reveal: (index: number) => void
  active?: number
  streaming?: boolean
  children?: ReactNode
}) {
  const { rich, sources } = message
  if (typeof rich === 'object' && rich.kind === 'explanation' && message.text)
    return <Explanation text={message.text} />
  if (!streaming && typeof rich === 'object' && rich.kind === 'performance') {
    const file = sources?.[0]
    return (
      <div className="performance-reply">
        <Trace data={rich} reveal={reveal} />
        <ReplyBody message={{ text: message.text }} apps={apps} />
        {file && <Results data={rich} file={file} reveal={() => reveal(0)} />}
      </div>
    )
  }
  return (
    <ReplyBody streaming={streaming} message={message} apps={apps} active={active} reveal={reveal}>
      {children}
    </ReplyBody>
  )
}
