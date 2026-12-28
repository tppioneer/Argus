import { useState } from 'react'
import { createPortal } from 'react-dom'
import { ShieldCheck, ShieldAlert } from 'lucide-react'
import { Dialog } from './Controls.js'
import { Dropdown } from './Dropdown.js'
import type { LiveSession, SessionAccess } from '../client/live.js'
import './session-access.css'

const sandbox: Record<string, string> = {
  dangerFullAccess: '沙箱不限',
  workspaceWrite: '工作区可写',
  readOnly: '只读',
  externalSandbox: '外部沙箱',
}
const approval: Record<string, string> = {
  never: '无需命令审批',
  'on-request': '按需审批',
  'on-failure': '失败时审批',
  untrusted: '非受信命令需审批',
  granular: '分项审批',
}

export function accessSummary(access?: SessionAccess) {
  if (!access) return ''
  if (access.Native) return '原生策略 · ' + access.Native
  return [sandbox[access.Sandbox] || access.Sandbox, approval[access.Approval] || access.Approval]
    .filter(Boolean)
    .join(' · ')
}

export function SessionAccessPicker({
  session,
  draftFull,
  supported,
  blocked,
  busy,
  choose,
}: {
  session?: LiveSession
  draftFull: boolean
  supported: boolean
  blocked: string
  busy: boolean
  choose: (mode: 'default' | 'full') => void
}) {
  const [confirm, ask] = useState(false)
  const current = session?.Access
  const full = session
    ? current?.Sandbox === 'dangerFullAccess' && current.Approval === 'never'
    : draftFull
  const detail = accessSummary(current)
  const offline = session?.State === 'offline'
  const partial = !full && current?.Sandbox === 'dangerFullAccess'
  const label = offline
    ? '权限待核对'
    : session?.State === 'connecting'
      ? '核对权限中'
      : full
        ? session
          ? '完全权限'
          : '完全权限 · 待发送'
        : partial
          ? detail
          : current?.Native
            ? '原生权限 · ' + current.Native
            : '默认权限'
  const title = [offline && detail ? '上次连接' : '', detail, blocked].filter(Boolean).join(' · ')
  const icon = full && !offline ? <ShieldAlert size={14} /> : <ShieldCheck size={14} />
  return (
    <div
      className="session-access"
      data-full={(full && !offline) || undefined}
      title={title || undefined}
    >
      {supported && !blocked ? (
        <Dropdown
          label="会话权限"
          placement="floating"
          busy={busy}
          heading={detail ? '当前 · ' + detail : '会话权限'}
          triggerLabel={label}
          value={full ? 'full' : partial ? 'native' : 'default'}
          options={[
            {
              value: 'default',
              icon: <ShieldCheck size={15} />,
              label: '默认权限',
              description: '沿用当前项目的 Codex 原生策略',
            },
            {
              value: 'full',
              icon: <ShieldAlert size={15} />,
              label: '完全权限',
              description: '解除沙箱限制，命令无需审批',
            },
          ]}
          select={(v) => (v === 'full' ? ask(true) : choose('default'))}
        />
      ) : (
        <span className="access-status" aria-label={title || label}>
          {icon}
          {label}
        </span>
      )}
      {confirm &&
        supported &&
        !blocked &&
        createPortal(
          <Dialog title="启用完全权限？" busy={busy} close={() => ask(false)}>
            <div className="access-confirm">
              <strong>{session?.Title || '新建会话'} · Codex</strong>
              <p>
                Codex
                可以访问工作区以外的文件、联网并执行命令，无需逐次确认。独立工具和系统仍可能要求授权。
              </p>
              <p>仅对当前线程生效，续聊时可能沿用。不会修改全局配置。</p>
            </div>
            <footer>
              <button data-initial-focus disabled={busy} onClick={() => ask(false)}>
                取消
              </button>
              <button
                className="primary"
                disabled={busy}
                onClick={() => {
                  ask(false)
                  choose('full')
                }}
              >
                启用完全权限
              </button>
            </footer>
          </Dialog>,
          document.body,
        )}
    </div>
  )
}
