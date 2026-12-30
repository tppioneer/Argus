// Regenerate public/THIRD-PARTY-NOTICES.txt from the production packages in package-lock.json.
// Each package keeps its own copyright and licence text; nothing is relicensed.
// Type-only @types packages ship no code. Packages without a licence file use notices/<scope__name>.txt.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const lock = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8'))
const separator = '-'.repeat(72)
const licenceFile = /^(licen[cs]e|copying|notice)(\.|-|$)/i

const sections = Object.entries(lock.packages)
  .filter(([path, entry]) => path && !entry.dev && !entry.optional && !entry.link && !path.includes('node_modules/@types/'))
  .map(([path, entry]) => {
    const name = entry.name ?? path.slice(path.lastIndexOf('node_modules/') + 'node_modules/'.length)
    const dir = join(root, path)
    if (!existsSync(dir)) throw new Error(`Run npm ci before generating notices: ${name}`)
    const texts = readdirSync(dir)
      .filter((file) => licenceFile.test(file))
      .sort()
      .map((file) => readFileSync(join(dir, file), 'utf8').replace(/\r\n/g, '\n').trim())
    const override = join(root, 'notices', `${name.replace('/', '__')}.txt`)
    if (!texts.length && existsSync(override)) texts.push(readFileSync(override, 'utf8').replace(/\r\n/g, '\n').trim())
    if (!texts.length) throw new Error(`No licence text for ${name}; add notices/${name.replace('/', '__')}.txt`)
    const body = texts.join('\n\n')
    return { id: `${name}@${entry.version}`, body }
  })
  .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))

const output = sections.map(({ id, body }) => `${id}\n\n${body}\n`).join(`\n${separator}\n\n`)
writeFileSync(join(root, 'public', 'THIRD-PARTY-NOTICES.txt'), output)
console.log(`THIRD-PARTY-NOTICES.txt: ${sections.length} packages`)
