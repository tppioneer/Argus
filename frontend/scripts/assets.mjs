import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
const root = fileURLToPath(new URL('../', import.meta.url))
const design = root + '../design/assets/'
const check = process.argv.includes('--check')
let count = 0
function output(out, src) {
  if (check) {
    if (!src.equals(readFileSync(out))) throw new Error('设计资源与依赖不一致 ' + out)
  } else {
    mkdirSync(dirname(out), { recursive: true })
    writeFileSync(out, src)
  }
}
function asset(source, destination) {
  output(design + destination, readFileSync(root + source))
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

// Include transitive production packages, even when a particular build tree-shakes them.
// Type declarations never enter the client bundle.
const { packages } = JSON.parse(readFileSync(root + 'package-lock.json', 'utf8'))
const names = new Set()
const notices = []
for (const [dir, entry] of Object.entries(packages)) {
  if (!dir || entry.dev || dir.includes('/@types/')) continue
  const pkg = JSON.parse(readFileSync(root + dir + '/package.json', 'utf8'))
  if (pkg.version !== entry.version) throw new Error('依赖版本与锁文件不符 ' + dir)
  const lobehub = pkg.name === '@lobehub/icons-static-svg'
  const name = lobehub
    ? 'lobehub'
    : pkg.name.replace(/^@fontsource-variable\//, '').replace(/^@/, '').replace('/', '-')
  const file = name + '.txt'
  if (names.has(file)) throw new Error('许可文件重名，请为各版本指定单独的路径 ' + pkg.name)
  names.add(file)
  const dest = 'licenses/' + file
  if (lobehub) {
    // This package ships icons and package metadata, without a LICENSE file.
    const notice = readFileSync(design + dest, 'utf8')
    const title = `LobeHub Icons · ${pkg.name} ${pkg.version}\n${pkg.homepage}\n`
    if (
      pkg.license !== 'MIT' ||
      !notice.startsWith(title) ||
      !notice.includes('MIT License\n\nCopyright (c) LobeHub')
    )
      throw new Error('请核对 LobeHub 许可及版本 ' + dest)
    count++
  } else {
    const license = readdirSync(root + dir).find((n) => /^licen[cs]e(\.md|\.txt)?$/i.test(n))
    if (!license) throw new Error('未找到许可文件 ' + pkg.name)
    asset(dir + '/' + license, dest)
  }
  notices.push(pkg.name + '@' + pkg.version + '\n\n' + readFileSync(design + dest, 'utf8').trim())
}
for (const file of readdirSync(design + 'licenses/')) {
  if (!names.has(file)) throw new Error('请核对不再使用的许可文件 ' + file)
}
// Vite serves this notice from the same public assets embedded in the desktop app.
const notice = notices.join('\n\n' + '-'.repeat(72) + '\n\n') + '\n'
output(root + 'public/THIRD-PARTY-NOTICES.txt', Buffer.from(notice))
console.log(
  `设计资源已核对 · ${count} 文件，含 ${icons.size} 个外部 SVG 图标、${names.size} 份许可，另核对分发声明`,
)
