import type { Scene } from './scenes.js'

// Logical pixels follow Argus zoom. Pointer coordinates arrive in viewport pixels.
export function paintScene(
  canvas: HTMLCanvasElement,
  scene: Scene,
  reduced: boolean,
  preview: boolean,
) {
  const host = canvas.parentElement!
  const ctx = canvas.getContext('2d')!
  let w = 0,
    h = 0,
    edge = 0,
    top = 0,
    frame = 0,
    last = 0,
    clock = 0,
    visible = false
  let minimised = false
  let ground = new Float32Array()
  let previous: { x: number; y: number } | undefined
  const layers = scene.layers.map((layer) => ({
    ...layer,
    start: -Infinity,
    direction: 1,
    over: false,
    shown: false,
    mask: document.createElement('canvas'),
    transform: new DOMMatrix(),
  }))
  const flakes = Array.from({ length: Math.ceil(scene.density) }, () => ({
    x: Math.random(),
    y: Math.random(),
    r: 0.65 + Math.random() * 1.75,
  }))
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const still = () => reduced || motion.matches
  const dark = () => document.documentElement.dataset.theme === 'dark'
  function draw(dt: number) {
    if (!w || !h) return
    clock += dt
    const night = dark()
    ctx.clearRect(0, 0, w, h)
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, top, edge, h - top)
    ctx.rect(w - edge, top, edge, h - top)
    ctx.clip()
    const cap = Math.min(scene.height, h * 0.15)
    for (const layer of layers) {
      layer.shown = false
      if ((!preview && w < layer.minWidth) || edge < 24) continue
      const img = night ? layer.dark : layer.light
      const side = layer.anchor === 'left' || layer.anchor === 'right'
      const size = Math.min(
        (side ? Math.min(176, edge * 0.86) : w) * layer.scale,
        side ? edge - 6 : w,
        ((h - top) * (layer.anchor === 'bottom' ? 0.14 : 0.85) * img.width) / img.height,
      )
      if (size < 1) continue
      const height = (size * img.height) / img.width
      const x = (side ? (layer.anchor === 'left' ? edge / 2 : w - edge / 2) : w / 2) + layer.offsetX
      const y =
        (layer.anchor === 'background' ? (h + height + top) / 2 : h - cap * 0.22) + layer.offsetY
      const age = ((clock - layer.start) * 1000) / scene.returnMs
      const angle =
        age < 1
          ? (Math.sin(age * 12) * (1 - age) ** 2 * layer.direction * scene.swing * Math.PI) / 180
          : 0
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(angle)
      ctx.translate(-size / 2, -height)
      ctx.drawImage(img, 0, 0, size, height)
      if (layer.swing && !still()) {
        if (
          layer.mask.width !== img.width ||
          layer.mask.dataset.src !== (night ? 'dark' : 'light')
        ) {
          layer.mask.width = img.width
          layer.mask.height = img.height
          layer.mask.dataset.src = night ? 'dark' : 'light'
          layer.mask.getContext('2d', { willReadFrequently: true })!.drawImage(img, 0, 0)
        }
        layer.transform = ctx
          .getTransform()
          .scale(size / img.width, height / img.height)
          .inverse()
        layer.shown = true
      }
      ctx.restore()
    }
    ctx.fillStyle = night ? '#dfedff' : '#74a8d9'
    for (const f of flakes) {
      f.y = (f.y + (dt * scene.speed * (0.4 + f.r * 0.45)) / h) % 1
      const x = f.x * w + Math.sin(clock * 0.85 + f.y * 6 + f.x * 20) * 10
      if (x > edge && x < w - edge) continue
      ctx.globalAlpha = 0.18 + f.r * 0.21
      const y = f.y * h
      ctx.beginPath()
      ctx.arc(x, y, f.r, 0, Math.PI * 2)
      ctx.fill()
      if (f.r > 1.9) {
        ctx.fillRect(x - 4, y - 0.5, 8, 1)
        ctx.fillRect(x - 0.5, y - 4, 1, 8)
      }
    }
    ctx.globalAlpha = 1
    if (cap) {
      const fill = ctx.createLinearGradient(0, h - cap, 0, h)
      fill.addColorStop(0, night ? '#a9c7e7' : '#c2ddf9')
      fill.addColorStop(1, night ? '#466383' : '#edf6ff')
      ctx.fillStyle = fill
      ctx.beginPath()
      ctx.moveTo(0, h)
      for (let x = 0; x < w; x++) {
        const inset = Math.min(x, w - 1 - x)
        if (inset >= edge) {
          ctx.lineTo(x, h)
          continue
        }
        const peak =
          cap *
          (0.67 + 0.19 * Math.sin(x / 43) + 0.12 * Math.cos(x / 21)) *
          Math.min(1, (edge - inset) / 36)
        const v = ground[x]!
        ground[x] = Math.min(
          peak,
          v < 0 ? peak * (still() ? 1 : 0.46) : v + (dt * scene.density) / 95,
        )
        ctx.lineTo(x, h - ground[x]!)
      }
      ctx.lineTo(w, h)
      ctx.fill()
    }
    ctx.restore()
  }
  function move(e: PointerEvent) {
    if (still() || !visible || document.hidden) return
    const bounds = canvas.getBoundingClientRect()
    const x = ((e.clientX - bounds.left) * w) / bounds.width,
      y = ((e.clientY - bounds.top) * h) / bounds.height
    const prev = previous ?? { x, y }
    previous = { x, y }
    // Erase only the capsule swept by this pointer segment, never a whole bank.
    const r = scene.radius,
      dx = x - prev.x,
      dy = y - prev.y
    if (Math.max(y, prev.y) > h - scene.height - r) {
      const steps = Math.ceil(Math.hypot(dx, dy) / 4) || 1
      for (let k = 0; k <= steps; k++) {
        const px = prev.x + (dx * k) / steps,
          py = prev.y + (dy * k) / steps
        for (let i = Math.max(0, Math.ceil(px - r)); i < Math.min(w, px + r); i++) {
          const cut = h - py - Math.sqrt(Math.max(0, r * r - (px - i) ** 2))
          ground[i] = Math.min(ground[i]!, Math.max(0, cut))
        }
      }
    }
    for (const layer of layers) {
      if (!layer.shown) continue
      const p = layer.transform.transformPoint(
        new DOMPoint((x * canvas.width) / w, (y * canvas.height) / h),
      )
      const hit =
        (x < edge || x > w - edge) &&
        y >= top &&
        p.x >= 0 &&
        p.y >= 0 &&
        p.x < layer.mask.width &&
        p.y < layer.mask.height &&
        layer.mask.getContext('2d')!.getImageData(Math.floor(p.x), Math.floor(p.y), 1, 1).data[3]! >
          50
      if (hit && !layer.over) {
        layer.direction = dx < 0 ? -1 : 1
        layer.start = clock
      }
      layer.over = hit
    }
  }
  function leave() {
    previous = undefined
    for (const layer of layers) layer.over = false
  }
  function tick(now: number) {
    if (now - last >= 32) {
      draw(last ? Math.min((now - last) / 1000, 0.08) : 0)
      last = now
    }
    frame = requestAnimationFrame(tick)
  }
  function resume() {
    cancelAnimationFrame(frame)
    last = 0
    leave()
    if (minimised || document.hidden || !visible) return
    if (still()) for (const layer of layers) layer.start = -Infinity
    draw(0)
    if (!still()) frame = requestAnimationFrame(tick)
  }
  function resize() {
    w = canvas.clientWidth
    h = canvas.clientHeight
    const dpr = Math.min(devicePixelRatio, 2)
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    top = preview ? 0 : (host.querySelector<HTMLElement>('.live-bar')?.offsetHeight ?? 0)
    const center = Math.max(
      ...Array.from(
        host.querySelectorAll<HTMLElement>('.composer,.live-stream,.reader article'),
        (el) => el.offsetWidth,
      ),
      Math.min(w * 0.68, 838),
    )
    edge = preview ? w / 2 : Math.max(0, Math.floor((w - center) / 2) - 16)
    ground = new Float32Array(w).fill(-1)
    resume()
  }
  const off = window.wails?.Events?.On('argus:minimised', ({ data }) => {
    minimised = (Array.isArray(data) ? data[0] : data) === true
    resume()
  })
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  const intersection = new IntersectionObserver(([v]) => {
    visible = !!v?.isIntersecting
    resume()
  })
  intersection.observe(canvas)
  const theme = new MutationObserver(resume)
  theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
  document.addEventListener('visibilitychange', resume)
  motion.addEventListener('change', resume)
  host.addEventListener('pointermove', move, { passive: true })
  host.addEventListener('pointerleave', leave)
  return () => {
    cancelAnimationFrame(frame)
    off?.()
    observer.disconnect()
    intersection.disconnect()
    theme.disconnect()
    motion.removeEventListener('change', resume)
    document.removeEventListener('visibilitychange', resume)
    host.removeEventListener('pointermove', move)
    host.removeEventListener('pointerleave', leave)
  }
}
