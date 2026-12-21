import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import ts from 'typescript'
import { reviewSpec } from './specs.mjs'
const at = (name) => new URL('../' + name, import.meta.url)
const read = (name) => readFileSync(at(name), 'utf8').replaceAll('\r\n', '\n')
const { pages, toc } = JSON.parse(read('../design/screens.json'))
const rows = read('../design/SCREENS.md')
  .split('\n')
  .filter((l) => l.includes('](screenshots/'))
assert.equal(pages.length, 182)
assert.equal(toc.length, 14)
assert.equal(rows.length, pages.length)
assert.equal(new Set(pages.map((p) => p.file)).size, pages.length)
assert.deepEqual(
  toc.flatMap((group, k) => {
    const items = pages.slice(group.start - 1, group.end)
    for (const item of items) {
      assert.equal(item.k, k)
      assert.equal(item.group, group.name)
    }
    return items.map((item) => item.no)
  }),
  pages.map((p) => p.no),
)
const manifest = []
const gallery = pages.map((p, i) => {
  const [, anchor, item, step, note] = rows[i].split('|').map((x) => x.trim())
  assert.equal(p.n, i + 1)
  assert.equal(anchor, '[' + p.no + ' · ' + p.title + '](screenshots/' + p.file + ')', p.no)
  assert.equal(note, p.note, p.no)
  const route = item.slice(1, -1)
  assert(
    /^\/argus-[\w-]+\.html(#[\w-]+)?$/.test(route) && existsSync(at(route.slice(1).split('#')[0])),
    route,
  )
  const png = readFileSync(at('../design/screenshots/' + p.file))
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [2832, 1800])
  const hash = createHash('sha256').update(png).digest('hex')
  manifest.push(hash + '  ' + p.file)
  const row = { ...p, step, route }
  return { ...row, ...reviewSpec(row, hash) }
})
const check = process.argv.includes('--check')
function output(name, text) {
  if (!check) writeFileSync(at(name), text)
  else if (!existsSync(at(name)) || read(name) !== text)
    throw Error(name + ' 与设计来源不一致，检查变动后运行 npm run gallery。')
}
const hashes = manifest.join('\n') + '\n'
if (process.argv.includes('--record-baseline'))
  writeFileSync(at('../design/screenshots.sha256'), hashes)
if (read('../design/screenshots.sha256') !== hashes)
  throw new Error('原图哈希变化，请核对来源，不要用测试产物替换原型。')
const client = ts.transpileModule(read('src/entries/guide.ts'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
}).outputText
const html = read('src/guide/template.html')
  .replace('GALLERY_STYLE', () =>
    ['styles/tokens', 'styles/scrollbars', 'guide/gallery']
      .map((name) => read('src/' + name + '.css'))
      .join('\n'),
  )
  .replace('RECORDS_JSON', () => JSON.stringify(gallery).replaceAll('<', '\\u003c'))
output(
  '../design/index.html',
  html
    .replace('<html lang=', '<html data-offline lang=')
    .replaceAll('BRAND_URL', 'assets/brand/Argus.svg')
    .replace('GALLERY_SCRIPT', () => '<script>\n' + client + '</script>'),
)
output(
  'guide.html',
  html
    .replaceAll('BRAND_URL', './src/assets/brand/Argus.svg')
    .replace('GALLERY_SCRIPT', '<script type="module" src="./src/entries/guide.ts"></script>'),
)
console.log('设计索引及参考图已校验 · ' + gallery.length + ' PNG')
