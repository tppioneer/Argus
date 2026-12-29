import pkg from '../../package.json?raw'
import { Unzip, UnzipInflate, strFromU8 } from 'fflate'

const MB = 1024 * 1024
const asset = /^assets\/[a-zA-Z0-9_-]{1,40}\.png$/
function check(ok: unknown, message = '装扮字段或参数不符合 v1 规范'): asserts ok {
  if (!ok) throw new Error(message)
}
function exact(value: unknown, keys: string[]): asserts value is Record<string, unknown> {
  check(
    !!value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      Object.keys(value).every((key) => keys.includes(key)),
  )
}
function num(v: unknown, min: number, max: number, fallback: number) {
  if (v === undefined) return fallback
  check(typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max)
  return v
}
function label(v: unknown, re: RegExp) {
  check(typeof v === 'string' && re.test(v))
  return v
}
function version(v: unknown) {
  return label(v, /^\d{1,3}(\.\d{1,3}){3}$/)
    .split('.')
    .reduce((n, x) => 1000 * n + Number(x), 0)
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
        (f.name === 'manifest.json' || f.name === 'preview.png' || asset.test(f.name)),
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
export async function decodeScene(bytes: Uint8Array) {
  check(bytes.length <= MB, '请选择 1 MiB 以内的 ZIP')
  const files = extract(bytes)
  const m: unknown = JSON.parse(strFromU8(files.get('manifest.json')!))
  exact(m, [
    'schemaVersion',
    'id',
    'name',
    'author',
    'version',
    'minClient',
    'maxClient',
    'layers',
    'effects',
  ])
  const current = version(JSON.parse(pkg).version.replace('-live.', '.'))
  check(
    m.schemaVersion === 1 && version(m.minClient) <= current && current <= version(m.maxClient),
    '当前 Argus 版本与此装扮不兼容',
  )
  const id = label(m.id, /^[a-z][a-z0-9-]{0,31}$/)
  const name = label(m.name, /^[^\x00-\x1f]{1,24}$/)
  const author = label(m.author, /^[^\x00-\x1f]{1,40}$/)
  const release = label(m.version, /^\d{1,3}(\.\d{1,3}){2}$/)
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
  function image(key: unknown) {
    const path = label(key, asset)
    const value = images.get(path)
    check(value, '找不到素材 ' + path)
    return value
  }
  check(Array.isArray(m.layers) && m.layers.length <= 8)
  const layers = m.layers
    .map((v: unknown) => {
      exact(v, [
        'anchor',
        'light',
        'dark',
        'scale',
        'offsetX',
        'offsetY',
        'z',
        'minWidth',
        'interaction',
      ])
      const anchor = label(v.anchor, /^(left|right|background|bottom)$/)
      const light = image(v.light)
      return {
        anchor,
        light,
        dark: v.dark === undefined ? light : image(v.dark),
        scale: num(v.scale, 0.2, 2, 1),
        offsetX: num(v.offsetX, -120, 120, 0),
        offsetY: num(v.offsetY, -120, 120, 0),
        z: num(v.z, 0, 10, 0),
        minWidth: num(v.minWidth, 0, 3000, 0),
        swing:
          v.interaction === undefined ? false : label(v.interaction, /^(swing|none)$/) === 'swing',
      }
    })
    .sort((a, b) => a.z - b.z)
  const fx = m.effects === undefined ? {} : m.effects
  exact(fx, ['density', 'speed', 'height', 'radius', 'swing', 'returnMs'])
  return {
    id,
    name,
    author,
    release,
    preview: images.get('preview.png')!,
    layers,
    density: num(fx.density, 0, 180, 90),
    speed: num(fx.speed, 5, 100, 35),
    height: num(fx.height, 0, 60, 32),
    radius: num(fx.radius, 8, 80, 32),
    swing: num(fx.swing, 0, 15, 8),
    returnMs: num(fx.returnMs, 300, 3000, 1200),
  }
}
export type Scene = Awaited<ReturnType<typeof decodeScene>>
