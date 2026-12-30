import pkg from '../../package.json?raw'
import { Unzip, UnzipInflate, strFromU8 } from 'fflate'
import {
  ASSET_PATH_RE,
  parseSceneManifest,
  type NormalizedManifest,
} from '../client/sceneManifest.js'

export type BuiltinScene = {
  id: string
  label: string
  url: string
}

export const BUILTIN_SCENES: readonly BuiltinScene[] = [
  { id: 'christmas', label: '圣诞雪景', url: '/scenes/christmas.zip' },
]

export function builtinScene(id: string): BuiltinScene | undefined {
  return BUILTIN_SCENES.find((entry) => entry.id === id)
}

const MB = 1024 * 1024
function check(ok: unknown, message = '装扮字段或参数不符合规范'): asserts ok {
  if (!ok) throw new Error(message)
}

export function encodeZip(bytes: Uint8Array) {
  let raw = ''
  for (let i = 0; i < bytes.length; i += 8192)
    raw += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return btoa(raw)
}

// Bound the actual expanded byte count, including entries with data descriptors.
function extract(bytes: Uint8Array) {
  const files = new Map<string, Uint8Array>()
  let count = 0,
    total = 0,
    finished = 0
  const unzip = new Unzip((f) => {
    if (f.name === 'assets/' && f.originalSize === 0) return
    check(
      ++count <= 12 &&
        !files.has(f.name) &&
        (f.name === 'manifest.json' || f.name === 'preview.png' || ASSET_PATH_RE.test(f.name)),
      '仅允许清单、预览图和 assets 内的 PNG',
    )
    const parts: Uint8Array[] = []
    let size = 0
    files.set(f.name, new Uint8Array())
    f.ondata = (err, part, end) => {
      check(!err, 'ZIP 解压失败')
      total += part.length
      size += part.length
      check(total <= 3 * MB && size <= (f.name === 'manifest.json' ? 16384 : MB), '主题解压后过大')
      parts.push(part)
      if (end) {
        const data = new Uint8Array(size)
        let offset = 0
        for (const chunk of parts) {
          data.set(chunk, offset)
          offset += chunk.length
        }
        files.set(f.name, data)
        finished++
      }
    }
    f.start()
  })
  unzip.register(UnzipInflate)
  for (let i = 0; i < bytes.length; i += 4096)
    unzip.push(bytes.subarray(i, i + 4096), i + 4096 >= bytes.length)
  check(
    count === finished && files.has('manifest.json') && files.has('preview.png'),
    '缺少清单或预览图，请检查 ZIP 根目录',
  )
  return files
}

export type Scene = NormalizedManifest<HTMLImageElement> & {
  preview: HTMLImageElement
}

export async function decodeScene(bytes: Uint8Array): Promise<Scene> {
  check(bytes.length <= MB, '请选择 1 MiB 以内的 ZIP')
  const files = extract(bytes)
  const rawManifest: unknown = JSON.parse(strFromU8(files.get('manifest.json')!))
  const images = new Map<string, HTMLImageElement>()
  let pixels = 0
  for (const [file, data] of files) {
    if (file === 'manifest.json') continue
    const header = new DataView(data.buffer as ArrayBuffer)
    check(
      data.length >= 33 &&
        header.getUint32(0) === 0x89504e47 &&
        header.getUint32(4) === 0x0d0a1a0a &&
        header.getUint32(12) === 0x49484452,
      '素材必须是 PNG',
    )
    const w = header.getUint32(16),
      h = header.getUint32(20)
    pixels += w * h
    check(w <= 1536 && h <= 1536 && pixels <= 4000000, '素材像素数过大')
    for (let i = 8; i + 8 < data.length; i += 12 + header.getUint32(i))
      check(header.getUint32(i + 4) !== 0x6163544c, '仅支持静态 PNG')
    const img = new Image()
    img.src = 'data:image/png;base64,' + encodeZip(data)
    await img.decode()
    images.set(file, img)
  }
  const currentVersion = String((JSON.parse(pkg) as { version: string }).version)
  const manifest = parseSceneManifest(rawManifest, currentVersion, (path) => {
    const value = images.get(path)
    check(value, '找不到素材 ' + path)
    return value
  })
  return {
    ...manifest,
    preview: images.get('preview.png')!,
  }
}
