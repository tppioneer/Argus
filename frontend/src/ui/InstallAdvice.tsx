import { useState, useEffect } from 'react'
import { advisor, type ToolTarget } from '../client/extensions.js'
import { Dropdown } from './Dropdown.js'
export function InstallAdvice({
  id,
  mock,
  targets,
}: {
  id: string
  mock: boolean
  targets: ToolTarget[]
}) {
  const [executor, choose] = useState('')
  const [session, link] = useState('')
  const [text, show] = useState('')
  const [note, report] = useState('')
  const [busy, wait] = useState(false)
  const choices = targets.filter((t) => t.Agent === 'codex')
  useEffect(() => {
    let active = true
    if (!session || mock) return
    let timer: number
    async function read() {
      try {
        const r = await advisor.reply(session)
        if (!active) return
        show(r.Text || '正在规划…')
        if (!['ready', 'offline', 'failed'].includes(r.State)) timer = window.setTimeout(read, 1500)
        else if (!r.Text) show('请在独立会话核对状态')
      } catch {
        if (active) report('请在会话列表核对进度')
      }
    }
    void read()
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [session, mock])
  async function run(start: boolean) {
    wait(true)
    report('')
    try {
      if (start) {
        link(mock ? 'mock' : await advisor.start(id, executor))
        if (mock) show('模拟方案 · 先核对范围，再执行原端注册并复查')
      } else {
        const prompt = mock ? '模拟 · 仅提出安装方案，保留原端设置。' : await advisor.prompt(id)
        if (!mock && window.wails?.Clipboard) await window.wails.Clipboard.SetText(prompt)
        else await navigator.clipboard.writeText(prompt)
        report('已复制脱敏提示词')
      }
    } catch {
      report('暂时无法完成，请重新预览或核对默认工作目录')
    } finally {
      wait(false)
    }
  }
  return (
    <details>
      <summary>智能安装 · 仅规划</summary>
      <p>仅发送名称、产品、方式、公开包版本和范围。创建独立只读会话，安装仍需下方确认。</p>
      <button disabled={busy} onClick={() => void run(false)}>
        复制提示词
      </button>
      {choices.length > 0 && !session && (
        <>
          <Dropdown
            label="规划 Agent"
            heading="规划 Agent"
            busy={busy}
            value={executor}
            options={[
              { value: '', label: '选择规划 Agent' },
              ...choices.map((t) => ({
                value: t.ID,
                label: 'Codex · ' + t.Source + ' · ' + t.ID.slice(0, 5),
              })),
            ]}
            select={choose}
          />
          <button disabled={!executor || busy} onClick={() => void run(true)}>
            发送并新建只读会话
          </button>
        </>
      )}
      {note && <small>{note}</small>}
      {text && <p style={{ whiteSpace: 'pre-wrap' }}>{text}</p>}
    </details>
  )
}
