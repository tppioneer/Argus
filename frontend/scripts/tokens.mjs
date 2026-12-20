import { readFile, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const input = new URL('../../design/tokens.json', import.meta.url)
const output = new URL('../src/styles/tokens.css', import.meta.url)
const { fixed, light, dark } = JSON.parse(await readFile(input, 'utf8'))

function declarations(group) {
  return Object.entries(group)
    .map(([name, value]) => {
      assert.match(name, /^[a-z][a-z0-9-]*$/)
      assert.equal(typeof value, 'string')
      assert(value.trim() && !/[{};\n]/.test(value), '非法变量值 ' + name)
      return '  --argus-' + name + ': ' + value + ';'
    })
    .join('\n')
}

assert.deepEqual(Object.keys(light).sort(), Object.keys(dark).sort(), '主题变量必须同名')
for (const name of Object.keys(fixed)) {
  assert(!Object.hasOwn(light, name), '固定变量与主题变量重复 ' + name)
}
const css = [
  '/* Generated from design/tokens.json · node scripts/tokens.mjs */',
  ':root {',
  declarations(fixed),
  '}',
  ':root, [data-argus-theme="light"] {',
  declarations(light),
  '}',
  ':root[data-theme="dark"], [data-argus-theme="dark"] {',
  declarations(dark),
  '}',
  '',
].join('\n')
if (process.argv.includes('--check')) {
  const current = (await readFile(output, 'utf8')).replaceAll('\r\n', '\n')
  if (css !== current) {
    throw new Error('tokens.css 已过期，请在 frontend 运行 node scripts/tokens.mjs')
  }
} else {
  await writeFile(output, css)
}
console.log('Argus UI · ' + (Object.keys(fixed).length + Object.keys(light).length) + ' tokens verified')
