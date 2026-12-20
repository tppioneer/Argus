import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import {
  FileText,
  FileTerminal,
  Copy,
  Check,
  Globe2,
  Monitor,
  ArrowUpRight,
  Clock3,
  Wifi,
} from 'lucide-react'
import { ToolIcon } from '../../../components/ui/ToolIcon'
import { openExternal, toolFor, toolName, type OpenPreferences } from '../../../services/openWith'
import { getValues } from '../../settings/preferences'
import { loopback, lan, type ServiceDemo } from './localSamples'
import { splitLinks, type LocalLink } from './links'
import hero from './orbit-hero.svg'
import './localLinks.css'

type Routing = { prefs: OpenPreferences; toast: (text: string) => void }
const Links = createContext<Routing | null>(null)
export function LinkProvider({
  toast,
  children,
}: {
  toast: Routing['toast']
  children: ReactNode
}) {
  const [prefs, set] = useState(getValues)
  useEffect(() => {
    const sync = () => set(getValues())
    window.addEventListener('argus:preferences', sync)
    return () => window.removeEventListener('argus:preferences', sync)
  }, [])
  return <Links.Provider value={{ prefs, toast }}>{children}</Links.Provider>
}

function CopyValue({ label, value }: { label: string; value: string }) {
  const [copied, change] = useState(false)
  const { toast } = useContext(Links)!
  return (
    <button
      type="button"
      className="lr-copy-small"
      title={copied ? '已复制' : label}
      aria-label={label}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value)
          change(true)
          window.setTimeout(() => change(false), 1600)
        } catch {
          toast('无法访问剪贴板')
        }
      }}
    >
      {copied ? <Check size={15} color="var(--green)" /> : <Copy size={15} />}
    </button>
  )
}

function Reference({ link, service }: { link: LocalLink; service?: ServiceDemo }) {
  const { prefs, toast } = useContext(Links)!
  const { target, label } = link
  const web = link.kind === 'web'
  const expired = service === 'expired'
  const tool = expired ? null : toolFor(link, prefs)
  const name = label === target && !web ? target.split(/[\\/]/).pop() : label
  const Icon = web ? Globe2 : /\.(ps1|bat|cmd|js|py|sh)$/i.test(target) ? FileTerminal : FileText
  const copyLabel = web ? '复制网址' : '复制路径'
  const action = tool ? '用 ' + toolName(tool, web) + ' 打开' : copyLabel
  const [hint, setHint] = useState<{ left: number; width: number; below: boolean } | null>(null)
  function describe(anchor: HTMLElement) {
    const parent = anchor.closest('.chat-scroll')!
    const area = parent.getBoundingClientRect()
    const pos = anchor.getBoundingClientRect()
    const width = Math.min(490, area.width - 32)
    const left = Math.max(area.left + 14, Math.min(pos.left - 8, area.right - width - 18))
    setHint({ left: left - pos.left, width, below: pos.top - area.top < 100 })
  }
  async function activate() {
    setHint(null)
    if (!tool) {
      try {
        await navigator.clipboard.writeText(target)
        toast(web ? '已复制网址' : '已复制文件路径')
      } catch {
        toast('无法访问剪贴板')
      }
      return
    }
    const message = await openExternal(target, tool, !!service)
    if (message) toast(message)
  }
  return (
    <span
      className="lr-anchor"
      onMouseEnter={(e) => describe(e.currentTarget)}
      onMouseLeave={() => setHint(null)}
      onFocus={(e) => describe(e.currentTarget)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setHint(null)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && hint) {
          e.stopPropagation()
          setHint(null)
        }
      }}
    >
      <button
        type="button"
        className={'lr-ref' + (web ? ' lr-url' : '') + (expired ? ' lr-gone' : '')}
        aria-description={action + ' · ' + target}
        onClick={activate}
      >
        <Icon size={15} />
        <span>{name}</span>
        {tool ? <ArrowUpRight size={13} /> : <Copy size={13} />}
      </button>
      {hint && (
        <span
          className={'lr-pop' + (hint.below ? ' lr-below' : '')}
          style={{ left: hint.left, maxWidth: hint.width }}
        >
          <span className="lr-info">
            <span>
              <span className="lr-tool">
                {tool && <ToolIcon tool={tool} size={16} />}
                {expired ? (web ? '服务已停止' : '临时文件已清理') + ' · ' : ''}
                {action}
              </span>
              <span className="lr-path">{target}</span>
            </span>
            {tool && <CopyValue label={copyLabel} value={target} />}
          </span>
        </span>
      )}
    </span>
  )
}

// A single target is actionable. Commands and code blocks remain untouched.
export function InlineCode({ text, service }: { text: string; service?: ServiceDemo }) {
  const parts = splitLinks(text)
  return parts.length === 1 && typeof parts[0] !== 'string' && parts[0].label === text ? (
    <Reference link={parts[0]} service={service} />
  ) : (
    <code>{text}</code>
  )
}

export function PastedText({ text }: { text: string }) {
  const parts = splitLinks(text)
  return parts.length === 1 && typeof parts[0] !== 'string' && parts[0].label === text ? (
    <Reference link={parts[0]} />
  ) : (
    text
  )
}

export function linkText(text: string, service?: ServiceDemo): ReactNode {
  return splitLinks(text).map((part, i) =>
    typeof part === 'string' ? part : <Reference key={i} link={part} service={service} />,
  )
}

export function LocalResults({ service }: { service: ServiceDemo }) {
  const {
    prefs: { webTool },
    toast,
  } = useContext(Links)!
  if (service === 'inline') return null
  const stopped = service === 'expired'
  const app = toolName(webTool, true)
  const hint = '用 ' + app + ' 打开'
  async function visit(url: string) {
    if (stopped) return
    const message = await openExternal(url, webTool, true)
    if (message) toast(message)
  }
  return (
    <section className="lr-results" aria-label="临时文件和网站">
      <div className="lr-note">
        <Clock3 size={14} />
        {stopped
          ? '两个临时文件均已清理，点击文件名可复制原路径。'
          : '两个文件都在临时目录。点击脚本可在编辑器中查看。'}
      </div>
      <div className={'lr-service' + (stopped ? ' lr-stopped' : '')}>
        <header>
          <Globe2 size={17} />
          <strong>Orbit Web</strong>
          <span className="lr-status">
            <i />
            {stopped ? '已停止' : '运行中'}
          </span>
          {!stopped && (
            <button
              type="button"
              className="lr-source"
              onClick={() => visit(loopback)}
              title={hint + '本机地址'}
            >
              <ToolIcon tool={webTool} size={16} />
              {hint}
              <ArrowUpRight size={13} />
            </button>
          )}
        </header>
        <div className="lr-site">
          <button
            className="lr-cover"
            type="button"
            disabled={stopped}
            onClick={() => visit(loopback)}
            aria-label={stopped ? '服务已停止' : hint + '本机网站'}
          >
            <img alt="" src={hero} />
          </button>
          <div className="lr-lines">
            {(service === 'lan' ? [loopback, lan] : [loopback]).map((target) => {
              const local = target === loopback
              const Icon = local ? Monitor : Wifi
              return (
                <div className="lr-lineitem" key={target}>
                  <span>
                    <Icon size={14} />
                    {local ? '本机' : '局域网'}
                  </span>
                  <button
                    type="button"
                    title={stopped ? '服务已停止' : hint}
                    disabled={stopped}
                    className="lr-host"
                    onClick={() => visit(target)}
                  >
                    {target}
                    {!stopped && <ArrowUpRight size={14} />}
                  </button>
                  <CopyValue label={local ? '复制本机地址' : '复制局域网地址'} value={target} />
                </div>
              )
            })}
            {service !== 'lan' && (
              <span className="lr-scope">
                {stopped ? '服务已结束，地址不可用。' : '仅限当前电脑访问'}
              </span>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
