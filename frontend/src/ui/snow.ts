import { createWeather } from './snowfall.js'
import type { Scene } from './scenes.js'

function hexToRgb(hex: string): string {
  const n = parseInt(hex.slice(1), 16)
  return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`
}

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
  let weather: ReturnType<typeof createWeather> | undefined
  let previous: { x: number; y: number; time: number } | undefined

  const layers = scene.layers.map((layer) => ({
    ...layer,
    start: -Infinity,
    direction: 1,
    impulse: 1,
    over: false,
    shown: false,
    mask: document.createElement('canvas'),
    transform: new DOMMatrix(),
  }))

  // Build unified z-ordered draw queue combining static/animated layers and weather effects
  type DrawItem =
    | { kind: 'layer'; z: number; order: number; index: number }
    | { kind: 'effect'; z: number; order: number; index: number }
  const queue: DrawItem[] = [
    ...layers.map((l, index) => ({ kind: 'layer' as const, z: l.z, order: index, index })),
    ...scene.effects.map((e, index) => ({
      kind: 'effect' as const,
      z: e.z,
      order: layers.length + index,
      index,
    })),
  ].sort((a, b) => a.z - b.z || a.order - b.order)

  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const still = () => reduced || motion.matches
  const dark = () => document.documentElement.dataset.theme === 'dark'

  function clipMargins() {
    ctx.beginPath()
    if (preview) {
      ctx.rect(0, top, w, h - top)
    } else {
      ctx.rect(0, top, edge, h - top)
      ctx.rect(w - edge, top, edge, h - top)
    }
    ctx.clip()
  }

  function drawBackdrop(night: boolean) {
    const bd = scene.backdrop
    if (!bd || edge < 12) return
    const tint = night ? bd.dark : bd.light
    if (tint && tint.opacity > 0) {
      const rgb = hexToRgb(tint.edgeTint)
      const span = preview ? w * 0.45 : edge + 16
      const gradL = ctx.createLinearGradient(0, 0, span, 0)
      gradL.addColorStop(0, `rgba(${rgb},${tint.opacity})`)
      gradL.addColorStop(0.55, `rgba(${rgb},${(tint.opacity * 0.48).toFixed(3)})`)
      gradL.addColorStop(1, `rgba(${rgb},0)`)
      ctx.fillStyle = gradL
      ctx.fillRect(0, top, span, h - top)

      const gradR = ctx.createLinearGradient(w, 0, w - span, 0)
      gradR.addColorStop(0, `rgba(${rgb},${tint.opacity})`)
      gradR.addColorStop(0.55, `rgba(${rgb},${(tint.opacity * 0.48).toFixed(3)})`)
      gradR.addColorStop(1, `rgba(${rgb},0)`)
      ctx.fillStyle = gradR
      ctx.fillRect(w - span, top, span, h - top)
    }
    if (night && bd.glow && bd.glow.opacity > 0) {
      const gx = bd.glow.side === 'left' ? Math.min(edge * 0.48, 120) : w - Math.min(edge * 0.48, 120)
      const gy = h - Math.min(130, (h - top) * 0.25)
      const gr = Math.min(155, Math.max(85, edge * 0.72))
      const breathe = still() ? 1 : 0.88 + Math.sin(clock * 1.6) * 0.12
      const rgb = hexToRgb(bd.glow.color)
      const g = ctx.createRadialGradient(gx, gy, 8, gx, gy, gr)
      g.addColorStop(0, `rgba(${rgb},${(bd.glow.opacity * breathe).toFixed(3)})`)
      g.addColorStop(0.6, `rgba(${rgb},${(bd.glow.opacity * 0.28 * breathe).toFixed(3)})`)
      g.addColorStop(1, `rgba(${rgb},0)`)
      ctx.fillStyle = g
      ctx.fillRect(gx - gr, gy - gr, gr * 2, gr * 2)
    }
  }

  function drawLayer(index: number, night: boolean, isStill: boolean) {
    const layer = layers[index]!
    layer.shown = false
    if ((!preview && w < layer.minWidth) || edge < 24) return
    const img = night ? layer.dark : layer.light
    const isTopCorner = layer.anchor === 'top-left' || layer.anchor === 'top-right'
    const isBottomCorner = layer.anchor === 'bottom-left' || layer.anchor === 'bottom-right'
    const isSide = isTopCorner || isBottomCorner
    const isLeft = layer.anchor === 'bottom-left' || layer.anchor === 'top-left'

    const maxSideHeight = preview
      ? (h - top) * (isTopCorner ? 0.56 : 0.86)
      : isTopCorner
        ? Math.min(148, (h - top) * 0.28)
        : isLeft
          ? 234
          : 204 // Keep right quick-action hub (248px above bottom) clear

    const baseWidth = isSide
      ? Math.min(isTopCorner ? 196 : 184, edge * 0.88)
      : w
    const size = Math.min(
      baseWidth * layer.scale,
      isSide ? (preview ? w * 0.44 : edge - 4) : w,
      (maxSideHeight * img.width) / img.height,
      ((h - top) * (layer.anchor === 'bottom' || layer.anchor === 'top' ? 0.18 : 0.85) * img.width) /
        img.height,
    )
    if (size < 1) return
    const height = (size * img.height) / img.width

    const cap = Math.min(scene.height, h * 0.15)
    let x: number
    if (isTopCorner) {
      x = (isLeft ? 0 : w) + layer.offsetX
    } else if (isBottomCorner) {
      x = (isLeft ? Math.min(edge * 0.48, 126) : w - Math.min(edge * 0.48, 112)) + layer.offsetX
    } else {
      x = w / 2 + layer.offsetX
    }

    let y: number
    if (layer.anchor === 'background') {
      y = (h + height + top) / 2 + layer.offsetY
    } else if (isTopCorner || layer.anchor === 'top') {
      y = top + layer.offsetY
    } else if (isBottomCorner) {
      y = h - Math.min(cap * 0.22, 8) + layer.offsetY
    } else {
      y = h + layer.offsetY
    }

    // Declarative idle motion (sway / pulse / float) + velocity-modulated interactive swing
    let angle = 0
    let alpha = layer.opacity
    let dy = 0

    if (!isStill) {
      const m = layer.motion
      const phase = (clock * 1000 * Math.PI * 2) / m.periodMs + index * 1.3
      if (m.type === 'sway') {
        angle += (Math.sin(phase) * m.amplitude * Math.PI) / 180
      } else if (m.type === 'pulse') {
        alpha *= clamp01(1 - m.amplitude * 0.5 + Math.sin(phase) * m.amplitude * 0.5)
      } else if (m.type === 'float') {
        dy += Math.sin(phase) * m.amplitude
      }
      const age = ((clock - layer.start) * 1000) / layer.returnMs
      if (age >= 0 && age < 1) {
        const damped = Math.sin(age * 11) * Math.pow(1 - age, 2.2)
        angle += (damped * layer.direction * layer.swingLimit * layer.impulse * Math.PI) / 180
      } else if (layer.swing && isBottomCorner) {
        // Subtle organic wind micro-breathe on interactive trees
        angle += (Math.sin(clock * 0.85 + index * 1.4) * 0.32 * Math.PI) / 180
      }
    }

    if (layer.blendMode !== 'source-over' && !night) {
      alpha *= 0.45
    }
    if (alpha <= 0.01) return

    ctx.save()
    ctx.globalAlpha = alpha
    ctx.globalCompositeOperation = layer.blendMode

    // Position pivot cleanly for top-hanging vs bottom-standing decorations
    if (isTopCorner) {
      ctx.translate(x, y + dy)
      ctx.rotate(angle)
      if (layer.flipX) ctx.scale(-1, 1)
      const drawX = isLeft ? (layer.flipX ? -size : 0) : layer.flipX ? 0 : -size
      ctx.drawImage(img, drawX, -2, size, height)
    } else {
      const pivotY = layer.pivot === 'top' ? y - height : layer.pivot === 'center' ? y - height / 2 : y
      ctx.translate(x, pivotY + dy)
      ctx.rotate(angle)
      if (layer.flipX) ctx.scale(-1, 1)
      const drawY = layer.pivot === 'top' ? 0 : layer.pivot === 'center' ? -height / 2 : -height
      ctx.drawImage(img, -size / 2, drawY, size, height)
      if (layer.swing && !isStill) {
        if (
          layer.mask.width !== img.width ||
          layer.mask.dataset.src !== (night ? 'dark' : 'light')
        ) {
          layer.mask.width = img.width
          layer.mask.height = img.height
          layer.mask.dataset.src = night ? 'dark' : 'light'
          layer.mask.getContext('2d', { willReadFrequently: true })!.drawImage(img, 0, 0)
        }
        // Compute transform matching the exact drawImage rectangle (-size/2, drawY, size, height)
        const hitMatrix = ctx
          .getTransform()
          .translate(-size / 2, drawY)
          .scale(size / img.width, height / img.height)
        layer.transform = hitMatrix.inverse()
        layer.shown = true
      }
    }
    ctx.restore()
  }

  function draw(dt: number) {
    if (!w || !h) return
    const isStill = still()
    if (!isStill) clock += dt
    const night = dark()
    weather?.advance(dt, clock, isStill)

    ctx.clearRect(0, 0, w, h)
    // Ambient backdrop mist inside side margins
    ctx.save()
    clipMargins()
    drawBackdrop(night)
    ctx.restore()

    // Unified z-sorted rendering: side layers & side effects stay in side margins;
    // sky flyby glides cleanly across the upper sky behind user & agent text boxes (canvas z-index: -1).
    for (const item of queue) {
      if (item.kind === 'layer') {
        ctx.save()
        clipMargins()
        drawLayer(item.index, night, isStill)
        ctx.restore()
      } else {
        const ef = scene.effects[item.index]!
        ctx.save()
        if (ef.type === 'flyby') {
          ctx.beginPath()
          ctx.rect(0, top, w, h - top)
          ctx.clip()
        } else {
          clipMargins()
        }
        weather?.drawEffect(ctx, item.index, clock, night, isStill)
        ctx.restore()
      }
    }
  }

  function move(e: PointerEvent) {
    if (still() || !visible || document.hidden) return
    const bounds = canvas.getBoundingClientRect()
    if (!bounds.width || !bounds.height) return
    const x = ((e.clientX - bounds.left) * w) / bounds.width,
      y = ((e.clientY - bounds.top) * h) / bounds.height
    const dx = x - (previous?.x ?? x)
    const elapsed = previous ? Math.max(8, e.timeStamp - previous.time) : 16
    const current = { x, y, time: e.timeStamp }
    if (
      previous &&
      (preview ||
        Math.min(x, previous.x) < edge + scene.radius ||
        Math.max(x, previous.x) > w - edge - scene.radius)
    ) {
      weather?.brush(previous, current, elapsed)
    }
    previous = current
    for (const layer of layers) {
      if (!layer.shown) continue
      const p = layer.transform.transformPoint(
        new DOMPoint((x * canvas.width) / w, (y * canvas.height) / h),
      )
      const hit =
        (preview || x < edge || x > w - edge) &&
        y >= top &&
        p.x >= 0 &&
        p.y >= 0 &&
        p.x < layer.mask.width &&
        p.y < layer.mask.height &&
        layer.mask.getContext('2d')!.getImageData(Math.floor(p.x), Math.floor(p.y), 1, 1).data[3]! >
          50
      if (hit && !layer.over) {
        const speed = Math.min(1, Math.abs(dx) / Math.max(8, elapsed) * 0.9)
        layer.direction = dx < 0 ? -1 : 1
        layer.impulse = 0.45 + speed * 0.55
        layer.start = clock
        if (scene.density > 0) weather?.puff(x, y, layer.direction * (32 + speed * 26), 0.42, 10)
      }
      layer.over = hit
    }
  }

  function leave() {
    previous = undefined
    for (const layer of layers) layer.over = false
  }

  function tick(now: number) {
    draw(last ? Math.min((now - last) / 1000, 0.05) : 0)
    last = now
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
    edge = preview ? w / 2 : Math.max(0, Math.floor((w - center) / 2) - 12)
    weather = edge > 0 ? createWeather(scene, w, h, edge, top, preview) : undefined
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

function clamp01(v: number) {
  return Math.min(1, Math.max(0, v))
}
