import type { Scene } from './scenes.js'

type Point = { x: number; y: number }
const clamp = (x: number) => Math.min(1, Math.max(0, x))
const smooth = (x: number) => clamp(x) ** 2 * (3 - 2 * clamp(x))
const random = (low: number, high: number) => low + Math.random() * (high - low)

// Sample the surface in logical units. A pointer deposits impulses, never
// edits pixels. Height and slope relax on the animation clock.
function bank(left: number, width: number, h: number, cap: number, preview: boolean) {
  const count = Math.max(2, Math.ceil(width / 3))
  const step = width / count
  const seed = left === 0 ? 0 : 71
  const cells = Array.from({ length: count + 1 }, (_, i) => {
    const x = i * step
    const margin = preview ? 1 : smooth((left === 0 ? width - x : x) / Math.min(width, 48))
    const ripple =
      Math.sin((x + seed) / 28) * 0.105 +
      Math.cos((x - seed) / 13) * 0.057 +
      Math.sin((x + seed) / 6) * 0.015
    const limit = cap * margin
    const rest = limit * (0.7 + ripple)
    return { x: left + x, rest, limit, depth: rest * 0.75, velocity: 0, grain: Math.random() }
  })
  function at(x: number) {
    return cells[Math.max(0, Math.min(count, Math.round((x - left) / step)))]!
  }
  function sweep(a: Point, b: Point, r: number, speed: number) {
    const dx = b.x - a.x,
      dy = b.y - a.y
    const distance = Math.hypot(dx, dy)
    if (!distance || !cap || Math.min(a.x, b.x) > left + width + r || Math.max(a.x, b.x) < left - r)
      return
    let displaced = 0
    for (const cell of cells) {
      const t = clamp(((cell.x - a.x) * dx + (h - cell.depth - a.y) * dy) / (distance * distance))
      const side = (cell.x - a.x - t * dx) / r
      const lift = (h - cell.depth - a.y - t * dy) / r
      const contact = smooth(1 - Math.hypot(side, Math.max(lift, 0)))
      if (!contact) continue
      const push =
        Math.min(cell.depth, Math.max(0, cell.depth + cell.velocity * 0.09)) *
        contact *
        Math.min(1, distance / (r * 0.55)) *
        (0.5 + 0.62 * speed)
      if (!push) continue
      cell.velocity -= push * 11
      // Leave the bulk of the displaced snow in a ridge ahead of the brush.
      const ridge =
        cell.x + r * (Math.abs(dx) > 0.3 * distance ? Math.sign(dx) : Math.sign(side || 1))
      for (let k = -2; k <= 2; k++) {
        const x = ridge + k * step
        if (x >= left && x <= left + width) at(x).velocity += push * (3 - Math.abs(k)) * 0.8
      }
      displaced += push
    }
    return displaced
  }
  function advance(dt: number, rate: number) {
    // Local diffusion rounds off steep edges; undisturbed banks stay put.
    for (let i = 0; i <= count; i++) {
      const c = cells[i]!
      const slope =
        (cells[i - 1]?.depth ?? c.depth) + (cells[i + 1]?.depth ?? c.depth) - 2 * c.depth
      c.velocity += slope * dt * 32
    }
    const drag = Math.exp(-11 * dt)
    for (const c of cells) {
      const refill = (c.rest - c.depth) * (c.depth > c.rest ? 0.45 : rate)
      c.depth = Math.min(
        c.limit,
        Math.max(0, c.depth + (c.velocity * (1 - drag)) / 11 + dt * refill),
      )
      c.velocity *= drag
    }
  }
  function paint(ctx: CanvasRenderingContext2D, night: boolean) {
    const fill = ctx.createLinearGradient(0, h - cap, 0, h)
    const colours = night
      ? ['#ffffff', '#d5e5f8', '#87a6c6', '#486480']
      : ['#ffffff', '#eff8ff', '#d0e5f7', '#a9c9e7']
    colours.forEach((c, i) => fill.addColorStop(i / 3, c))
    for (const layer of [0, 1]) {
      const surface = (c: (typeof cells)[number]) =>
        h - c.depth * (1 - layer * 0.42 + layer * 0.115 * Math.sin(c.x / 17 + layer))
      ctx.beginPath()
      ctx.moveTo(left, surface(cells[0]!))
      for (let i = 0; i < count; i++) {
        const a = cells[i]!,
          b = cells[i + 1]!
        ctx.quadraticCurveTo(a.x, surface(a), a.x + step / 2, (surface(a) + surface(b)) / 2)
      }
      ctx.lineTo(left + width, surface(cells[count]!))
      if (!layer) {
        ctx.strokeStyle = night ? '#e1effffa' : '#99badb88'
        ctx.lineWidth = night ? 2 : 1.5
        ctx.stroke()
      }
      ctx.lineTo(left + width, h)
      ctx.lineTo(left, h)
      ctx.closePath()
      if (!layer) {
        ctx.fillStyle = fill
        ctx.fill()
      } else {
        ctx.fillStyle = night ? '#d6ecff31' : '#f5fbff70'
        ctx.fill()
      }
    }
    // Fixed specks follow the moving surface rather than flickering each frame.
    ctx.fillStyle = night ? '#f4fbff96' : '#ffffffdb'
    for (const c of cells)
      if (c.depth > 4) {
        ctx.fillRect(
          c.x,
          h - c.depth + 1 + c.grain ** 2 * c.depth * 0.78,
          c.grain * 0.8 + 0.3,
          0.75,
        )
      }
  }
  return { left, width, at, sweep, advance, paint }
}

// Pre-render soft snow at several focal distances. No blur passes over the
// conversation, and no per-particle gradients during animation.
function sprite(night: boolean, blur: number) {
  const tile = document.createElement('canvas')
  tile.width = tile.height = 36
  const ctx = tile.getContext('2d')!
  const colour = night ? '240,248,255' : '107,151,193'
  const g = ctx.createRadialGradient(18, 18, 0, 18, 18, 18)
  g.addColorStop(0, 'rgba(' + colour + ',1)')
  g.addColorStop(0.32 * (1 - blur), 'rgba(' + colour + ',.92)')
  g.addColorStop(0.65, 'rgba(' + colour + ',' + (0.48 - 0.31 * blur) + ')')
  g.addColorStop(1, 'rgba(' + colour + ',0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 36, 36)
  return tile
}
const sprites: HTMLCanvasElement[][] = []

export function snowfall(
  scene: Scene,
  w: number,
  h: number,
  edge: number,
  top: number,
  preview: boolean,
) {
  const cap = Math.min(scene.height, h * 0.15)
  const banks = preview
    ? [bank(0, w, h, cap, true)]
    : [bank(0, edge, h, cap, false), bank(w - edge, edge, h, cap, false)]
  const flakes = Array.from(
    { length: Math.min(320, Math.round((scene.density * edge * 2 * (h - top)) / 220000)) },
    (_, i) => {
      const area = banks[i % banks.length]!
      const plane = Math.random()
      const depth = plane < 0.5 ? 0 : plane < 0.91 ? 1 : 2
      return {
        area,
        x: area.left + Math.random() * area.width,
        y: random(top, h),
        vx: 0,
        phase: random(0, Math.PI * 2),
        flutter: random(0.6, 1.45),
        depth,
        radius: depth === 0 ? random(1.1, 2.2) : depth === 1 ? random(2, 3.7) : random(4, 7),
        alpha: random(0.57, 1) * (depth === 0 ? 0.61 : depth === 1 ? 0.98 : 0.63),
        speed: scene.speed * random(0.65, 1.08) * (0.55 + depth * 0.52),
      }
    },
  )
  type Powder = Point & { vx: number; vy: number; life: number; radius: number }
  const powder: Powder[] = []
  function puff(x: number, y: number, vx: number, intensity: number, n: number) {
    for (let i = 0; i < n && powder.length < 110; i++) {
      powder.push({
        x: x + random(-6, 6),
        y: y + random(-3, 2),
        vx: vx * random(0.24, 0.65) + random(-44, 44),
        vy: -random(32, 105) * intensity,
        life: random(0.48, 1.05),
        radius: random(0.7, 2.05),
      })
    }
  }
  function brush(a: Point, b: Point, elapsed: number) {
    const dx = b.x - a.x,
      dy = b.y - a.y,
      d = Math.hypot(dx, dy)
    if (!d) return
    const speed = clamp(d / Math.max(8, elapsed))
    const vx = (dx / d) * speed * 190
    const r = scene.radius
    if (Math.max(a.y, b.y) > h - cap - r) {
      for (const area of banks) {
        const moved = area.sweep(a, b, r, speed)
        if (moved) {
          const x = Math.min(area.left + area.width, Math.max(area.left, b.x))
          puff(x, h - area.at(x).depth, vx, 0.65 + speed, Math.min(10, Math.ceil(moved / 7)))
        }
      }
    }
    for (const f of flakes) {
      const distance = Math.hypot(f.x - b.x, f.y - b.y)
      if (distance < r * 1.5)
        f.vx +=
          (vx * 0.38 + Math.sign(f.x - b.x) * 22) *
          smooth(1 - distance / (r * 1.5)) *
          Math.min(1, d / 10)
    }
  }
  function draw(ctx: CanvasRenderingContext2D, dt: number, clock: number, night: boolean) {
    const textures = (sprites[Number(night)] ??= [0.45, 0, 0.9].map((blur) => sprite(night, blur)))
    const wind = Math.sin(clock * 0.7) * 8 + Math.sin(clock * 0.27 + 1) * 6
    for (const f of flakes) {
      const { area } = f
      f.vx *= Math.exp(-dt * 3.6)
      f.x += (wind + Math.sin(f.phase + clock * f.flutter) * (5 + f.depth * 5) + f.vx) * dt
      f.y += f.speed * (1 + Math.sin(f.phase + clock * 1.3) * 0.1) * dt
      if (f.x < area.left) f.x += area.width
      if (f.x > area.left + area.width) f.x -= area.width
      const surface = area.at(f.x)
      if (f.y >= h - surface.depth && dt) {
        if (surface.depth < surface.rest) surface.velocity += f.radius * 1.3
        f.y = top - f.radius
        f.x = area.left + Math.random() * area.width
      }
      const margin = Math.min(f.x - area.left, area.left + area.width - f.x)
      ctx.globalAlpha = f.alpha * smooth(margin / 12) * smooth((f.y - top) / 18)
      ctx.drawImage(textures[f.depth]!, f.x - f.radius, f.y - f.radius, f.radius * 2, f.radius * 2)
    }
    for (let i = powder.length - 1; i >= 0; i--) {
      const p = powder[i]!
      p.vy += dt * 310
      p.vx *= Math.exp(-dt * 1.8)
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.life -= dt
      const area = banks[p.x > w / 2 && !preview ? 1 : 0]!
      const hit = p.vy > 0 && p.y >= h - area.at(p.x).depth
      if (hit || p.life <= 0 || p.x < area.left || p.x > area.left + area.width) {
        if (hit) area.at(p.x).velocity += p.radius * 1.6
        powder.splice(i, 1)
        continue
      }
      ctx.globalAlpha = 0.9 * smooth(p.life * 2)
      ctx.drawImage(textures[1]!, p.x - p.radius, p.y - p.radius, p.radius * 2, p.radius * 2)
    }
    ctx.globalAlpha = 1
    if (cap)
      for (const area of banks) {
        area.advance(dt, scene.density / 1300)
        area.paint(ctx, night)
      }
  }
  return { brush, draw, puff }
}
