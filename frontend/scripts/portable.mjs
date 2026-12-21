// Build the file:// demo from the same React entries without touching the desktop dist.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'

const root = fileURLToPath(new URL('../', import.meta.url))
const read = (file) => readFileSync(root + file, 'utf8').replaceAll('\r\n', '\n')
const output = root + '../design/prototypes/Argus-Windows.html'
const brand =
  'data:image/svg+xml;base64,' + Buffer.from(read('src/assets/brand/Argus.svg')).toString('base64')
const config = read('public/argus.config.json')
const windows = ['modes', 'home', 'history', 'thread', 'bot', 'focus', 'space', 'guardrails']
const fonts = new Map()
const apps = {}

// The host below supplies the location of the simulated page and a shared,
// ephemeral Storage. A click never navigates to a missing sibling .html file.
const offline = {
  name: 'argus-portable',
  enforce: 'pre',
  transform(source, id) {
    if (!/\/src\/.*\.tsx?$/.test(id) || id.includes('/node_modules/')) return
    return source
      .replace(
        /\b(?:(?:window|host)\.)?location\.(assign|hash|search|pathname|href)\b/g,
        'window.demoRoute.$1',
      )
      .replace(/\blocalStorage\./g, 'window.parent.demoStorage.')
      .replace(
        "fetch('./argus.config.json', { cache: 'no-store' })",
        () => 'new Response(' + JSON.stringify(config) + ')',
      )
  },
}
for (const name of windows) {
  const file = 'argus-' + name + '.html'
  const html = read(name === 'thread' ? 'argus-workbench.html' : file)
  const entry = html.match(/<script type="module" src="\.\/(.*?)"/)[1]
  const result = await build({
    root,
    configFile: false,
    publicDir: false,
    logLevel: 'error',
    plugins: [offline],
    build: {
      write: false,
      target: 'es2022',
      modulePreload: false,
      cssCodeSplit: false,
      assetsInlineLimit: Number.MAX_SAFE_INTEGER,
      rollupOptions: { input: root + entry, output: { inlineDynamicImports: true, format: 'es' } },
    },
  })
  assert.equal(result.output.length, 2)
  const code = result.output.find((f) => f.type === 'chunk').code
  const css = result.output.find((f) => f.fileName.endsWith('.css')).source
  assert(!code.includes('./argus.config.json'))
  // Each browser page gets the same font sheets; store the large binaries once.
  const style = css.replace(/data:font\/woff2;base64,[\w+/=]+/g, (url) => {
    if (!fonts.has(url)) fonts.set(url, fonts.size)
    return '@@woff' + fonts.get(url) + '@@'
  })
  apps[file] = {
    body: html.match(/<body(.*?)>/)[1],
    style,
    code: code.replace(/<\/script/gi, '<\\/script'),
  }
  console.log(file, style.length, code.length)
}
assert(fonts.size > 0)
const scenes = [
  ['01', '首次接入', 'modes#onboard'],
  ['04', 'Agent 与模型', 'modes#center'],
  ['06', '项目起始页', 'home'],
  ['07', '项目管理', 'thread#projects'],
  ['07A', '项目会话', 'history#project'],
  ['07B', '历史会话', 'history#p0-history'],
  ['09', '新建会话', 'modes#select'],
  ['12', '模型目录', 'thread#models'],
  ['18', '轮询池', 'modes#batch-pool'],
  ['20', '对话与代码审查', 'thread'],
  ['22', '待处理', 'thread#inbox'],
  ['P01', '设置中心', 'thread#options'],
  ['C01', 'Agent 回复与链接', 'thread#reply'],
  ['H01', '悬浮球 · 切换 Agent', 'thread#handoff'],
  ['H02', '提交代码 · git push 与 git mr', 'thread#publish'],
  ['29', '团队协作', 'modes#team-new'],
  ['33', '并行对比', 'modes#parallel'],
  ['B01', '六张问题单 · 智能拆解', 'bot#six'],
  ['B05D', '提前终止 · 手动重试', 'bot#six-retry'],
  ['39', '我的 Bot', 'bot'],
  ['44', '独立会话内确认', 'bot#session'],
  ['52', '按标题派发任务', 'bot#titles'],
  ['62', 'MR 检视', 'focus#mr'],
  ['F01', '并发任务总览', 'focus#overview'],
  ['F04', '专注审查', 'focus'],
  ['63', '历史任务', 'space#history'],
  ['64', '空间回收', 'space#open'],
  ['S01', '敏感仓库', 'guardrails#sensitive'],
  ['S02', '白名单仓库', 'guardrails#allowed'],
  ['S03', '仓库规则', 'guardrails#policy'],
  ['S04', '附件拦截', 'guardrails#blocked'],
  ['S05', '跨仓分发', 'guardrails#bot'],
]
// The portable preview hosts each React view in an independent document so
// page-specific styles, event handlers and modal top layers remain isolated.
function launcher(apps, fonts, scenes) {
  const $ = (id) => document.getElementById(id)
  const memory = new Map()
  window.demoStorage = {
    getItem: (k) => memory.get(k) ?? null,
    setItem: (k, v) => memory.set(k, String(v)),
    removeItem: (k) => memory.delete(k),
    clear: () => memory.clear(),
  }
  const stack = []
  let current = ''
  function show(flag) {
    $('dropdown').classList.toggle('open', flag)
    $('toggle').setAttribute('aria-expanded', String(flag))
  }
  function address(s) {
    return 'argus-' + s.replace(/^([^#?]+)/, '$1.html')
  }
  function go(target, push = true) {
    const u = new URL(target, 'https://offline.invalid/')
    const file = u.pathname.slice(1)
    if (u.origin !== 'https://offline.invalid' || !Object.hasOwn(apps, file)) return
    target = file + u.search + u.hash
    if (push && current && current !== target) stack.push(current)
    show(false)
    current = target
    $('back').style.display = stack.length ? 'flex' : 'none'
    document.body.classList.toggle('thread', file === 'argus-thread.html')
    for (const n of $('scenes').children) n.classList.toggle('active', n.dataset.route === current)
    const { body, style, code } = apps[file]
    window.demoRoute = {
      assign: go,
      set href(value) {
        go(value)
      },
      pathname: u.pathname,
      search: u.search,
      hash: u.hash,
    }
    const css = style.replace(/@@woff(\d+)@@/g, (_, i) => fonts[i])
    $('view').srcdoc =
      '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>' +
      css +
      '</style></head><body' +
      body +
      '><div id="root"></div><script type="module">window.demoRoute=parent.demoRoute;\n' +
      code +
      '<\/script></body></html>'
  }
  $('view').addEventListener('load', () => {
    const doc = $('view').contentDocument
    if (!doc?.getElementById('root')) return
    doc.addEventListener(
      'click',
      (e) => {
        const dest = e.target.closest('a[href]')?.getAttribute('href')
        if (dest && /^(?:\.\/)?argus-/.test(dest)) {
          e.preventDefault()
          go(dest)
        }
      },
      true,
    )
    doc.addEventListener('pointerdown', () => show(false), true)
    doc.addEventListener(
      'keydown',
      (e) => {
        if (e.key === 'Escape') show(false)
      },
      true,
    )
    if (current === 'argus-bot.html#titles') {
      let remaining = 40
      function pick() {
        if (doc !== $('view').contentDocument) return
        const card = doc.querySelectorAll('.be-pick')[1]
        if (card) card.click()
        else if (--remaining) setTimeout(pick, 50)
      }
      pick()
    }
  })
  $('toggle').onclick = () => show(!$('dropdown').classList.contains('open'))
  $('dismiss').onclick = () => show(false)
  $('back').onclick = () => {
    if (stack.length) go(stack.pop(), false)
  }
  $('reset').onclick = () => {
    memory.clear()
    stack.length = 0
    go(address(scenes[0][2]), false)
  }
  for (const [id, label, route] of scenes) {
    const b = document.createElement('button')
    b.dataset.route = address(route)
    const code = document.createElement('span')
    code.textContent = id
    b.append(code, label)
    b.onclick = () => go(b.dataset.route)
    $('scenes').append(b)
  }
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') show(false)
  })
  const start = () => {
    if (location.hash.startsWith('#/argus-')) go(location.hash.slice(1))
    if (!current) go(address(scenes[0][2]))
  }
  window.addEventListener('hashchange', start)
  start()
}

const data = JSON.stringify([apps, [...fonts.keys()], scenes]).replaceAll('<', '\\u003c')
const notices = read('public/THIRD-PARTY-NOTICES.txt')
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
const html = `
<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Argus · Windows 桌面交互原型</title><link rel="icon" href="${brand}">
<style>
${read('src/styles/tokens.css')}
${read('src/styles/scrollbars.css')}
*{box-sizing:border-box}html,body,iframe{height:100%;width:100%;margin:0;border:0}body{overflow:hidden;background:radial-gradient(ellipse at 5% 95%,#a5a2f6,transparent 60%),radial-gradient(ellipse at 100% 5%,#95b4fa,transparent 48%),linear-gradient(121deg,#b8dafa 0%,#f1f2ff 41%,#c9c3fa 71%,#9adaff 100%);font:14px 'Segoe UI','Microsoft YaHei UI','Noto Sans CJK SC',sans-serif;color:#25344b}
button{cursor:pointer;font:inherit;border:0;background:transparent;color:inherit;border-radius:8px;display:flex;gap:8px;align-items:center}
button:hover{background:#edf4ff;color:#1368e4}
iframe{display:block;background:transparent}
#launcher{z-index:3;position:absolute;top:4px;right:46px;height:24px;display:flex;align-items:center;gap:5px}
#launcher button{background:#f8fbffd9;font-size:12px;font-weight:500;padding:3px 10px;height:23px;box-shadow:0 0 0 1px #19387b14;color:#3e537a;gap:6px}
#launcher button:hover{background:white;color:#076cf2}
#launcher svg{width:14px;height:14px}
#dropdown{display:none;position:absolute;top:34px;right:44px;width:min(470px,93vw);padding:18px;z-index:10;background:#fffffff9;border:1px solid #dce4f1;box-shadow:0 14px 44px #2136622b;border-radius:15px;backdrop-filter:blur(24px);max-height:85vh;overflow-y:auto}
#dropdown.open{display:block}
header,footer{display:flex;align-items:center;gap:10px;padding:0 5px}
strong{font-size:15px}small{color:#6e7e99;font-size:12px}
header button,footer button{margin-left:auto;color:#536b90;font-size:13px;padding:4px 8px}
#scenes{margin:13px 0;display:grid;grid-template-columns:1fr 1fr;gap:6px}
#scenes button{border:1px solid #e6ebf4;padding:11px 8px;text-align:left;font-size:13px}
#scenes button.active{border-color:#b6d2ff;background:#eff6ff;color:#145ec9}
#scenes span{color:#156ce9;font-size:11px;min-width:24px;font-weight:640}
footer{border-top:1px solid #e1e6f0;padding-top:11px}
@media(min-width:1380px) and (min-height:880px){body.thread{display:grid;place-items:center}body.thread iframe{width:1340px;height:836px;border-radius:11px;box-shadow:0 24px 66px #1b346939,0 3px 10px #34437717,0 0 0 1px #21458929}}
@media(max-width:1379px),(max-height:879px){#launcher{top:10px;right:219px}#dropdown{top:45px;right:82px}}
</style></head>
<body><iframe id="view" title="Argus Windows 交互演示"></iframe>
<div id="launcher"><button id="back" title="返回上一演示" hidden>← 返回</button><button id="toggle" aria-expanded="false"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="2" y="2" width="6" height="6" rx="1.5"/><rect x="12" y="2" width="6" height="6" rx="1.5"/><rect x="2" y="12" width="6" height="6" rx="1.5"/><rect x="12" y="12" width="6" height="6" rx="1.5"/></svg>演示目录</button></div>
<section id="dropdown"><header><img src="${brand}" width="29" height="29"/><strong>Argus · Windows</strong><button id="dismiss">关闭　×</button></header><div id="scenes"></div><footer><small>本地模拟数据，关闭后不保留设置。</small><button id="reset">重置演示</button></footer></section><script>
(${launcher.toString()})(...${data})
</script>
<template id="third-party-notices"><pre>${notices}</pre></template>
</body></html>
`.trimStart()
if (process.argv.includes('--check'))
  assert(
    read('../design/prototypes/Argus-Windows.html') === html,
    '请重新运行 node scripts/portable.mjs',
  )
else writeFileSync(output, html)
console.log('Offline prototype ready:', windows.length, 'modules,', scenes.length, 'routes')
