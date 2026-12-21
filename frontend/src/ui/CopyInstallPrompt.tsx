import { useEffect, useRef, useState } from 'react'
import { Check, Copy } from 'lucide-react'
import prompt from './codex-install.txt?raw'
import './copy-install.css'

export function CopyInstallPrompt() {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle')
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  async function copy() {
    window.clearTimeout(timer.current)
    try {
      if (window.wails?.Clipboard) await window.wails.Clipboard.SetText(prompt)
      else await navigator.clipboard.writeText(prompt)
      setState('copied')
    } catch {
      setState('failed')
    }
    timer.current = window.setTimeout(() => setState('idle'), 2200)
  }

  return (
    <button
      type="button"
      className="copy-install"
      data-state={state}
      title="复制 Codex CLI 0.179.0 安装与登录提示词，不会执行安装"
      onClick={copy}
    >
      {state === 'copied' ? <Check size={14} /> : <Copy size={14} />}
      <span aria-live="polite">
        {state === 'copied' ? '已复制' : state === 'failed' ? '复制失败，重试' : '复制安装提示词'}
      </span>
    </button>
  )
}
