import type { Installation } from './capabilities.js'

export function yoloModeFor(agent: string): string {
  switch (agent) {
    case 'codex':
      return 'full'
    case 'zcode':
    case 'agy':
      return 'yolo'
    case 'dsh':
      return 'danger-full-access'
    default:
      return ''
  }
}

export function isYoloMode(mode: string): boolean {
  return mode === 'full' || mode === 'yolo' || mode === 'danger-full-access'
}

export function isRiskyMode(mode: string): boolean {
  return !['', 'native', 'default', 'plan', 'build'].includes(mode)
}

export function supportsAccessMode(
  info: Installation | undefined,
  agent: string,
  mode: string,
): boolean {
  if (!info?.Features.SessionAccess || !mode) return false
  if (mode === 'native') return true
  if (agent === 'codex') return mode === 'default' || mode === 'full'
  return !!info.AccessModes?.includes(mode)
}

export function supportsYolo(info: Installation | undefined, agent: string): boolean {
  const mode = yoloModeFor(agent)
  return !!mode && supportsAccessMode(info, agent, mode)
}

export function yoloExclusionReason(info: Installation | undefined, agent: string): string {
  const product = agent === 'opencode-acp' ? 'opencode' : agent
  if (product === 'opencode') return '仅提供自动审批，不纳入完全访问 / YOLO'
  if (info?.AccessIssue) return info.AccessIssue
  switch (product) {
    case 'agy':
      return '当前 Antigravity CLI 不支持 --dangerously-skip-permissions（不以自动模式替代）'
    case 'zcode':
      return '当前 ZCode 版本未确认完全访问（YOLO）权限切换'
    case 'dsh':
      return '当前 DSH 安装未确认启动权限预设'
    case 'codex':
      return '当前 Codex 版本不支持会话权限切换'
    default:
      return '当前版本不支持完全访问 / YOLO'
  }
}

export function nativeDefaultLabel(agent: string): string {
  if (agent === 'zcode') return '沿用原端'
  if (agent === 'agy') return '沿用原生设置'
  return '默认权限'
}

export function accessLabel(agent: string, mode: string): string {
  if (!mode || mode === 'native') return nativeDefaultLabel(agent)
  if (mode === 'default') {
    if (agent === 'agy') return '默认'
    if (agent === 'zcode') return '沿用原端'
    return '默认权限'
  }
  switch (mode) {
    case 'full':
      return '完全权限'
    case 'yolo':
      return '完全访问（YOLO）'
    case 'danger-full-access':
      return '完全权限'
    case 'build':
      return '变更前确认'
    case 'guarded':
      return '自主模式'
    case 'plan':
      return '规划模式'
    case 'accept-edits':
      return '自动编辑'
    case 'auto':
      return agent === 'agy' ? '自动' : '自动审批'
    case 'workspace-write':
      return '工作区可写'
    default:
      return '原生权限 · ' + mode
  }
}

export function accessDescriptions(agent: string): Record<string, string> {
  switch (agent) {
    case 'codex':
      return {
        default: '沿用当前项目的 Codex 原生策略',
        full: '解除沙箱限制，命令无需审批',
      }
    case 'zcode':
      return {
        default: '沿用原端默认权限，不修改 ZCode 全局配置',
        build: '修改文件和执行命令前确认',
        guarded: '自主执行，遇到风险时询问',
        plan: '先分析并制定方案',
        yolo: '直接执行文件操作和命令，减少确认',
      }
    case 'agy':
      return {
        native: '沿用原端启动设置',
        default: '按权限规则在编辑和执行命令前询问',
        'accept-edits': '自动批准工作区内普通文件的新建和修改，终端命令仍按规则处理',
        auto: '自动编辑和执行安全命令，高风险操作仍需确认',
        plan: '引导先分析和制定计划，不承诺强制只读',
        yolo: '启动时跳过工具权限审批；系统沙箱、组织限制与显式拒绝规则仍可能生效',
      }
    case 'opencode':
      return {
        default: '沿用原生 Run 策略',
        auto: '由 OpenCode 自动批准未明确拒绝的操作（不等同于完全访问）',
      }
    case 'opencode-acp':
      return {
        default: '逐次确认原生授权请求',
        auto: '由 Argus 逐次批准读写、搜索及命令请求（不等同于完全访问）',
      }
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

export function accessModeList(agent: string, modes?: string[], forSettings = false): string[] {
  const descriptions = accessDescriptions(agent)
  if (agent === 'codex') {
    return forSettings ? ['', 'full'] : ['default', 'full']
  }
  const available = (modes || []).filter((v) => descriptions[v])
  if (agent === 'agy') {
    const rest = available.filter((v) => v !== 'native')
    if (!rest.length) return []
    return [forSettings ? '' : 'native', ...rest]
  }
  if (forSettings) {
    const rest = available.filter((v) => v !== 'default' && v !== 'native')
    if (!rest.length) return []
    return ['', ...rest]
  }
  return available
}

export function resolveDraftAccess({
  agent,
  installation,
  savedDefault,
  override,
  overrideMode,
}: {
  agent: string
  installation?: Installation
  savedDefault?: string
  override: boolean
  overrideMode: string
}) {
  const saved = savedDefault || ''
  const supported = !!installation?.Features.SessionAccess
  const savedValid = !!saved && supportsAccessMode(installation, agent, saved)
  const unsupported = !!saved && !!installation && !savedValid
  if (override) {
    const valid =
      overrideMode === 'native' ||
      overrideMode === '' ||
      supportsAccessMode(installation, agent, overrideMode)
    const effective = !valid || overrideMode === 'native' ? '' : overrideMode
    return {
      effective,
      commandAccess:
        !valid || overrideMode === 'native' || overrideMode === ''
          ? 'native'
          : overrideMode,
      overridden: true,
      savedValid,
      unsupported,
      supported,
    }
  }
  return {
    effective: savedValid ? saved : '',
    commandAccess: savedValid ? saved : unsupported ? 'native' : '',
    overridden: false,
    savedValid,
    unsupported,
    supported,
  }
}
