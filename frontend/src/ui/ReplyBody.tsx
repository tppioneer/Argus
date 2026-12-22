import { LiveReply } from './LiveReply.js'
import { useRef, useState, type ReactNode } from 'react'
import {
  ArrowUpRight,
  Clock3,
  Copy,
  FileCode2,
  FileText,
  Globe2,
  Info,
  Monitor,
  PanelRightOpen,
  Wifi,
} from 'lucide-react'
import type { Message, OpenWith } from '../contracts/argus.js'
import { defaults } from '../client/actions.js'
import { previewNotice, replyParts } from '../client/links.js'
import './reply-links.css'

type LinkPart = Extract<ReturnType<typeof replyParts>[number], { target: string }>

function CopyValue({
  label,
  value,
  select,
}: {
  label: string
  value: string
  select: (value: string) => void
}) {
  return (
    <button
      className="link-copy"
      aria-label={label}
      title={label + ' · 选中后按 Ctrl+C'}
      onClick={() => select(value)}
    >
      <Copy size={14} />
    </button>
  )
}

function Reference({
  part,
  apps,
  expired,
  select,
  open,
}: {
  part: LinkPart
  apps: OpenWith
  expired: boolean
  select: (s: string) => void
  open: () => void
}) {
  const { target, label, kind } = part
  const ref = useRef<HTMLSpanElement>(null)
  const [dismissed, dismiss] = useState(false)
  function position() {
    dismiss(false)
    const host = ref.current
    const area = host?.closest('.reader')?.getBoundingClientRect()
    const info = host?.querySelector<HTMLElement>('.link-info')
    if (!host || !area || !info) return
    const rect = host.getBoundingClientRect()
    const x = Math.max(area.left + 12, Math.min(rect.left, area.right - info.offsetWidth - 12))
    info.style.left = x - rect.left + 'px'
    info.classList.toggle('under', rect.top - area.top < info.offsetHeight + 10)
  }
  const Icon = kind === 'web' ? Globe2 : kind === 'source' ? FileCode2 : FileText
  const Action = expired ? Clock3 : kind === 'source' ? PanelRightOpen : ArrowUpRight
  const hint = expired
    ? kind === 'web'
      ? '服务已停止'
      : '临时文件已清理'
    : kind === 'source'
      ? '在右侧只读查看'
      : '用 ' + apps[kind] + ' 打开'
  return (
    <span
      className="link-reference"
      ref={ref}
      data-dismissed={dismissed}
      onMouseEnter={position}
      onFocus={position}
      onClick={() => dismiss(true)}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !dismissed) {
          event.stopPropagation()
          dismiss(true)
        }
      }}
    >
      <button
        className={'reply-link ' + (kind === 'source' ? 'internal' : 'external')}
        aria-disabled={expired}
        onClick={() => (expired ? select(target) : open())}
      >
        <Icon size={14} />
        {label}
        <Action size={12} />
      </button>
      <span className="link-info">
        <span>
          <b>
            <Icon size={14} />
            {hint}
          </b>
          <span>{target}</span>
        </span>
        <CopyValue
          label={kind === 'web' ? '复制网址' : '复制' + label + '路径'}
          value={target}
          select={select}
        />
      </span>
    </span>
  )
}

function SiteCard({
  site,
  browser,
  select,
  open,
}: {
  site: NonNullable<Message['site']>
  browser: string
  select: (value: string) => void
  open: (url: string) => void
}) {
  const addresses = [{ name: '本机', value: site.local, Icon: Monitor }]
  if (site.lan) addresses.push({ name: '局域网', value: site.lan, Icon: Wifi })
  return (
    <div className={'site-card' + (site.stopped ? ' stopped' : '')}>
      <div className="site-heading">
        <Globe2 size={16} />
        <strong>{site.name}</strong>
        <small>{site.stopped ? '已停止' : '运行中 · 模拟'}</small>
        {!site.stopped && (
          <button onClick={() => open(site.local)}>
            用 {browser} 打开 <ArrowUpRight size={13} />
          </button>
        )}
      </div>
      <div className="site-body">
        <div className="site-thumbnail" role="img" aria-label="本地网站示例缩略图">
          <span>Orbit</span>
          <strong>
            Beyond
            <br />
            the usual.
          </strong>
        </div>
        <div className="site-urls">
          {addresses.map(({ name, value, Icon }) => (
            <div key={name}>
              <span>
                <Icon size={14} />
                {name}
              </span>
              <button className="site-url" disabled={site.stopped} onClick={() => open(value)}>
                {value}
                {!site.stopped && <ArrowUpRight size={13} />}
              </button>
              <CopyValue label={'复制' + name + '地址'} value={value} select={select} />
            </div>
          ))}
          {site.stopped && <small>服务已结束，地址不可用。</small>}
        </div>
      </div>
    </div>
  )
}

export function ReplyBody({
  streaming,
  message,
  apps = defaults,
  reveal,
  active,
  children,
}: {
  streaming?: boolean
  message: Pick<Message, 'text' | 'sources' | 'site'>
  apps?: OpenWith
  reveal?: (index: number) => void
  active?: number
  children?: ReactNode
}) {
  const [notice, show] = useState<{ text: string; value?: string }>()
  const input = useRef<HTMLInputElement>(null)
  const { site } = message
  function select(value: string) {
    show({ text: '已选中完整内容，按 Ctrl+C 复制。', value })
    requestAnimationFrame(() => input.current?.select())
  }
  function open(kind: 'web' | 'md', target: string) {
    show({ text: previewNotice(apps, kind, target) })
  }
  const parts = replyParts(message)
  if (streaming)
    return <p className="streaming">{parts.map((p) => p.label).join('') || '正在分析…'}</p>
  const otherFiles = message.sources
    ?.map((file, index) => ({ file, index }))
    .filter(({ index }) => !parts.some((p) => p.kind === 'source' && p.source === index))
  return (
    <>
      {!site && !message.sources?.length && /^```/m.test(message.text) ? (
        <LiveReply text={message.text} visit={(v) => show({ text: 'Mock · ' + v })} />
      ) : (
        <p>
          {parts.map((part, i) => {
            if (part.kind === 'strong') return <strong key={i}>{part.label}</strong>
            if (part.kind === 'text') return part.label
            const { kind, source, target } = part
            return (
              <Reference
                key={i}
                apps={apps}
                part={part}
                expired={!!site?.stopped}
                select={select}
                open={() => {
                  if (kind === 'source') {
                    if (source !== undefined && source >= 0) reveal?.(source)
                  } else open(kind, target)
                }}
              />
            )
          })}
        </p>
      )}
      {site && (
        <>
          <div className="site-note">
            <Info size={14} />
            {site.stopped
              ? '临时文件已清理，可选取原路径。'
              : '文件保存在临时目录。点击脚本在右侧查看代码。'}
          </div>
          <SiteCard
            site={site}
            browser={apps.web}
            select={select}
            open={(url) => open('web', url)}
          />
        </>
      )}
      {notice && (
        <div role="status" className="link-notice">
          {notice.value && (
            <input readOnly ref={input} aria-label="选中的完整地址或路径" value={notice.value} />
          )}
          {notice.text}
        </div>
      )}
      {children}
      {!!otherFiles?.length && (
        <div className="message-files">
          {otherFiles.map(({ file, index }) => (
            <button
              key={index}
              title={file.path}
              aria-pressed={active === index}
              onClick={() => reveal?.(index)}
            >
              <FileText size={15} />
              {file.path.split(/[\\/]/).at(-1)}
              {file.text === undefined && <small>仅路径</small>}
            </button>
          ))}
        </div>
      )}
    </>
  )
}
