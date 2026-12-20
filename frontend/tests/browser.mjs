import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { preview } from 'vite'

const root = fileURLToPath(new URL('../', import.meta.url))
const dist = fileURLToPath(new URL('../dist/', import.meta.url))
const systemChromium = '/usr/bin/chromium'

// 两组测试共用实际构建产物。系统分配本机端口，同时运行多个进程时也不会抢占。
export async function withBrowser(fn) {
  if (!existsSync(dist)) throw new Error('未找到 frontend/dist，请先运行 npm run build。')
  const server = await preview({
    root,
    configFile: root + 'vite.config.ts',
    appType: 'mpa',
    build: { outDir: dist },
    preview: { host: '127.0.0.1', port: 0, strictPort: true, open: false },
    logLevel: 'error',
  })
  try {
    const baseURL = `http://127.0.0.1:${server.httpServer.address().port}/`
    const executablePath =
      process.env.ARGUS_CHROMIUM ||
      (process.platform === 'linux' && existsSync(systemChromium) ? systemChromium : undefined)
    const browser = await chromium.launch({ executablePath })
    try {
      return await fn({ browser, baseURL })
    } finally {
      await browser.close()
    }
  } finally {
    await server.close()
  }
}

export async function createScene({ browser, baseURL }) {
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 1416, height: 900 },
    deviceScaleFactor: 2,
    locale: 'zh-CN',
    colorScheme: 'light',
    serviceWorkers: 'block',
  })
  const errors = []
  const origin = new URL(baseURL).origin
  context.setDefaultTimeout(30_000)
  context.on('page', (tab) => {
    tab.on('pageerror', (error) => errors.push(error.stack || error.message))
  })
  context.on('response', (response) => {
    if (response.status() >= 400) errors.push(`HTTP ${response.status()} ${response.url()}`)
  })
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (url.origin === origin || url.protocol === 'data:') return route.continue()
    errors.push(`已阻止外部请求 ${url.origin}`)
    return route.abort('blockedbyclient')
  })
  await context.routeWebSocket('**/*', (socket) => {
    errors.push(`已阻止 WebSocket 连接 ${new URL(socket.url()).origin}`)
    return socket.close()
  })

  const page = await context.newPage()
  async function open(path) {
    const url = new URL(path, baseURL)
    if (url.origin !== origin) throw new Error(`只能打开本地构建页面，收到 ${path}`)
    // 同一路径下的 hash 跳转需要重新挂载应用，仍保留当前场景的本机偏好。
    if (page.url() !== 'about:blank') await page.goto('about:blank')
    const response = await page.goto(url.href, { waitUntil: 'load' })
    if (!response?.ok()) throw new Error(`无法打开 ${path}，HTTP ${response?.status()}`)
  }

  return { page, context, open, errors }
}
