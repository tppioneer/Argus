import { useState, useRef, useLayoutEffect, type ReactNode } from 'react'
import {
  ChartLine,
  CodeXml,
  Image,
  Workflow,
  Maximize2,
  X,
  Download,
  ZoomIn,
  ZoomOut,
  WrapText,
  Table2,
  Braces,
  FileCode2,
} from 'lucide-react'
import { Chart, Flow } from './Figures'
import { before, after, source, diagram, type Report, type View } from './samples'
import { SourceName } from './LocalLinks'
import { CopyButton, Code } from './MessageBody'
import hero from './orbit-hero.svg'

const views = {
  chart: { label: '图表', title: '首屏加载时间', icon: ChartLine },
  code: { label: '代码', title: 'Hero.tsx', icon: CodeXml },
  image: { label: '图片', title: 'home.svg', icon: Image },
  flow: { label: '流程图', title: '首屏加载流程', icon: Workflow },
} as const
const types = Object.keys(views) as View[]
const csv =
  '轮次,优化前 (s),优化后 (s)\r\n' +
  before.map((v, i) => [i + 1, v.toFixed(2), after[i].toFixed(2)].join(',')).join('\r\n')
function download(view: View) {
  const a = document.createElement('a')
  a.download = { chart: 'lcp.csv', image: 'home.svg', code: 'Hero.tsx', flow: '首屏加载流程.mmd' }[
    view
  ]
  const text = { chart: '\uFEFF' + csv, image: '', code: source, flow: diagram }[view]
  a.href =
    view === 'image'
      ? hero
      : URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }))
  a.click()
  if (view !== 'image') setTimeout(() => URL.revokeObjectURL(a.href), 1500)
}
function Viewer({
  children,
  close,
  title,
}: {
  children: ReactNode
  close: () => void
  title: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className="rr-viewer"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      {children}
    </dialog>
  )
}

export function Artifacts({ report, toast }: { report: Report; toast: (msg: string) => void }) {
  const [view, setView] = useState<View>(report === 'overview' ? 'chart' : report)
  const [expanded, expand] = useState(false)
  const [mode, changeMode] = useState({ code: false, chart: false, flow: false, image: false })
  const [zoom, magnify] = useState(1)
  const alt = mode[view]
  const toggle = () => changeMode({ ...mode, [view]: !alt })
  if (!types.includes(view)) return null
  const { title, icon: Icon } = views[view]
  const close = () => {
    expand(false)
    magnify(1)
  }
  const chart = view === 'chart',
    image = view === 'image',
    code = view === 'code',
    flow = view === 'flow'
  const showSource = code || (flow && alt)
  const action = (label: string, graphic: ReactNode, onClick: () => void, selected?: boolean) => (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={selected}
      className="rr-control"
      onClick={onClick}
    >
      {graphic}
    </button>
  )
  function panel(big: boolean) {
    return (
      <section
        className={'rr-art rr-' + view + '-view' + (big ? '' : ' rr-embedded')}
        aria-label={title}
      >
        <header className="rr-bar">
          {!big && report === 'overview' ? (
            <div className="rr-tabs" role="group" aria-label="查看结果">
              {types.map((key) => {
                const { icon: Glyph, label } = views[key]
                return (
                  <button
                    type="button"
                    key={key}
                    aria-pressed={key === view}
                    onClick={() => setView(key)}
                  >
                    <Glyph size={16} />
                    <span>{label}</span>
                  </button>
                )
              })}
            </div>
          ) : (
            <strong>
              <Icon size={17} />
              {title}
            </strong>
          )}
          <div className="rr-actions">
            {big && image && (
              <>
                {action('缩小', <ZoomOut size={16} />, () => magnify(Math.max(1, zoom - 0.25)))}
                <button className="rr-pct" title="适合窗口" onClick={() => magnify(1)}>
                  {Math.round(zoom * 100)}%
                </button>
                {action('放大', <ZoomIn size={16} />, () => magnify(Math.min(3, zoom + 0.25)))}
              </>
            )}
            {chart &&
              action(
                alt ? '查看折线图' : '查看数据表',
                alt ? <ChartLine size={16} /> : <Table2 size={16} />,
                toggle,
                alt,
              )}
            {flow &&
              action(
                alt ? '查看流程图' : '查看 Mermaid 源码',
                alt ? <Workflow size={16} /> : <Braces size={16} />,
                toggle,
                alt,
              )}
            {code && action('自动换行', <WrapText size={16} />, toggle, alt)}
            {(code || flow) && (
              <CopyButton
                value={code ? source : diagram}
                label={code ? '复制代码' : '复制 Mermaid 源码'}
                toast={toast}
              />
            )}
            {(image || chart || big) &&
              action(
                '下载' + (chart ? ' CSV' : image ? '图片' : code ? '代码' : '流程图源码'),
                <Download size={16} />,
                () => download(view),
              )}
            {big
              ? action('关闭预览', <X size={18} />, close)
              : action('放大查看' + views[view].label, <Maximize2 size={15} />, () => expand(true))}
          </div>
        </header>
        <div className="rr-stage">
          {chart && <Chart data={alt} />}
          {showSource && (
            <div className="rr-source">
              <div className="rr-path">
                <FileCode2 size={15} />
                {code ? (
                  <SourceName target="src/home/Hero.tsx" beforeOpen={big ? close : undefined} />
                ) : (
                  '首屏加载流程.mmd'
                )}
                <span>{code ? 'TSX' : 'Mermaid'}</span>
              </div>
              <Code value={code ? source : diagram} wrap={code ? mode.code : true} />
            </div>
          )}
          {image && (
            <div className="rr-imgarea">
              <button
                type="button"
                title={big ? '切换缩放比例' : '放大图片'}
                aria-label={big ? '切换缩放比例' : '打开首页截图'}
                className="rr-image"
                onClick={() => (big ? magnify(zoom === 1 ? 1.5 : 1) : expand(true))}
                style={{
                  width: big ? zoom * 100 + '%' : '100%',
                  cursor: big && zoom > 1 ? 'zoom-out' : 'zoom-in',
                }}
              >
                <img
                  src={hero}
                  alt="Orbit 首页，落日照亮湖面与层叠山峰，左侧是旅行标题和按钮"
                  width={1440}
                  height={640}
                />
              </button>
            </div>
          )}
          {flow && !alt && <Flow />}
        </div>
        {image && (
          <footer>
            首页首屏 <span>home.svg　·　1440 × 640</span>
          </footer>
        )}
        {flow && !alt && (
          <footer>
            浏览器选择一张合适的封面图，再优先加载。<span>Mermaid</span>
          </footer>
        )}
      </section>
    )
  }
  return (
    <>
      {panel(false)}
      {expanded && (
        <Viewer title={title} close={close}>
          {panel(true)}
        </Viewer>
      )}
    </>
  )
}
