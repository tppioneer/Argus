import { AgentIcon } from './Agent.js'
import { useDirectory } from '../client/directory.js'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, Copy, ExternalLink, Terminal } from 'lucide-react'
import type { Installation } from '../client/capabilities.js'
import { host } from '../client/projectBots.js'
import { Dialog } from './Controls.js'
import codexIcon from '@lobehub/icons-static-svg/icons/openai.svg'
import openIcon from '@lobehub/icons-static-svg/icons/opencode.svg'
import dshIcon from '@lobehub/icons-static-svg/icons/deepseek.svg'
import agyIcon from '@lobehub/icons-static-svg/icons/antigravity.svg'
import zcodeIcon from '@lobehub/icons-static-svg/icons/zai.svg'
import common from './install-common.txt?raw'
import codex from './codex-install.txt?raw'
import opencode from './opencode-install.txt?raw'
import dsh from './dsh-install.txt?raw'
import agy from './agy-install.txt?raw'
import zcode from './zcode-install.txt?raw'
import './copy-install.css'

const guides = {
  codex: {
    name: 'Codex',
    icon: codexIcon,
    prompt: codex,
    hint: '需要 Codex CLI，可复用已有登录',
    label: '复制登录检查命令',
    command: 'codex login status',
  },
  opencode: {
    name: 'OpenCode',
    icon: openIcon,
    prompt: opencode,
    hint: '需要 OpenCode CLI，Run 和 ACP 共用',
    label: '复制授权检查命令',
    command: 'opencode auth list',
  },
  dsh: {
    name: 'DeepSeek Harness',
    icon: dshIcon,
    prompt: dsh,
    hint: '需要 DSH CLI、Node.js 和本机 API 密钥',
    label: '复制环境检查命令',
    command: 'Test-Path Env:DEEPSEEK_API_KEY',
  },
  agy: {
    name: 'Antigravity',
    icon: agyIcon,
    prompt: agy,
    hint: '需要 agy CLI，可复用 Google 登录',
    label: '复制登录命令',
    command: 'agy login',
  },
  zcode: {
    name: 'ZCode',
    icon: zcodeIcon,
    prompt: zcode,
    hint: '支持桌面版或 CLI，优先复用桌面版',
    label: '复制安装检查命令',
    command:
      'Get-Process -Name ZCode -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Path -Unique',
  },
}
export type Product = string
const products = Object.keys(guides) as (keyof typeof guides)[]

function CopyButton({
  text,
  label,
  title,
  command = false,
}: {
  text: string
  label: string
  title: string
  command?: boolean
}) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle')
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  async function copy() {
    window.clearTimeout(timer.current)
    try {
      if (window.wails?.Clipboard) await window.wails.Clipboard.SetText(text)
      else await navigator.clipboard.writeText(text)
      setState('copied')
    } catch {
      setState('failed')
    }
    timer.current = window.setTimeout(() => setState('idle'), 2200)
  }
  const Icon = state === 'copied' ? Check : command ? Terminal : Copy
  return (
    <button type="button" className="copy-install" data-state={state} title={title} onClick={copy}>
      <Icon size={14} />
      <span aria-live="polite">
        {state === 'copied' ? '已复制' : state === 'failed' ? '复制失败，重试' : label}
      </span>
    </button>
  )
}

export function CopyInstallPrompt({ product }: { product: Product }) {
  const guide = guides[product as keyof typeof guides]
  if (!guide) return null
  return (
    <CopyButton
      text={common.trim() + '\n\n' + guide.prompt.trim()}
      label="复制安装提示词"
      title={`复制 ${guide.name} 安装引导，不会执行安装`}
    />
  )
}

export function InstallActions({
  product,
  commands = false,
  loginAction,
}: {
  product: Product
  commands?: boolean
  loginAction?: Installation['LoginAction']
}) {
  const [error, report] = useState('')
  const entry = useDirectory().owners.get(product)
  const guide = guides[product as keyof typeof guides]
  if (!guide)
    return entry?.Guide ? (
      <button type="button" onClick={() => void docs()}>
        官方文档{error}
      </button>
    ) : null
  const command = product === 'agy' && loginAction === 'unified' ? 'agy login' : guide.command
  async function docs() {
    report('')
    try {
      await host('OpenAgentGuide', product)
    } catch {
      report('无法打开官方文档，请检查外部浏览器设置。')
    }
  }
  return (
    <div className="install-actions" data-product={product}>
      <CopyInstallPrompt product={product} />
      <button type="button" onClick={docs} title={`在外部浏览器打开 ${guide.name} 官方文档`}>
        <ExternalLink size={13} />
        官方文档
      </button>
      {commands && <CopyButton command text={command} title={command} label={guide.label} />}
      {error && <small role="status">{error}</small>}
    </div>
  )
}

export function InstallationHelp() {
  const additional = useDirectory().products.filter(
    (p) => p.Guide && !Object.hasOwn(guides, p.ProductID),
  )
  const [open, show] = useState(false)
  return (
    <>
      <button className="install-help" type="button" onClick={() => show(true)}>
        安装指引与提示词
      </button>
      {open &&
        createPortal(
          <Dialog title="Agent 安装指引" close={() => show(false)}>
            <div className="install-directory">
              <p>将安装提示词复制给可信的本机助手执行。Argus 不会自动安装或登录。</p>
              {products.map((product) => {
                const guide = guides[product]
                return (
                  <div className="install-row" role="group" aria-label={guide.name} key={product}>
                    <img className="codex" src={guide.icon} width={22} height={22} alt="" />
                    <div>
                      <b>{guide.name}</b>
                      <small>{guide.hint}</small>
                    </div>
                    <InstallActions product={product} />
                  </div>
                )
              })}
              {additional.map(({ ProductID, Name }) => (
                <div className="install-row" role="group" aria-label={Name} key={ProductID}>
                  <AgentIcon id={ProductID} size={22} />
                  <div>
                    <b>{Name}</b>
                    <small>按官方文档安装并完成登录</small>
                  </div>
                  <InstallActions product={ProductID} />
                </div>
              ))}
              <p>安装完成后，返回初次设置，点击「重新检测」。</p>
            </div>
          </Dialog>,
          document.body,
        )}
    </>
  )
}
