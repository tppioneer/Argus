// These are simulated paths and endpoints. Never send them to the OS.
const folder = 'C:\\Users\\Alex\\AppData\\Local\\Temp\\Argus\\orbit-web'
export const script = { filename: 'check-lcp.ps1', path: folder + '\\check-lcp.ps1' }
const report = { filename: '首屏复测.md', path: folder + '\\首屏复测.md' }
export const loopback = 'http://127.0.0.1:5173'
export const lan = 'http://192.168.1.36:5173'
export type ServiceDemo = 'loopback' | 'lan' | 'expired' | 'inline' | 'sources'
export function localReply(message: string): { text: string; service: ServiceDemo } | undefined {
  if (/代码文件|涉及.*文件|哪些文件/.test(message))
    return {
      text: `这次只改了 \`Hero.tsx\`，让浏览器优先加载首屏封面。\n\n用 [${script.filename}](<${script.path}>) 复测了 7 次，结果见 [${report.filename}](<${report.path}>)。`,
      service: 'sources',
    }
  if (/只发链接|行内链接/.test(message))
    return {
      text: `本机地址是 127.0.0.1:5173，详细数据见 [${report.filename}](<${report.path}>)。\n复测脚本保存在 \`${script.path}\`。`,
      service: 'inline',
    }
  if (
    !/临时文件|临时脚本|超链接|本地预览|本地网站|本地服务|局域网|演示失效|IP\s*加?\s*端口/i.test(
      message,
    )
  )
    return
  const expired = message.includes('演示失效')
  return {
    text: `7 次冷启动的 LCP 中位数为 **1.84 秒**，详细数据见 [${report.filename}](<${report.path}>)。\n复测脚本保存在 [${script.filename}](<${script.path}>)。`,
    service: expired ? 'expired' : /手机|局域网/.test(message) ? 'lan' : 'loopback',
  }
}
