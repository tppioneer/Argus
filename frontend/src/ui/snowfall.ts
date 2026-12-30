import type {
  AmbientEffectSpec,
  FlybyEffectSpec,
  GroundEffectSpec,
  ParticlesEffectSpec,
  SnowEffectSpec,
} from '../client/sceneManifest.js'
import type { Scene } from './scenes.js'

type Point = { x: number; y: number }
const clamp = (x: number) => Math.min(1, Math.max(0, x))
const smooth = (x: number) => clamp(x) ** 2 * (3 - 2 * clamp(x))
const random = (low: number, high: number) => low + Math.random() * (high - low)

function hexToRgb(hex: string): string {
  const n = parseInt(hex.slice(1), 16)
  return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`
}

// ---------- Soft Feathered Interactive Snowbank (No Hard 2px Border, No Pixel Specks) ----------
type SnowBank = ReturnType<typeof createBank>

function createBank(
  left: number,
  width: number,
  h: number,
  cap: number,
  innerSide: 'left' | 'right' | 'none',
) {
  const count = Math.max(2, Math.ceil(width / 3))
  const step = width / count
  const seed = innerSide === 'right' ? 0 : 73
  const cells = Array.from({ length: count + 1 }, (_, i) => {
    const x = i * step
    const distFromInner =
      innerSide === 'none' ? width : innerSide === 'right' ? width - x : x
    const margin =
      innerSide === 'none' ? 1 : smooth(distFromInner / Math.min(width * 0.62, 110))
    const ripple = Math.sin((x + seed) / 42) * 0.12 + Math.cos((x - seed) / 21) * 0.05
    const limit = cap * margin
    const rest = limit * (0.76 + ripple)
    return {
      x: left + x,
      rest,
      limit,
      depth: rest * 0.88,
      velocity: 0,
      glintPhase: Math.random() * Math.PI * 2,
      glintY: Math.random(),
    }
  })

  function at(x: number) {
    return cells[Math.max(0, Math.min(count, Math.round((x - left) / step)))]!
  }

  function sweep(a: Point, b: Point, r: number, speed: number) {
    const dx = b.x - a.x,
      dy = b.y - a.y
    const dist = Math.hypot(dx, dy)
    if (
      !dist ||
      !cap ||
      Math.min(a.x, b.x) > left + width + r ||
      Math.max(a.x, b.x) < left - r
    )
      return 0
    let displaced = 0
    for (const c of cells) {
      const t = clamp(((c.x - a.x) * dx + (h - c.depth - a.y) * dy) / (dist * dist))
      const side = (c.x - a.x - t * dx) / r
      const lift = (h - c.depth - a.y - t * dy) / r
      const contact = smooth(1 - Math.hypot(side, Math.max(lift, 0)))
      if (!contact) continue
      const push =
        Math.min(c.depth, Math.max(0, c.depth + c.velocity * 0.08)) *
        contact *
        Math.min(1, dist / (r * 0.55)) *
        (0.42 + 0.45 * speed)
      if (!push) continue
      c.velocity -= push * 9.5
      const ridge =
        c.x + r * (Math.abs(dx) > 0.3 * dist ? Math.sign(dx) : Math.sign(side || 1))
      for (let k = -3; k <= 3; k++) {
        const rx = ridge + k * step
        if (rx >= left && rx <= left + width) at(rx).velocity += push * (4 - Math.abs(k)) * 0.42
      }
      displaced += push
    }
    return displaced
  }

  function advance(dt: number, refillRate: number) {
    for (let i = 0; i <= count; i++) {
      const c = cells[i]!
      const slope =
        (cells[i - 1]?.depth ?? c.depth) + (cells[i + 1]?.depth ?? c.depth) - 2 * c.depth
      c.velocity += slope * dt * 46
    }
    const drag = Math.exp(-9.5 * dt)
    for (const c of cells) {
      const refill = (c.rest - c.depth) * (c.depth > c.rest ? 0.62 : refillRate)
      c.depth = Math.min(
        c.limit * 1.1,
        Math.max(0, c.depth + (c.velocity * (1 - drag)) / 9.5 + dt * refill),
      )
      c.velocity *= drag
    }
  }

  function paint(ctx: CanvasRenderingContext2D, night: boolean, clock: number) {
    if (cap <= 0) return
    ctx.save()
    // Back translucent snow ridge for soft layered depth
    ctx.beginPath()
    ctx.moveTo(left, h)
    for (let i = 0; i <= count; i++) {
      const c = cells[i]!
      const y = h - c.depth * (1.22 + 0.14 * Math.sin(c.x / 34 + seed))
      if (i === 0) ctx.lineTo(c.x, y)
      else {
        const p = cells[i - 1]!
        const py = h - p.depth * (1.22 + 0.14 * Math.sin(p.x / 34 + seed))
        ctx.quadraticCurveTo(p.x, py, (p.x + c.x) / 2, (py + y) / 2)
      }
    }
    ctx.lineTo(left + width, h)
    ctx.closePath()
    const backFill = ctx.createLinearGradient(0, h - cap * 1.35, 0, h)
    if (night) {
      backFill.addColorStop(0, 'rgba(196,222,248,0.36)')
      backFill.addColorStop(0.6, 'rgba(104,138,174,0.24)')
      backFill.addColorStop(1, 'rgba(38,52,70,0.15)')
    } else {
      backFill.addColorStop(0, 'rgba(218,234,248,0.62)')
      backFill.addColorStop(0.7, 'rgba(194,218,240,0.44)')
      backFill.addColorStop(1, 'rgba(180,208,234,0.25)')
    }
    ctx.fillStyle = backFill
    ctx.fill()

    // Foreground plush snow drift
    ctx.beginPath()
    ctx.moveTo(left, h - cells[0]!.depth)
    for (let i = 0; i < count; i++) {
      const a = cells[i]!,
        b = cells[i + 1]!
      ctx.quadraticCurveTo(a.x, h - a.depth, a.x + step / 2, h - (a.depth + b.depth) / 2)
    }
    ctx.lineTo(left + width, h - cells[count]!.depth)
    ctx.lineTo(left + width, h)
    ctx.lineTo(left, h)
    ctx.closePath()

    const fill = ctx.createLinearGradient(0, h - cap, 0, h)
    if (night) {
      fill.addColorStop(0, 'rgba(232,244,255,0.92)')
      fill.addColorStop(0.28, 'rgba(192,216,240,0.84)')
      fill.addColorStop(0.72, 'rgba(108,138,170,0.72)')
      fill.addColorStop(1, 'rgba(54,72,94,0.62)')
    } else {
      fill.addColorStop(0, 'rgba(255,255,255,0.96)')
      fill.addColorStop(0.35, 'rgba(241,248,255,0.94)')
      fill.addColorStop(0.78, 'rgba(216,233,248,0.86)')
      fill.addColorStop(1, 'rgba(194,218,240,0.78)')
    }
    ctx.fillStyle = fill
    ctx.fill()

    // Delicate translucent crest sheen instead of hard 2px vector border
    ctx.beginPath()
    ctx.moveTo(left, h - cells[0]!.depth)
    for (let i = 0; i < count; i++) {
      const a = cells[i]!,
        b = cells[i + 1]!
      ctx.quadraticCurveTo(a.x, h - a.depth, a.x + step / 2, h - (a.depth + b.depth) / 2)
    }
    ctx.strokeStyle = night ? 'rgba(255,255,255,0.42)' : 'rgba(176,206,234,0.55)'
    ctx.lineWidth = 1.1
    ctx.stroke()

    // Subtle twinkling snow-crystal glints
    for (let i = 2; i < count - 2; i += 4) {
      const c = cells[i]!
      if (c.depth < 7) continue
      const tw = Math.pow(Math.max(0, Math.sin(clock * 2.1 + c.glintPhase)), 6)
      if (tw < 0.08) continue
      const sy = h - c.depth + 3 + c.glintY * (c.depth - 6)
      ctx.fillStyle = night
        ? `rgba(255,255,255,${(tw * 0.65).toFixed(3)})`
        : `rgba(255,255,255,${(tw * 0.95).toFixed(3)})`
      const sr = 1.2 + tw * 1.4
      ctx.beginPath()
      ctx.moveTo(c.x, sy - sr)
      ctx.lineTo(c.x + sr * 0.4, sy)
      ctx.lineTo(c.x, sy + sr)
      ctx.lineTo(c.x - sr * 0.4, sy)
      ctx.closePath()
      ctx.fill()
    }
    ctx.restore()
  }

  return { left, width, innerSide, at, sweep, advance, paint }
}

// ---------- Pre-rendered Multi-Morphology Snow Sprites (Dust + 6-Point Crystals + Bokeh) ----------
function buildSnowSprites(night: boolean): HTMLCanvasElement[] {
  function makeDust() {
    const s = document.createElement('canvas')
    s.width = s.height = 32
    const c = s.getContext('2d')!
    if (!night) {
      const sh = c.createRadialGradient(16, 16.8, 0, 16, 16.8, 15)
      sh.addColorStop(0, 'rgba(130,166,204,0.42)')
      sh.addColorStop(0.55, 'rgba(145,178,212,0.16)')
      sh.addColorStop(1, 'rgba(145,178,212,0)')
      c.fillStyle = sh
      c.fillRect(0, 0, 32, 32)
    }
    const g = c.createRadialGradient(16, 16, 0, 16, 16, 13)
    g.addColorStop(0, 'rgba(255,255,255,1)')
    g.addColorStop(0.35, night ? 'rgba(235,246,255,0.85)' : 'rgba(255,255,255,0.95)')
    g.addColorStop(0.75, night ? 'rgba(205,228,252,0.22)' : 'rgba(245,251,255,0.28)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    c.fillStyle = g
    c.fillRect(0, 0, 32, 32)
    return s
  }

  function makeCrystal(variant: number) {
    const s = document.createElement('canvas')
    s.width = s.height = 64
    const c = s.getContext('2d')!
    c.translate(32, 32)
    const glow = c.createRadialGradient(0, 0, 0, 0, 0, 26)
    if (night) {
      glow.addColorStop(0, 'rgba(232,245,255,0.42)')
      glow.addColorStop(0.5, 'rgba(195,224,250,0.14)')
      glow.addColorStop(1, 'rgba(195,224,250,0)')
    } else {
      glow.addColorStop(0, 'rgba(122,158,196,0.34)')
      glow.addColorStop(0.55, 'rgba(148,180,214,0.14)')
      glow.addColorStop(1, 'rgba(148,180,214,0)')
    }
    c.fillStyle = glow
    c.beginPath()
    c.arc(0, 0, 26, 0, Math.PI * 2)
    c.fill()
    if (!night) {
      c.shadowColor = 'rgba(110,148,188,0.45)'
      c.shadowBlur = 3
      c.shadowOffsetY = 1
    }
    c.strokeStyle = night ? 'rgba(248,252,255,0.96)' : 'rgba(255,255,255,0.98)'
    c.lineCap = 'round'
    const R = 21
    for (let i = 0; i < 6; i++) {
      c.save()
      c.rotate((i * Math.PI) / 3)
      c.lineWidth = variant === 0 ? 2.1 : 1.7
      c.beginPath()
      c.moveTo(0, 0)
      c.lineTo(0, -R)
      c.stroke()
      c.lineWidth = 1.45
      const b1 = R * 0.46,
        l1 = variant === 0 ? 7.5 : 6.0
      c.beginPath()
      c.moveTo(0, -b1)
      c.lineTo(-l1 * 0.72, -(b1 + l1 * 0.72))
      c.moveTo(0, -b1)
      c.lineTo(l1 * 0.72, -(b1 + l1 * 0.72))
      c.stroke()
      const b2 = R * 0.74,
        l2 = variant === 0 ? 5.2 : 4.2
      c.lineWidth = 1.2
      c.beginPath()
      c.moveTo(0, -b2)
      c.lineTo(-l2 * 0.7, -(b2 + l2 * 0.7))
      c.moveTo(0, -b2)
      c.lineTo(l2 * 0.7, -(b2 + l2 * 0.7))
      c.stroke()
      if (variant === 1) {
        c.lineWidth = 1.15
        c.beginPath()
        c.moveTo(0, -R * 0.28)
        c.lineTo(Math.sin(Math.PI / 3) * R * 0.28, -Math.cos(Math.PI / 3) * R * 0.28)
        c.stroke()
      }
      c.restore()
    }
    c.shadowBlur = 0
    c.fillStyle = '#ffffff'
    c.beginPath()
    c.arc(0, 0, 2.4, 0, Math.PI * 2)
    c.fill()
    return s
  }

  function makeBokeh() {
    const s = document.createElement('canvas')
    s.width = s.height = 48
    const c = s.getContext('2d')!
    const g = c.createRadialGradient(24, 24, 0, 24, 24, 23)
    if (night) {
      g.addColorStop(0, 'rgba(242,250,255,0.75)')
      g.addColorStop(0.42, 'rgba(225,241,255,0.42)')
      g.addColorStop(0.76, 'rgba(195,222,248,0.12)')
      g.addColorStop(1, 'rgba(195,222,248,0)')
    } else {
      g.addColorStop(0, 'rgba(255,255,255,0.88)')
      g.addColorStop(0.45, 'rgba(242,249,255,0.52)')
      g.addColorStop(0.78, 'rgba(170,200,228,0.16)')
      g.addColorStop(1, 'rgba(170,200,228,0)')
    }
    c.fillStyle = g
    c.fillRect(0, 0, 48, 48)
    return s
  }

  return [makeDust(), makeCrystal(0), makeCrystal(1), makeBokeh()]
}

const spriteCache: (HTMLCanvasElement[] | undefined)[] = []
function snowSprites(night: boolean) {
  return (spriteCache[Number(night)] ??= buildSnowSprites(night))
}

// ---------- Built-in Nordic Silhouette Santa Sleigh & Bounding Reindeer Preset ----------
function drawReindeer(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  phase: number,
  isLead: boolean,
  night: boolean,
) {
  ctx.save()
  ctx.translate(x, y + Math.sin(phase) * 2.2)
  ctx.rotate(Math.cos(phase) * 0.08)

  const bodyCol = night ? '#dce8f6' : '#3a556e'
  const trimCol = night ? '#f8d898' : '#b88a42'

  if (night) {
    const aura = ctx.createRadialGradient(0, -2, 2, 0, -2, 24)
    aura.addColorStop(0, 'rgba(220,238,255,0.14)')
    aura.addColorStop(1, 'rgba(220,238,255,0)')
    ctx.fillStyle = aura
    ctx.beginPath()
    ctx.arc(0, -2, 24, 0, Math.PI * 2)
    ctx.fill()
  }

  ctx.fillStyle = bodyCol
  ctx.strokeStyle = bodyCol
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  const fStride = Math.sin(phase)
  const bStride = Math.sin(phase + 0.7)

  // Far legs
  ctx.save()
  ctx.globalAlpha *= 0.65
  ctx.lineWidth = 2.1
  ctx.beginPath()
  ctx.moveTo(8, 2)
  ctx.quadraticCurveTo(13 + fStride * 3, 9, 17 + fStride * 6, 12 - fStride * 3)
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(-9, 2)
  ctx.quadraticCurveTo(-15 - bStride * 3, 9, -20 - bStride * 5, 11 + bStride * 2)
  ctx.stroke()
  ctx.restore()

  // Torso
  ctx.beginPath()
  ctx.moveTo(-12, 1)
  ctx.bezierCurveTo(-9, -6, 6, -6.5, 12, -1.5)
  ctx.bezierCurveTo(14, 2, 9, 5.5, 2, 5)
  ctx.bezierCurveTo(-5, 4.5, -13, 5, -12, 1)
  ctx.closePath()
  ctx.fill()

  // Tail
  ctx.beginPath()
  ctx.moveTo(-11.5, -1)
  ctx.quadraticCurveTo(-16, -4.5, -15, -1)
  ctx.quadraticCurveTo(-14, 1, -11.5, 0.5)
  ctx.fill()

  // Neck & head
  ctx.beginPath()
  ctx.moveTo(7, -3.5)
  ctx.quadraticCurveTo(11, -11, 15.5, -14.5)
  ctx.quadraticCurveTo(18.5, -15.5, 22.5, -12.5)
  ctx.quadraticCurveTo(22.2, -10.2, 18.2, -10.2)
  ctx.quadraticCurveTo(14.5, -6, 12, 1.5)
  ctx.closePath()
  ctx.fill()

  // Ear
  ctx.beginPath()
  ctx.moveTo(14.5, -14)
  ctx.lineTo(12, -17.5)
  ctx.lineTo(15.8, -15.2)
  ctx.closePath()
  ctx.fill()

  // Branching antlers
  ctx.lineWidth = 1.35
  ctx.beginPath()
  ctx.moveTo(15.5, -14.5)
  ctx.bezierCurveTo(15, -20.5, 12, -24, 9.5, -25.5)
  ctx.moveTo(14.3, -18.8)
  ctx.lineTo(18.2, -22.2)
  ctx.moveTo(12.6, -21.8)
  ctx.lineTo(14.8, -25.2)
  ctx.moveTo(16.8, -14.5)
  ctx.bezierCurveTo(17.5, -19.5, 19.5, -22.5, 21.5, -23.5)
  ctx.moveTo(18.6, -19.5)
  ctx.lineTo(16.5, -22.8)
  ctx.stroke()

  // Near legs
  ctx.lineWidth = 2.35
  ctx.beginPath()
  ctx.moveTo(9, 2.5)
  ctx.quadraticCurveTo(14.5 - fStride * 3, 8.5, 19.5 - fStride * 5.5, 10.5 + fStride * 3.5)
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(-8, 2.5)
  ctx.quadraticCurveTo(-14 + bStride * 3, 9.5, -20 + bStride * 5.5, 12 - bStride * 3)
  ctx.stroke()

  // Champagne harness collar
  ctx.strokeStyle = trimCol
  ctx.lineWidth = 1.3
  ctx.beginPath()
  ctx.moveTo(8.5, -3.2)
  ctx.quadraticCurveTo(11, 1, 12.2, 2.5)
  ctx.stroke()

  // Lead reindeer subtle glowing ruby nose
  if (isLead) {
    const nx = 22.8,
      ny = -11.8
    const ng = ctx.createRadialGradient(nx, ny, 0, nx, ny, 7.5)
    ng.addColorStop(0, 'rgba(255,130,118,0.95)')
    ng.addColorStop(0.4, 'rgba(235,76,76,0.42)')
    ng.addColorStop(1, 'rgba(235,76,76,0)')
    ctx.fillStyle = ng
    ctx.beginPath()
    ctx.arc(nx, ny, 7.5, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#ff9890'
    ctx.beginPath()
    ctx.arc(nx, ny, 1.8, 0, Math.PI * 2)
    ctx.fill()
  }

  ctx.restore()
}

function drawSantaSleigh(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  scale: number,
  clock: number,
  alpha: number,
  night: boolean,
) {
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.scale(scale, scale)

  const bodyCol = night ? '#dce8f6' : '#3a556e'
  const trimCol = night ? '#f7d894' : '#c09248'
  const santaRed = night ? '#c84c52' : '#b23e44'

  if (night) {
    const sg = ctx.createRadialGradient(-28, -4, 4, -28, -4, 48)
    sg.addColorStop(0, 'rgba(248,206,132,0.16)')
    sg.addColorStop(0.6, 'rgba(210,232,255,0.06)')
    sg.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = sg
    ctx.beginPath()
    ctx.arc(-28, -4, 48, 0, Math.PI * 2)
    ctx.fill()
  }

  const sx = -38,
    sy = 4
  const sleighBob = Math.sin(clock * 5.2 - 0.5) * 1.1
  ctx.save()
  ctx.translate(sx, sy + sleighBob)

  // Gift sack
  ctx.fillStyle = night ? '#8fa8c2' : '#536f88'
  ctx.beginPath()
  ctx.ellipse(-18, -11, 10.5, 8.8, -0.25, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(-24, -18)
  ctx.lineTo(-27, -21)
  ctx.lineTo(-21, -20)
  ctx.closePath()
  ctx.fill()

  // Santa silhouette
  ctx.fillStyle = santaRed
  ctx.beginPath()
  ctx.ellipse(-4, -10.5, 6.8, 7.8, 0.12, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = santaRed
  ctx.lineWidth = 3.2
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(-2, -13)
  ctx.quadraticCurveTo(4, -13.5, 8.5, -11.5)
  ctx.stroke()
  ctx.fillStyle = night ? '#f2ece4' : '#6a7f92'
  ctx.beginPath()
  ctx.arc(-2.5, -19.5, 4.1, 0, Math.PI * 2)
  ctx.fill()

  const hatWave = Math.sin(clock * 9) * 1.6
  ctx.fillStyle = santaRed
  ctx.beginPath()
  ctx.moveTo(-6.2, -21.2)
  ctx.quadraticCurveTo(-2.5, -26.5, 1.4, -21.5)
  ctx.quadraticCurveTo(-6, -24.5, -13.5, -22 + hatWave)
  ctx.quadraticCurveTo(-9.5, -19.5, -6.2, -21.2)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = night ? '#ffffff' : '#edf4fb'
  ctx.beginPath()
  ctx.arc(-14, -22 + hatWave, 2.0, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = night ? '#ffffff' : '#e6f0f9'
  ctx.lineWidth = 1.6
  ctx.beginPath()
  ctx.moveTo(-6.2, -21.2)
  ctx.lineTo(1.2, -21.4)
  ctx.stroke()

  // Sleigh body
  ctx.fillStyle = bodyCol
  ctx.beginPath()
  ctx.moveTo(-28, -9)
  ctx.quadraticCurveTo(-30, 2, -22, 4.5)
  ctx.lineTo(12, 4.5)
  ctx.quadraticCurveTo(22, 4, 24, -6)
  ctx.quadraticCurveTo(24.5, -10.5, 20.5, -10.5)
  ctx.quadraticCurveTo(18, -10.5, 18, -7.5)
  ctx.quadraticCurveTo(16.5, -2.5, 8, -3)
  ctx.lineTo(-10, -3)
  ctx.quadraticCurveTo(-19, -3.5, -24.5, -13.5)
  ctx.quadraticCurveTo(-27.5, -13.5, -28, -9)
  ctx.closePath()
  ctx.fill()

  // Sleigh trim & curled runner
  ctx.strokeStyle = trimCol
  ctx.lineWidth = 1.35
  ctx.beginPath()
  ctx.moveTo(-24, -5)
  ctx.quadraticCurveTo(-8, 1.5, 17, -1)
  ctx.stroke()
  ctx.lineWidth = 1.85
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(-27, 9.5)
  ctx.lineTo(22, 9.5)
  ctx.bezierCurveTo(30, 9.5, 33, 2, 27.5, -1.2)
  ctx.stroke()
  ctx.lineWidth = 1.3
  ctx.beginPath()
  ctx.moveTo(-16, 4.5)
  ctx.lineTo(-16, 9.5)
  ctx.moveTo(8, 4.5)
  ctx.lineTo(8, 9.5)
  ctx.stroke()
  ctx.restore()

  // Reins
  const leadBob = Math.sin(clock * 7.8) * 2.2
  const backBob = Math.sin(clock * 7.8 - 1.35) * 2.2
  ctx.strokeStyle = night ? 'rgba(248,218,152,0.52)' : 'rgba(182,142,74,0.55)'
  ctx.lineWidth = 0.95
  ctx.beginPath()
  ctx.moveTo(sx + 8.5, sy - 11.5 + sleighBob)
  ctx.quadraticCurveTo(0, -1 + (sleighBob + backBob) * 0.5, 29, -4 + backBob)
  ctx.quadraticCurveTo(48, -3 + (backBob + leadBob) * 0.5, 69, -7 + leadBob)
  ctx.stroke()

  drawReindeer(ctx, 20, -2, clock * 7.8 - 1.35, false, night)
  drawReindeer(ctx, 60, -5, clock * 7.8, true, night)

  ctx.restore()
}

// ---------- Unified Effect Runtime Engine ----------
type SnowFlake = {
  area: SnowBank
  depth: 0 | 1 | 2
  spriteIdx: number
  x: number
  y: number
  vx: number
  phase: number
  flutter: number
  rot: number
  rotSpeed: number
  radius: number
  alpha: number
  speed: number
}

type CustomParticle = {
  area: SnowBank
  sprite: HTMLImageElement
  x: number
  y: number
  vx: number
  phase: number
  flutter: number
  rot: number
  rotSpeed: number
  radius: number
  alpha: number
  speed: number
}

type Powder = Point & { vx: number; vy: number; life: number; radius: number }

type Stardust = Point & {
  vx: number
  vy: number
  life: number
  maxLife: number
  size: number
  star: boolean
  phase: number
}

type FlybyState = {
  spec: FlybyEffectSpec<HTMLImageElement>
  nextStart: number
  activeStart: number
  stardust: Stardust[]
  spawnAcc: number
}

export function createWeather(
  scene: Scene,
  w: number,
  h: number,
  edge: number,
  top: number,
  preview: boolean,
) {
  const groundSpec = scene.effects.find((e): e is GroundEffectSpec => e.type === 'ground')
  const cap = groundSpec ? Math.min(groundSpec.height, h * 0.15) : 0
  const banks: SnowBank[] = preview
    ? [createBank(0, w, h, cap, 'none')]
    : [createBank(0, edge, h, cap, 'right'), createBank(w - edge, edge, h, cap, 'left')]

  const snowPools = new Map<number, { spec: SnowEffectSpec; flakes: SnowFlake[] }>()
  const particlePools = new Map<
    number,
    { spec: ParticlesEffectSpec<HTMLImageElement>; items: CustomParticle[] }
  >()
  const flybyStates = new Map<number, FlybyState>()
  const powder: Powder[] = []

  const areaFactor = (edge * 2 * Math.max(1, h - top)) / 220000

  scene.effects.forEach((ef, idx) => {
    if (ef.type === 'snow' && ef.density > 0) {
      const count = Math.min(200, Math.max(4, Math.round(ef.density * areaFactor)))
      const flakes: SnowFlake[] = Array.from({ length: count }, (_, i) => {
        const area = banks[i % banks.length]!
        let depth: 0 | 1 | 2
        if (ef.layer === 'far') depth = 0
        else if (ef.layer === 'near') depth = Math.random() < 0.78 ? 1 : 2
        else {
          const p = Math.random()
          depth = p < 0.44 ? 0 : p < 0.86 ? 1 : 2
        }
        const spriteIdx =
          depth === 0
            ? 0
            : depth === 2
              ? 3
              : ef.flakeStyle === 'soft'
                ? 0
                : ef.flakeStyle === 'crystalline' || Math.random() < 0.72
                  ? Math.random() < 0.55
                    ? 1
                    : 2
                  : 0
        return {
          area,
          depth,
          spriteIdx,
          x: area.left + Math.random() * area.width,
          y: random(top, h - 8),
          vx: 0,
          phase: random(0, Math.PI * 2),
          flutter: random(0.65, 1.35),
          rot: random(0, Math.PI * 2),
          rotSpeed: random(-0.9, 0.9),
          radius:
            depth === 0
              ? random(1.3, 2.4)
              : depth === 1
                ? spriteIdx === 0
                  ? random(2.1, 3.6)
                  : random(3.4, 5.8)
                : random(5.4, 8.6),
          alpha:
            depth === 0
              ? random(0.32, 0.58)
              : depth === 1
                ? random(0.68, 0.96)
                : random(0.24, 0.42),
          speed: ef.speed * random(0.72, 1.12) * (depth === 0 ? 0.65 : depth === 1 ? 1.0 : 1.32),
        }
      })
      snowPools.set(idx, { spec: ef, flakes })
    } else if (ef.type === 'particles' && ef.density > 0 && ef.sprites.length > 0) {
      const count = Math.min(120, Math.max(4, Math.round(ef.density * areaFactor)))
      const items: CustomParticle[] = Array.from({ length: count }, (_, i) => {
        const area = banks[i % banks.length]!
        return {
          area,
          sprite: ef.sprites[i % ef.sprites.length]!,
          x: area.left + Math.random() * area.width,
          y: random(top, h),
          vx: 0,
          phase: random(0, Math.PI * 2),
          flutter: random(0.7, 1.5),
          rot: random(0, Math.PI * 2),
          rotSpeed: random(-ef.spin, ef.spin),
          radius: random(ef.minRadius, ef.maxRadius),
          alpha: ef.opacity * random(0.65, 1),
          speed: ef.speed * random(0.72, 1.18),
        }
      })
      particlePools.set(idx, { spec: ef, items })
    } else if (ef.type === 'flyby') {
      // Low frequency in live chat (first pass after ~12-18s, then random [minIntervalSec, maxIntervalSec]);
      // quicker preview cadence in Settings so users can observe it immediately.
      const firstDelay = preview
        ? 1.1
        : random(Math.min(14, ef.minIntervalSec * 0.3), Math.min(24, ef.minIntervalSec * 0.5))
      flybyStates.set(idx, {
        spec: ef,
        nextStart: firstDelay,
        activeStart: -Infinity,
        stardust: [],
        spawnAcc: 0,
      })
    }
  })

  function puff(x: number, y: number, vx: number, intensity: number, n: number) {
    for (let i = 0; i < n && powder.length < 120; i++) {
      powder.push({
        x: x + random(-7, 7),
        y: y + random(-4, 3),
        vx: vx * random(0.24, 0.64) + random(-38, 38),
        vy: -random(36, 112) * intensity,
        life: random(0.5, 1.08),
        radius: random(1.1, 2.5),
      })
    }
  }

  function brush(a: Point, b: Point, elapsed: number) {
    const dx = b.x - a.x,
      dy = b.y - a.y,
      d = Math.hypot(dx, dy)
    if (!d) return
    const speed = clamp(d / Math.max(8, elapsed))
    const vx = (dx / d) * speed * 185
    const r = groundSpec?.radius ?? scene.radius
    if (cap > 0 && Math.max(a.y, b.y) > h - cap - r) {
      for (const area of banks) {
        const moved = area.sweep(a, b, r, speed)
        if (moved > 0.2) {
          const x = Math.min(area.left + area.width, Math.max(area.left, b.x))
          puff(x, h - area.at(x).depth, vx, 0.68 + speed * 0.5, Math.min(9, Math.ceil(moved / 5)))
        }
      }
    }
    for (const { flakes } of snowPools.values()) {
      for (const f of flakes) {
        const dist = Math.hypot(f.x - b.x, f.y - b.y)
        if (dist < r * 1.6) {
          f.vx +=
            (vx * 0.4 + Math.sign(f.x - b.x) * 24) *
            smooth(1 - dist / (r * 1.6)) *
            Math.min(1, d / 10)
        }
      }
    }
    for (const { items } of particlePools.values()) {
      for (const p of items) {
        const dist = Math.hypot(p.x - b.x, p.y - b.y)
        if (dist < r * 1.6) {
          p.vx +=
            (vx * 0.42 + Math.sign(p.x - b.x) * 26) *
            smooth(1 - dist / (r * 1.6)) *
            Math.min(1, d / 10)
        }
      }
    }
  }

  function flybyPose(fs: FlybyState, clock: number) {
    const dur = fs.spec.durationMs / 1000
    const u = (clock - fs.activeStart) / dur
    if (u < 0 || u > 1) return undefined
    const pad = preview ? 48 : 88
    const x0 = -pad
    const x1 = w + pad
    const x = x0 + u * (x1 - x0)
    const arcH = preview ? Math.min(20, h * 0.14) : Math.min(34, (h - top) * 0.055)
    const baseY = preview ? top + 44 : top + 90
    const y = baseY - Math.sin(u * Math.PI) * arcH - u * (preview ? 6 : 10)
    const dx = x1 - x0
    const dy = -Math.cos(u * Math.PI) * Math.PI * arcH - (preview ? 6 : 10)
    const angle = Math.atan2(dy, dx) * 0.72
    const edgeFade = smooth(u / 0.08) * smooth((1 - u) / 0.08)
    const scale = fs.spec.scale * (preview ? 0.56 : 1)
    return { x, y, angle, edgeFade, scale, u }
  }

  function advance(dt: number, clock: number, still: boolean) {
    if (!dt || still) return
    const gust = Math.sin(clock * 0.75) * 7 + Math.sin(clock * 0.31 + 1.1) * 5
    for (const { spec, flakes } of snowPools.values()) {
      for (const f of flakes) {
        const a = f.area
        const depthMul = f.depth === 0 ? 0.55 : f.depth === 1 ? 1 : 1.35
        f.vx *= Math.exp(-dt * 3.4)
        f.x +=
          ((gust * (spec.wind / 11) + Math.sin(f.phase + clock * f.flutter) * 6) * depthMul +
            f.vx) *
          dt
        f.y += f.speed * (1 + Math.sin(f.phase + clock * 1.1) * 0.08) * dt
        f.rot += f.rotSpeed * dt
        if (f.x < a.left) f.x += a.width
        if (f.x > a.left + a.width) f.x -= a.width
        const surf = a.at(f.x)
        if (f.y >= h - surf.depth) {
          if (cap > 0 && surf.depth < surf.rest) surf.velocity += f.radius * 0.65
          f.y = top - f.radius
          f.x = a.left + Math.random() * a.width
        }
      }
    }
    for (const { spec, items } of particlePools.values()) {
      const dir = spec.gravity === 0 ? 1 : Math.sign(spec.gravity)
      const gMag = Math.max(0.25, Math.abs(spec.gravity))
      for (const p of items) {
        const a = p.area
        p.vx *= Math.exp(-dt * 3.2)
        p.x += (spec.wind * 0.6 + Math.sin(p.phase + clock * p.flutter) * 9 + p.vx) * dt
        p.y += dir * p.speed * gMag * (1 + Math.sin(p.phase + clock) * 0.1) * dt
        p.rot += p.rotSpeed * dt
        if (p.x < a.left) p.x += a.width
        if (p.x > a.left + a.width) p.x -= a.width
        if (dir > 0 && p.y > h + p.radius) {
          p.y = top - p.radius
          p.x = a.left + Math.random() * a.width
        } else if (dir < 0 && p.y < top - p.radius) {
          p.y = h + p.radius
          p.x = a.left + Math.random() * a.width
        }
      }
    }
    for (let i = powder.length - 1; i >= 0; i--) {
      const p = powder[i]!
      p.vy += dt * 290
      p.vx *= Math.exp(-dt * 1.9)
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.life -= dt
      const area = banks[p.x > w / 2 && !preview ? 1 : 0]!
      const hit = cap > 0 && p.vy > 0 && p.y >= h - area.at(p.x).depth
      if (hit || p.life <= 0 || p.x < area.left || p.x > area.left + area.width) {
        if (hit) area.at(p.x).velocity += p.radius * 1.2
        powder.splice(i, 1)
      }
    }
    if (cap > 0) {
      const refillRate = groundSpec?.refillRate ?? 0.22
      for (const area of banks) area.advance(dt, refillRate)
    }
    for (const fs of flybyStates.values()) {
      if (clock >= fs.nextStart) {
        fs.activeStart = clock
        const dur = fs.spec.durationMs / 1000
        const gap = preview
          ? 5.8
          : random(fs.spec.minIntervalSec, fs.spec.maxIntervalSec)
        fs.nextStart = clock + dur + gap
      }
      const pose = flybyPose(fs, clock)
      if (pose && fs.spec.trail === 'sparkle' && pose.edgeFade > 0.12) {
        fs.spawnAcc += dt * 48
        while (fs.spawnAcc >= 1) {
          fs.spawnAcc -= 1
          if (fs.stardust.length < 140) {
            const tailX = pose.x - Math.cos(pose.angle) * 56 * pose.scale
            const tailY = pose.y - Math.sin(pose.angle) * 56 * pose.scale + 6 * pose.scale
            fs.stardust.push({
              x: tailX + random(-12, 12) * pose.scale,
              y: tailY + random(-6, 6) * pose.scale,
              vx: random(-24, -6),
              vy: random(4, 20),
              life: random(0.7, 1.38),
              maxLife: 1.38,
              size: random(1.4, 3.8) * Math.max(0.75, pose.scale),
              star: Math.random() < 0.42,
              phase: random(0, Math.PI * 2),
            })
          }
        }
      }
      for (let i = fs.stardust.length - 1; i >= 0; i--) {
        const s = fs.stardust[i]!
        s.vx *= Math.exp(-dt * 1.4)
        s.vy += dt * 10
        s.x += s.vx * dt
        s.y += s.vy * dt
        s.life -= dt
        if (s.life <= 0) fs.stardust.splice(i, 1)
      }
    }
  }

  function drawAmbient(ctx: CanvasRenderingContext2D, spec: AmbientEffectSpec, night: boolean) {
    const color = hexToRgb(night ? spec.darkColor : spec.lightColor)
    const op = night ? spec.darkOpacity : spec.lightOpacity
    if (op <= 0) return
    const gradL = ctx.createLinearGradient(0, 0, edge + 14, 0)
    gradL.addColorStop(0, `rgba(${color},${op})`)
    gradL.addColorStop(0.56, `rgba(${color},${(op * 0.48).toFixed(3)})`)
    gradL.addColorStop(1, `rgba(${color},0)`)
    ctx.fillStyle = gradL
    ctx.fillRect(0, top, edge + 16, h - top)

    if (!preview) {
      const gradR = ctx.createLinearGradient(w, 0, w - edge - 14, 0)
      gradR.addColorStop(0, `rgba(${color},${op})`)
      gradR.addColorStop(0.56, `rgba(${color},${(op * 0.48).toFixed(3)})`)
      gradR.addColorStop(1, `rgba(${color},0)`)
      ctx.fillStyle = gradR
      ctx.fillRect(w - edge - 16, top, edge + 16, h - top)
    }
  }

  function drawEffect(
    ctx: CanvasRenderingContext2D,
    idx: number,
    clock: number,
    night: boolean,
    still: boolean,
  ) {
    const ef = scene.effects[idx]!
    if (ef.type === 'ambient') {
      drawAmbient(ctx, ef, night)
      return
    }
    if (ef.type === 'snow') {
      const pool = snowPools.get(idx)
      if (!pool) return
      const textures = snowSprites(night)
      for (const f of pool.flakes) {
        const a = f.area
        const fadeInner =
          a.innerSide === 'none'
            ? 1
            : smooth((a.innerSide === 'right' ? a.left + a.width - f.x : f.x - a.left) / 56)
        const fadeOuter =
          a.innerSide === 'none'
            ? 1
            : smooth((a.innerSide === 'right' ? f.x - a.left : a.left + a.width - f.x) / 14)
        const alpha = f.alpha * fadeInner * fadeOuter * smooth((f.y - top) / 22)
        if (alpha < 0.01) continue
        ctx.save()
        ctx.globalAlpha = alpha
        ctx.translate(f.x, f.y)
        if (f.spriteIdx === 1 || f.spriteIdx === 2) ctx.rotate(f.rot)
        ctx.drawImage(textures[f.spriteIdx]!, -f.radius, -f.radius, f.radius * 2, f.radius * 2)
        ctx.restore()
      }
      return
    }
    if (ef.type === 'particles') {
      const pool = particlePools.get(idx)
      if (!pool) return
      for (const p of pool.items) {
        const a = p.area
        const fadeInner =
          a.innerSide === 'none'
            ? 1
            : smooth((a.innerSide === 'right' ? a.left + a.width - p.x : p.x - a.left) / 56)
        const alpha = p.alpha * fadeInner * smooth((p.y - top) / 22)
        if (alpha < 0.01) continue
        ctx.save()
        ctx.globalAlpha = alpha
        ctx.translate(p.x, p.y)
        ctx.rotate(p.rot)
        ctx.drawImage(p.sprite, -p.radius, -p.radius, p.radius * 2, p.radius * 2)
        ctx.restore()
      }
      return
    }
    if (ef.type === 'ground') {
      if (cap > 0) for (const area of banks) area.paint(ctx, night, clock)
      if (powder.length > 0) {
        const dust = snowSprites(night)[0]!
        for (const p of powder) {
          ctx.save()
          ctx.globalAlpha = smooth(p.life * 2.2) * (night ? 0.92 : 0.95)
          ctx.drawImage(dust, p.x - p.radius * 1.6, p.y - p.radius * 1.6, p.radius * 3.2, p.radius * 3.2)
          ctx.restore()
        }
      }
      return
    }
    if (ef.type === 'flyby') {
      if (still) return
      const fs = flybyStates.get(idx)
      if (!fs) return
      for (const s of fs.stardust) {
        const lifeFrac = smooth(s.life / s.maxLife)
        const twinkle = 0.55 + 0.45 * Math.sin(clock * 14 + s.phase)
        const a = lifeFrac * twinkle * (night ? 0.82 : 0.68)
        if (a < 0.02) continue
        ctx.save()
        ctx.globalAlpha = a
        if (s.star) {
          ctx.translate(s.x, s.y)
          ctx.fillStyle = night ? '#ffefc4' : '#d6a44c'
          const r = s.size * (0.65 + 0.35 * lifeFrac)
          ctx.beginPath()
          for (let i = 0; i < 8; i++) {
            const ang = (i * Math.PI) / 4
            const rr = i % 2 === 0 ? r : r * 0.24
            if (i === 0) ctx.moveTo(Math.cos(ang) * rr, Math.sin(ang) * rr)
            else ctx.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr)
          }
          ctx.closePath()
          ctx.fill()
        } else {
          const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.size * 1.4)
          if (night) {
            g.addColorStop(0, 'rgba(255,244,210,0.95)')
            g.addColorStop(0.5, 'rgba(246,206,128,0.42)')
            g.addColorStop(1, 'rgba(246,206,128,0)')
          } else {
            g.addColorStop(0, 'rgba(232,186,98,0.88)')
            g.addColorStop(0.55, 'rgba(218,174,96,0.34)')
            g.addColorStop(1, 'rgba(218,174,96,0)')
          }
          ctx.fillStyle = g
          ctx.beginPath()
          ctx.arc(s.x, s.y, s.size * 1.4, 0, Math.PI * 2)
          ctx.fill()
        }
        ctx.restore()
      }
      const pose = flybyPose(fs, clock)
      if (!pose || pose.edgeFade < 0.01) return
      const overCenter = preview
        ? 0
        : smooth((pose.x - edge) / 80) * smooth((w - edge - pose.x) / 80)
      const baseAlpha = night ? 0.86 - overCenter * 0.16 : 0.68 - overCenter * 0.18
      const alpha = pose.edgeFade * baseAlpha
      if (fs.spec.sprite) {
        const img = (night ? fs.spec.darkSprite : fs.spec.sprite) ?? fs.spec.sprite
        const drawW = Math.min(180, img.width * 0.5) * pose.scale
        const drawH = (drawW * img.height) / img.width
        ctx.save()
        ctx.globalAlpha = alpha
        ctx.translate(pose.x, pose.y)
        ctx.rotate(pose.angle)
        ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH)
        ctx.restore()
      } else if (fs.spec.preset === 'santa-sleigh') {
        drawSantaSleigh(ctx, pose.x, pose.y, pose.angle, pose.scale, clock, alpha, night)
      }
    }
  }

  return { advance, brush, puff, drawEffect, hexToRgb }
}
