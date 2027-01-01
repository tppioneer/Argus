import { useState } from 'react'
import { createPortal } from 'react-dom'
import { ShieldCheck, ShieldAlert } from 'lucide-react'
import { Dialog } from './Controls.js'
import { Dropdown } from './Dropdown.js'
import type { LiveSession, SessionAccess } from '../client/live.js'
import {
  accessDescriptions,
  accessLabel,
  accessModeList,
  isRiskyMode,
  isYoloMode,
} from '../client/access.js'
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

export function accessSummary(access?: SessionAccess, agent = '') {
  if (!access) return ''
  if (access.Native) {
    const source =
      access.Source === 'cli'
        ? 'Antigravity 启动参数'
        : access.Source === 'run'
          ? 'OpenCode 启动参数'
          : access.Source === 'preset'
            ? 'DSH 启动预设'
            : access.Source === 'argus'
              ? 'Argus 会话策略'
              : '原生策略'
    return source + ' · ' + accessLabel(agent, access.Native)
  }
  return [sandbox[access.Sandbox] || access.Sandbox, approval[access.Approval] || access.Approval]
    .filter(Boolean)
    .join(' · ')
}

export function SessionAccessPicker({
  session,
  draftMode,
  savedDefault,
  overridden,
  supported,
  blocked,
  busy,
  choose,
  agent,
  agentLabel,
  modes,
}: {
  session?: LiveSession
  draftMode: string
  savedDefault?: string
  overridden?: boolean
  supported: boolean
  blocked: string
  busy: boolean
  choose: (mode: string) => void
  agent: string
  agentLabel: string
  modes?: string[]
}) {
  const [confirm, ask] = useState('')
  const current = session?.Access
  const offline = session?.State === 'offline'
  const full = current?.Sandbox === 'dangerFullAccess' && current.Approval === 'never'
  const detail = accessSummary(current, agent)
  const partial = !full && current?.Sandbox === 'dangerFullAccess'
  const observed = full
    ? 'full'
    : partial
      ? 'native'
      : current?.Native || (agent === 'agy' ? 'native' : 'default')
  const choice = session ? session.AccessChoice || '' : draftMode
  const selected = choice || (session ? observed : agent === 'agy' ? 'native' : 'default')
  const isSavedDefault = !session && !overridden && !!savedDefault && choice === savedDefault
  const pending = !!choice && (session ? choice !== observed : !isSavedDefault)
  const selectedLabel = accessLabel(agent, selected)
  const label = offline
    ? '权限待核对'
    : session?.State === 'connecting'
      ? '核对权限中'
      : (selected === 'native' && partial ? detail : selectedLabel) +
        (pending
          ? ' · 待发送'
          : !session && overridden && !choice
            ? ' · 仅本次'
            : current?.Source === 'preset' || current?.Source === 'run'
              ? ' · 预设'
              : '')
  const title = [offline && detail ? '上次连接' : '', detail, blocked].filter(Boolean).join(' · ')
  const descriptions = accessDescriptions(agent)
  const options = accessModeList(agent, modes, false).map((value) => ({
    value,
    label: accessLabel(agent, value),
    description: descriptions[value] || '',
    icon: isRiskyMode(value) ? <ShieldAlert size={15} /> : <ShieldCheck size={15} />,
  }))
  const active = isRiskyMode(selected) && !offline
  const hasPicker = supported && options.length > 1
  const canChoose = hasPicker && !blocked
  const timing =
    agent === 'codex'
      ? '仅对当前线程生效，续聊时可能沿用。不会修改全局配置。'
      : agent === 'agy' && confirm === 'yolo'
        ? '仅对当前会话的独立 ACP 进程传入 --dangerously-skip-permissions，关闭或改回原生模式后使用不带该参数的新进程。不会修改原生全局配置。'
        : agent === 'opencode'
          ? '下次发送时使用原生 --auto 参数，命令可能修改工作区外文件。仅限本次连接，无法逐项回读授权。'
          : agent === 'opencode-acp'
            ? '仅在当前 Argus 会话中逐次选择「允许一次」。关闭连接后失效。'
            : agent === 'dsh'
              ? '下次发送时用于当前会话的独立进程，关闭连接后清除。DSH 未提供实际权限回读。'
              : '下次发送前在原生线程核对，原端续聊可能沿用。不会修改全局配置。'
  return (
    <div className="session-access" data-full={active || undefined} title={title || undefined}>
      {hasPicker ? (
        <Dropdown
          label="会话权限"
          placement="floating"
          busy={busy || !canChoose}
          heading={detail ? '当前 · ' + detail : '会话权限'}
          triggerLabel={label}
          value={selected}
          options={options}
          select={(v) => {
            if (isRiskyMode(v) && (!savedDefault || v !== savedDefault || !!session)) ask(v)
            else choose(v)
          }}
        />
      ) : (
        <span className="access-status" aria-label={title || label}>
          {active ? <ShieldAlert size={14} /> : <ShieldCheck size={14} />}
          {label}
        </span>
      )}
      {confirm &&
        canChoose &&
        options.some((o) => o.value === confirm) &&
        createPortal(
          <Dialog title={'启用' + accessLabel(agent, confirm) + '？'} busy={busy} close={() => ask('')}>
            <div className="access-confirm">
              <strong>
                {session?.Title || '新建会话'} · {agentLabel}
              </strong>
              <p>
                {agent === 'codex'
                  ? 'Codex 可以访问工作区以外的文件、联网并执行命令，无需逐次确认。独立工具和系统仍可能要求授权。'
                  : (descriptions[confirm] || '') + '。'}
              </p>
              {agent === 'opencode-acp' && (
                <p>
                  命令可能修改工作区外文件或访问网络。其余工具仍需确认，明确拒绝的操作仍受原生规则限制。
                </p>
              )}
              {isYoloMode(confirm) && agent !== 'codex' && (
                <p>可能访问工作区外文件或执行高风险命令。请仅在可信项目中启用。</p>
              )}
              <p>{timing}</p>
            </div>
            <footer>
              <button data-initial-focus disabled={busy} onClick={() => ask('')}>
                取消
              </button>
              <button
                className="primary"
                disabled={busy}
                onClick={() => {
                  ask('')
                  choose(confirm)
                }}
              >
                启用{accessLabel(agent, confirm)}
              </button>
            </footer>
          </Dialog>,
          document.body,
        )}
    </div>
  )
}
