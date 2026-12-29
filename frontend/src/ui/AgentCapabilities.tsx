import { useState } from 'react'
import { host } from '../client/projectBots.js'
import { nativeAgents, usable } from '../client/capabilities.js'
import { Check, ChevronDown, Minus, RefreshCw } from 'lucide-react'
import { useInstallation, type Features, type Installation } from '../client/capabilities.js'
import { InstallActions, type Product } from './CopyInstallPrompt.js'
import { Dropdown } from './Dropdown.js'
import './capabilities.css'

const names: [keyof Features, string][] = [
  ['Text', '文本对话'],
  ['Stream', '流式回复'],
  ['Queue', '本地排队'],
  ['Steer', '立即引导'],
  ['Interrupt', '停止执行'],
  ['Resume', '会话恢复'],
  ['Pagination', '分页历史'],
  ['Questions', '交互式提问'],
  ['ProjectRead', '项目查阅'],
  ['Propose', '变更建议'],
  ['Apply', '宿主修改'],
  ['Verify', '命令验证'],
  ['Permission', '原生授权交互'],
  ['SessionAccess', '会话权限切换'],
  ['StructuredEdit', '生成修改方案'],
]
export function diagnosticLabel(info: Installation) {
  if (info.LoginAction) return '待登录'
  switch (info.SetupStage) {
    case 'cli':
      return '需检查 CLI'
    case 'profile':
      return '需检查专用配置'
    case 'protocol':
      return '握手未完成'
    case 'session':
      return '会话连接未完成'
    case 'models':
      return '需检查模型'
    default:
      return '已安装 · 暂不可用'
  }
}
function status(info: Installation) {
  const f = info.Features
  if (!info.Version) return '版本未确认'
  if (!usable(info)) return diagnosticLabel(info)
  if (!f.Stream || !f.Steer || !f.Interrupt || !f.Resume) return '部分支持'
  return '支持原生对话'
}
export function FeatureList({ info }: { info: Installation }) {
  const f = info.Features
  const blocked = info.Reason || !f.Text
  if (blocked) return <p className="agent-warning">{info.Reason || '暂不可发送'}</p>
  return (
    <>
      <div className="agent-features">
        {names.map(([key, label]) => (
          <span key={key} data-supported={f[key]}>
            {f[key] ? <Check size={14} /> : <Minus size={14} />}
            {label}
          </span>
        ))}
      </div>
      <p className="agent-hint">
        {!f.Stream && '等待完整回复。'}
        {!f.Steer && '运行中可使用排队。'}
        {!f.Pagination && f.Resume && '恢复时使用完整历史。'}
        {!f.Resume && '断开后仅可查看本地历史。'}
        {info.DeclaresQuestions && !f.Questions
          ? '当前安装缺少完整的提问与答复协议。'
          : '仅显示当前客户端可用的功能。'}
      </p>
    </>
  )
}
type Props = {
  product: Product
  name: string
  probe: ReturnType<typeof useInstallation>
  expanded?: boolean
  busy?: boolean
}
export function InstallationPanel({ product, name, probe, expanded = false, busy = false }: Props) {
  const { info, list, error, loading, scan } = probe
  const [failed, setFailed] = useState('')
  const [pickError, setPickError] = useState('')
  async function chooseCodex() {
    setPickError('')
    try {
      const path = await host<string>('PickProgram', 'codex')
      if (path) await scan(true)
    } catch {
      setPickError('无法保存安装位置。请选择可信的 Codex CLI、官方 x64 独立程序或 npm 入口。')
    }
  }
  async function reveal(i: Installation) {
    setFailed('')
    try {
      await nativeAgents.reveal(i.Agent, i.Path)
    } catch {
      setFailed(i.Path)
    }
  }
  return (
    <section className="agent-device" aria-label={'本机 ' + name} aria-busy={loading}>
      <div className="agent-device-top">
        <b>
          {name}
          {product === 'zcode' && info?.Transport?.includes('桌面版')
            ? ' 桌面版'
            : product === 'zcode' && !info
              ? ''
              : ' CLI'}
        </b>
        {list.length > 1 ? (
          <Dropdown
            label={'本机 ' + name}
            heading="选择本机程序 · 重新检测恢复自动选择"
            triggerLabel={info?.Version || info?.Source}
            value={info?.Path ?? ''}
            options={list.map((i) => ({
              value: i.Path,
              label: [i.Source, i.Version, status(i)].filter(Boolean).join(' · '),
              description: i.Path,
            }))}
            busy={busy || loading}
            select={probe.select}
            placement="below"
          />
        ) : (
          info && <small>{info.Source}</small>
        )}
        <button
          className="agent-refresh"
          disabled={loading || busy}
          onClick={() => {
            setPickError('')
            void scan(true)
          }}
        >
          <RefreshCw size={13} />
          {loading ? '检测中…' : '重新检测'}
        </button>
        {product === 'codex' && (
          <button
            className="agent-location"
            disabled={busy || loading}
            title="选择可信的 codex.exe、官方 x64 独立程序或 npm 入口 codex.cmd、codex.ps1，选择后立即保存"
            onClick={chooseCodex}
          >
            指定 CLI 路径
          </button>
        )}
        {info && (
          <button
            className="agent-location"
            disabled={busy || loading}
            onClick={() => void reveal(info)}
          >
            查看安装位置
          </button>
        )}
      </div>
      {info && failed === info.Path && (
        <p className="agent-warning">无法打开安装位置，请重新检测。</p>
      )}
      {(pickError || error) && <p className="agent-warning">{pickError || error}</p>}
      {info && (
        <>
          <code title={info.Path}>{info.Path}</code>
          <details open={expanded || !!info.Reason}>
            <summary>
              <strong>{info.Version || '版本未知'}</strong>
              <small>{info.Transport}</small>
              <span data-available={usable(info)}>{status(info)}</span>
              <ChevronDown size={14} />
            </summary>
            <p>
              {info.SetupStage
                ? [
                    info.Protocol || info.Transport,
                    info.Account,
                    info.Models?.length ? info.Models.length + ' 个模型' : '',
                    info.DefaultModel && '默认 ' + info.DefaultModel,
                  ]
                    .filter(Boolean)
                    .join(' · ')
                : [
                    info.Protocol || info.Transport,
                    info.Account || '登录待核对',
                    info.Reply || '模型未验证',
                  ].join(' · ')}
            </p>
            {info.Tools && <p>{info.Tools}</p>}
            <FeatureList info={info} />
            {info.ModelProbe && (
              <p>
                Codex · {info.ModelProbe.Cached ? '缓存命中' : '本次检测'} · 配置
                {info.ModelProbe.Config} {info.ModelProbe.ConfigMs} ms · 目录{info.ModelProbe.List}{' '}
                {info.ModelProbe.ListMs} ms · 合计 {info.ModelProbe.TotalMs} ms
              </p>
            )}
          </details>
        </>
      )}
      <InstallActions
        product={product}
        commands={product !== 'agy' || (!loading && !!info?.LoginAction)}
        loginAction={info?.LoginAction}
      />
    </section>
  )
}
