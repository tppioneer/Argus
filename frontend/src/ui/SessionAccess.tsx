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

const labels: Record<string, string> = {
  default: '默认权限',
  full: '完全权限',
  yolo: '完全权限',
  guarded: '自主执行',
  build: '修改前询问',
  plan: '规划模式',
  'accept-edits': '自动编辑',
  auto: '自动审批',
  'workspace-write': '工作区可写',
  'danger-full-access': '完全权限',
}

export function accessSummary(access?: SessionAccess) {
  if (!access) return ''
  if (access.Native) {
    const source =
      access.Source === 'run'
        ? 'OpenCode 启动参数'
        : access.Source === 'preset'
          ? 'DSH 启动预设'
          : access.Source === 'argus'
            ? 'Argus 会话策略'
            : '原生策略'
    return source + ' · ' + (labels[access.Native] || access.Native)
  }
  return [sandbox[access.Sandbox] || access.Sandbox, approval[access.Approval] || access.Approval]
    .filter(Boolean)
    .join(' · ')
}

function describe(agent: string): Record<string, string> {
  switch (agent) {
    case 'codex':
      return { default: '沿用当前项目的 Codex 原生策略', full: '解除沙箱限制，命令无需审批' }
    case 'zcode':
      return {
        default: '取消待发送的选择，沿用原端已有权限',
        build: '修改文件前询问',
        guarded: '自主执行，遇到风险时询问',
        plan: '先分析并制定方案',
        yolo: '减少文件修改和命令执行确认',
      }
    case 'agy':
      return {
        default: '按原生规则询问',
        'accept-edits': '自动批准工作区文件编辑',
        auto: '自动编辑和执行安全命令，风险操作仍询问',
        plan: '先制定方案再执行',
      }
    case 'opencode':
      return { default: '沿用原生 Run 策略', auto: '由 OpenCode 自动批准未明确拒绝的操作' }
    case 'opencode-acp':
      return { default: '逐次确认原生授权请求', auto: '由 Argus 逐次批准读写、搜索及命令请求' }
    case 'dsh':
      return {
        default: '沿用本机 DSH 环境',
        'workspace-write': '启动预设 · 工作区可写，按需询问',
        'danger-full-access': '启动预设 · 解除沙箱，免命令审批',
      }
    default:
      return {}
  }
}

export function SessionAccessPicker({
  session,
  draftMode,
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
  const detail = accessSummary(current)
  const partial = !full && current?.Sandbox === 'dangerFullAccess'
  const observed = full ? 'full' : partial ? 'native' : current?.Native || 'default'
  const choice = session ? session.AccessChoice || '' : draftMode
  const selected = choice || observed
  const pending = !!choice && (!session || choice !== observed)
  const selectedLabel =
    agent === 'zcode' && selected === 'default'
      ? '沿用原端'
      : labels[selected] || '原生权限 · ' + selected
  const label = offline
    ? '权限待核对'
    : session?.State === 'connecting'
      ? '核对权限中'
      : (selected === 'native' ? detail : selectedLabel) +
        (pending
          ? ' · 待发送'
          : current?.Source === 'preset' || current?.Source === 'run'
            ? ' · 预设'
            : '')
  const title = [offline && detail ? '上次连接' : '', detail, blocked].filter(Boolean).join(' · ')
  const descriptions = describe(agent)
  const options = (agent === 'codex' ? ['default', 'full'] : modes || [])
    .filter((v) => descriptions[v])
    .map((value) => ({
      value,
      label: agent === 'zcode' && value === 'default' ? '沿用原端' : labels[value] || value,
      description: descriptions[value] || '',
      icon: risky(value) ? <ShieldAlert size={15} /> : <ShieldCheck size={15} />,
    }))
  function risky(v: string) {
    return !['default', 'plan', 'build'].includes(v)
  }
  const active = risky(selected) && !offline
  const canChoose = supported && !blocked && options.length > 1
  const timing =
    agent === 'codex'
      ? '仅对当前线程生效，续聊时可能沿用。不会修改全局配置。'
      : agent === 'opencode'
        ? '下次发送时使用原生 --auto 参数，命令可能修改工作区外文件。仅限本次连接，无法逐项回读授权。'
        : agent === 'opencode-acp'
          ? '仅在当前 Argus 会话中逐次选择「允许一次」。关闭连接后失效。'
          : agent === 'dsh'
            ? '下次发送时用于当前会话的独立进程，关闭连接后清除。DSH 未提供实际权限回读。'
            : '下次发送前在原生线程核对，原端续聊可能沿用。不会修改全局配置。'
  return (
    <div className="session-access" data-full={active || undefined} title={title || undefined}>
      {canChoose ? (
        <Dropdown
          label="会话权限"
          placement="floating"
          busy={busy}
          heading={detail ? '当前 · ' + detail : '会话权限'}
          triggerLabel={label}
          value={selected}
          options={options}
          select={(v) => (risky(v) ? ask(v) : choose(v))}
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
          <Dialog title={'启用' + labels[confirm] + '？'} busy={busy} close={() => ask('')}>
            <div className="access-confirm">
              <strong>
                {session?.Title || '新建会话'} · {agentLabel}
              </strong>
              <p>
                {agent === 'codex'
                  ? 'Codex 可以访问工作区以外的文件、联网并执行命令，无需逐次确认。独立工具和系统仍可能要求授权。'
                  : descriptions[confirm] + '。'}
              </p>
              {agent === 'opencode-acp' && (
                <p>
                  命令可能修改工作区外文件或访问网络。其余工具仍需确认，明确拒绝的操作仍受原生规则限制。
                </p>
              )}
              {['yolo', 'danger-full-access'].includes(confirm) && (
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
                启用{labels[confirm]}
              </button>
            </footer>
          </Dialog>,
          document.body,
        )}
    </div>
  )
}
