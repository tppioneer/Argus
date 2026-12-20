import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
const root = fileURLToPath(new URL('../', import.meta.url))
const design = root + '../design/assets/'
const check = process.argv.includes('--check')
let count = 0
function asset(source, destination) {
  const src = readFileSync(root + source)
  const out = design + destination
  if (check) {
    if (!src.equals(readFileSync(out))) throw new Error('设计资源与依赖不一致 ' + destination)
  } else {
    mkdirSync(dirname(out), { recursive: true })
    writeFileSync(out, src)
  }
  count++
}
for (const name of ['inter', 'noto-sans-sc']) {
  const pkg = 'node_modules/@fontsource-variable/' + name + '/'
  const css = readFileSync(root + pkg + 'index.css', 'utf8')
  for (const file of [
    'index.css',
    ...[...css.matchAll(/url\(\.\/(files\/[\w-]+\.woff2)\)/g)].map((m) => m[1]),
  ]) {
    asset(pkg + file, 'fonts/' + name + '/' + file)
  }
}
const icons = new Set()
for (const file of readdirSync(root + 'src', { recursive: true }).filter((n) =>
  /\.tsx?$/.test(n),
)) {
  const code = readFileSync(root + 'src/' + file, 'utf8')
  for (const match of code.matchAll(/@lobehub\/icons-static-svg\/icons\/([\w-]+\.svg)/g))
    icons.add(match[1])
}
for (const name of icons)
  asset('node_modules/@lobehub/icons-static-svg/icons/' + name, 'icons/' + name)
for (const name of ['Argus.svg', 'argusBot.svg']) asset('src/assets/brand/' + name, 'brand/' + name)
console.log('设计资源已核对 · ' + count + ' 文件，含 ' + icons.size + ' 个外部 SVG 图标')
