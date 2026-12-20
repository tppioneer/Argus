import { isNativeWindow } from './window'

export const toolLabels = {
  system: '跟随 Windows',
  chrome: 'Google Chrome',
  vscode: 'Visual Studio Code',
} as const
export type Tool = keyof typeof toolLabels
export type OpenPreferences = {
  webTool: 'system' | 'chrome'
  mdTool: 'system' | 'vscode'
}

export function readOpenTools(value?: Partial<OpenPreferences> | null): OpenPreferences {
  return {
    webTool: value?.webTool === 'chrome' ? 'chrome' : 'system',
    mdTool: value?.mdTool === 'vscode' ? 'vscode' : 'system',
  }
}

// Only these two associations are user preferences. Scripts never use the shell's
// file association. Unknown file types remain copyable paths.
export function toolFor(
  link: { kind: 'web' | 'file'; target: string },
  prefs: OpenPreferences,
): Tool | null {
  if (link.kind === 'web') return prefs.webTool
  if (/\.md$/i.test(link.target)) return prefs.mdTool
  if (/\.(ps1|py|sh|cmd|bat|js)$/i.test(link.target)) return 'vscode'
  return null
}

export function toolName(tool: Tool, web: boolean) {
  return tool === 'system' ? (web ? '默认浏览器' : 'Windows 默认应用') : toolLabels[tool]
}

type Host = Window & {
  wails?: { Call?: { ByName(name: string, ...args: string[]): Promise<unknown> } }
}
async function invoke(method: 'Available' | 'Open', ...args: string[]) {
  const calls = (window as Host).wails?.Call
  if (!calls) throw new Error('host_unavailable')
  return calls.ByName('argus.local/desktop/internal/openwith.Service.' + method, ...args)
}

export async function installedTools(): Promise<Tool[]> {
  if (!isNativeWindow()) return ['chrome', 'vscode']
  try {
    const result = await invoke('Available')
    if (Array.isArray(result)) return result.filter((id) => id === 'chrome' || id === 'vscode')
  } catch {
    // Windows defaults remain available even if application detection fails.
  }
  return []
}

// Never visit the sample LAN endpoints, even from the Windows executable.
export async function openExternal(
  target: string,
  tool: Tool,
  sample: boolean,
): Promise<string | undefined> {
  const name = toolName(tool, /^https?:/i.test(target))
  if (sample || !isNativeWindow()) return '演示模式 · 使用 ' + name + ' 打开'
  try {
    await invoke('Open', target, tool)
  } catch (error) {
    const code = error instanceof Error ? error.message : String(error)
    if (code.includes('missing_file')) return '找不到文件，请检查路径或重新生成。'
    if (code.includes('tool_unavailable')) return name + ' 不可用，请复制地址或路径。'
    if (code.includes('invalid_target')) return '无法打开此链接，请检查地址或路径。'
    return '未能用 ' + name + ' 打开，请检查应用或复制链接。'
  }
}
