export type SceneAnchor =
  | 'top-left'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-right'
  | 'top'
  | 'bottom'
  | 'background'

export type SceneBlendMode = 'source-over' | 'screen' | 'lighter'
export type ScenePivot = 'bottom' | 'top' | 'center'

export type LayerMotion = {
  type: 'none' | 'sway' | 'pulse' | 'float'
  amplitude: number
  periodMs: number
}

export type LayerSpec<Img = string> = {
  anchor: SceneAnchor
  light: Img
  dark: Img
  scale: number
  offsetX: number
  offsetY: number
  z: number
  minWidth: number
  flipX: boolean
  opacity: number
  blendMode: SceneBlendMode
  pivot: ScenePivot
  swing: boolean
  swingLimit: number
  returnMs: number
  motion: LayerMotion
}

export type SceneBackdrop = {
  light?: { edgeTint: string; opacity: number }
  dark?: { edgeTint: string; opacity: number }
  glow?: { side: 'left' | 'right'; color: string; opacity: number }
}

export type SnowEffectSpec = {
  type: 'snow'
  z: number
  density: number
  speed: number
  wind: number
  flakeStyle: 'crystalline' | 'soft' | 'mixed'
  layer: 'all' | 'far' | 'near'
}

export type ParticlesEffectSpec<Img = string> = {
  type: 'particles'
  z: number
  sprites: Img[]
  density: number
  speed: number
  gravity: number
  wind: number
  spin: number
  minRadius: number
  maxRadius: number
  opacity: number
}

export type GroundEffectSpec = {
  type: 'ground'
  z: number
  kind: 'snow'
  height: number
  radius: number
  refillRate: number
}

export type AmbientEffectSpec = {
  type: 'ambient'
  z: number
  lightColor: string
  darkColor: string
  lightOpacity: number
  darkOpacity: number
}

export type FlybyEffectSpec<Img = string> = {
  type: 'flyby'
  z: number
  preset?: 'santa-sleigh'
  sprite?: Img
  darkSprite?: Img
  minIntervalSec: number
  maxIntervalSec: number
  durationMs: number
  trail: 'sparkle' | 'none'
  scale: number
}

export type EffectSpec<Img = string> =
  | SnowEffectSpec
  | ParticlesEffectSpec<Img>
  | GroundEffectSpec
  | AmbientEffectSpec
  | FlybyEffectSpec<Img>

export type NormalizedManifest<Img = string> = {
  schemaVersion: 1 | 2
  id: string
  name: string
  author: string
  release: string
  backdrop?: SceneBackdrop
  layers: LayerSpec<Img>[]
  effects: EffectSpec<Img>[]
  // Aggregate interaction & motion defaults kept convenient for runtime lookups
  density: number
  speed: number
  height: number
  radius: number
  swing: number
  returnMs: number
}

export const ASSET_PATH_RE = /^assets\/[a-zA-Z0-9_-]{1,40}\.png$/
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/

function check(ok: unknown, message = '装扮字段或参数不符合规范'): asserts ok {
  if (!ok) throw new Error(message)
}

function record(value: unknown, keys?: string[]): asserts value is Record<string, unknown> {
  check(!!value && typeof value === 'object' && !Array.isArray(value))
  if (keys) {
    check(Object.keys(value as Record<string, unknown>).every((key) => keys.includes(key)))
  }
}

function num(v: unknown, min: number, max: number, fallback: number): number {
  if (v === undefined) return fallback
  check(typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max)
  return v
}

function bool(v: unknown, fallback: boolean): boolean {
  if (v === undefined) return fallback
  check(typeof v === 'boolean')
  return v
}

function label(v: unknown, re: RegExp, message?: string): string {
  check(typeof v === 'string' && re.test(v), message)
  return v
}

export function parseClientVersion(v: unknown): number {
  return label(v, /^\d{1,3}(\.\d{1,3}){3}$/)
    .split('.')
    .reduce((n, x) => 1000 * n + Number(x), 0)
}

function defaultPivot(anchor: SceneAnchor): ScenePivot {
  if (anchor === 'top' || anchor === 'top-left' || anchor === 'top-right') return 'top'
  if (anchor === 'background') return 'center'
  return 'bottom'
}

function parseMotion(v: unknown): LayerMotion {
  if (v === undefined) return { type: 'none', amplitude: 0, periodMs: 4000 }
  record(v, ['type', 'amplitude', 'periodMs'])
  const type = label(v.type, /^(none|sway|pulse|float)$/) as LayerMotion['type']
  const defaultAmp = type === 'sway' ? 2 : type === 'pulse' ? 0.25 : type === 'float' ? 4 : 0
  const maxAmp = type === 'sway' ? 10 : type === 'pulse' ? 0.6 : type === 'float' ? 16 : 0
  return {
    type,
    amplitude: num(v.amplitude, 0, maxAmp, defaultAmp),
    periodMs: num(v.periodMs, 800, 15000, 4200),
  }
}

function parseBackdrop(v: unknown): SceneBackdrop | undefined {
  if (v === undefined) return undefined
  record(v, ['light', 'dark', 'glow'])
  const out: SceneBackdrop = {}
  if (v.light !== undefined) {
    record(v.light, ['edgeTint', 'opacity'])
    out.light = {
      edgeTint: label(v.light.edgeTint, HEX_COLOR_RE),
      opacity: num(v.light.opacity, 0, 0.55, 0.36),
    }
  }
  if (v.dark !== undefined) {
    record(v.dark, ['edgeTint', 'opacity'])
    out.dark = {
      edgeTint: label(v.dark.edgeTint, HEX_COLOR_RE),
      opacity: num(v.dark.opacity, 0, 0.45, 0.26),
    }
  }
  if (v.glow !== undefined) {
    record(v.glow, ['side', 'color', 'opacity'])
    out.glow = {
      side: label(v.glow.side, /^(left|right)$/) as 'left' | 'right',
      color: label(v.glow.color, HEX_COLOR_RE),
      opacity: num(v.glow.opacity, 0, 0.25, 0.11),
    }
  }
  return out
}

export function parseSceneManifest<Img>(
  raw: unknown,
  currentClientVersion: string,
  resolveAsset: (path: string) => Img,
): NormalizedManifest<Img> {
  record(raw)
  const schema = raw.schemaVersion
  check(schema === 1 || schema === 2, '当前 Argus 版本与此装扮不兼容')
  if (schema === 1) {
    record(raw, [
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
  } else {
    record(raw, [
      'schemaVersion',
      'id',
      'name',
      'author',
      'version',
      'minClient',
      'maxClient',
      'backdrop',
      'layers',
      'effects',
    ])
  }
  const current = parseClientVersion(currentClientVersion.replace('-live.', '.'))
  check(
    parseClientVersion(raw.minClient) <= current && current <= parseClientVersion(raw.maxClient),
    '当前 Argus 版本与此装扮不兼容',
  )
  const id = label(raw.id, /^[a-z][a-z0-9-]{0,31}$/)
  const name = label(raw.name, /^[^\x00-\x1f]{1,24}$/)
  const author = label(raw.author, /^[^\x00-\x1f]{1,40}$/)
  const release = label(raw.version, /^\d{1,3}(\.\d{1,3}){2}$/)

  function image(key: unknown): Img {
    return resolveAsset(label(key, ASSET_PATH_RE))
  }

  check(Array.isArray(raw.layers) && raw.layers.length <= 8)

  if (schema === 1) {
    const fx = raw.effects === undefined ? {} : raw.effects
    record(fx, ['density', 'speed', 'height', 'radius', 'swing', 'returnMs'])
    const density = num(fx.density, 0, 180, 90)
    const speed = num(fx.speed, 5, 100, 35)
    const height = num(fx.height, 0, 60, 32)
    const radius = num(fx.radius, 8, 80, 32)
    const swing = num(fx.swing, 0, 15, 8)
    const returnMs = num(fx.returnMs, 300, 3000, 1200)

    const layers: LayerSpec<Img>[] = raw.layers
      .map((v: unknown) => {
        record(v, [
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
        const rawAnchor = label(v.anchor, /^(left|right|background|bottom)$/)
        const anchor: SceneAnchor =
          rawAnchor === 'left'
            ? 'bottom-left'
            : rawAnchor === 'right'
              ? 'bottom-right'
              : (rawAnchor as SceneAnchor)
        const light = image(v.light)
        return {
          anchor,
          light,
          dark: v.dark === undefined ? light : image(v.dark),
          scale: num(v.scale, 0.2, 2, 1),
          offsetX: num(v.offsetX, -120, 120, 0),
          offsetY: num(v.offsetY, -120, 120, 0),
          // Preserve v1 z order inside unified z range (layers sit between far snow and foreground snow)
          z: 5 + num(v.z, 0, 10, 0) * 0.3,
          minWidth: num(v.minWidth, 0, 3000, 0),
          flipX: false,
          opacity: 1,
          blendMode: 'source-over' as const,
          pivot: defaultPivot(anchor),
          swing:
            v.interaction === undefined
              ? false
              : label(v.interaction, /^(swing|none)$/) === 'swing',
          swingLimit: swing,
          returnMs,
          motion: { type: 'none' as const, amplitude: 0, periodMs: 4000 },
        }
      })
      .sort((a, b) => a.z - b.z)

    const effects: EffectSpec<Img>[] = []
    if (density > 0) {
      effects.push({
        type: 'snow',
        z: 3,
        density: Math.round(density * 0.45),
        speed: Math.max(5, Math.round(speed * 0.65)),
        wind: 10,
        flakeStyle: 'soft',
        layer: 'far',
      })
      effects.push({
        type: 'snow',
        z: 11,
        density: Math.round(density * 0.55),
        speed,
        wind: 12,
        flakeStyle: 'mixed',
        layer: 'near',
      })
    }
    if (height > 0) {
      effects.push({
        type: 'ground',
        z: 9,
        kind: 'snow',
        height: Math.min(height, 34),
        radius,
        refillRate: Math.max(0.08, density / 1300),
      })
    }
    // Give v1 snow packs a subtle frosted light-mode edge mist so pure-white flakes stay legible
    const backdrop: SceneBackdrop | undefined =
      density > 0 || height > 0
        ? {
            light: { edgeTint: '#b0cde8', opacity: 0.44 },
            dark: { edgeTint: '#1d3658', opacity: 0.24 },
          }
        : undefined

    return {
      schemaVersion: 1,
      id,
      name,
      author,
      release,
      backdrop,
      layers,
      effects,
      density,
      speed,
      height: Math.min(height, 34),
      radius,
      swing,
      returnMs,
    }
  }

  // ---------- schemaVersion: 2 ----------
  const backdrop = parseBackdrop(raw.backdrop)
  const layers: LayerSpec<Img>[] = raw.layers
    .map((v: unknown) => {
      record(v, [
        'anchor',
        'light',
        'dark',
        'scale',
        'offsetX',
        'offsetY',
        'z',
        'minWidth',
        'flipX',
        'opacity',
        'blendMode',
        'pivot',
        'interaction',
        'swingLimit',
        'returnMs',
        'motion',
      ])
      const anchor = label(
        v.anchor,
        /^(top-left|top-right|bottom-left|bottom-right|top|bottom|background)$/,
      ) as SceneAnchor
      const light = image(v.light)
      return {
        anchor,
        light,
        dark: v.dark === undefined ? light : image(v.dark),
        scale: num(v.scale, 0.2, 2, 1),
        offsetX: num(v.offsetX, -120, 120, 0),
        offsetY: num(v.offsetY, -120, 120, 0),
        z: num(v.z, 0, 20, 6),
        minWidth: num(v.minWidth, 0, 3000, 0),
        flipX: bool(v.flipX, false),
        opacity: num(v.opacity, 0, 1, 1),
        blendMode:
          v.blendMode === undefined
            ? ('source-over' as const)
            : (label(v.blendMode, /^(source-over|screen|lighter)$/) as SceneBlendMode),
        pivot:
          v.pivot === undefined
            ? defaultPivot(anchor)
            : (label(v.pivot, /^(bottom|top|center)$/) as ScenePivot),
        swing:
          v.interaction === undefined
            ? false
            : label(v.interaction, /^(swing|none)$/) === 'swing',
        swingLimit: num(v.swingLimit, 0, 15, 7.5),
        returnMs: num(v.returnMs, 300, 3000, 1300),
        motion: parseMotion(v.motion),
      }
    })
    .sort((a, b) => a.z - b.z)

  const rawEffects = raw.effects === undefined ? [] : raw.effects
  check(Array.isArray(rawEffects) && rawEffects.length <= 5)

  const effects: EffectSpec<Img>[] = rawEffects.map((e: unknown) => {
    record(e)
    const type = label(e.type, /^(snow|particles|ground|ambient|flyby)$/)
    if (type === 'snow') {
      record(e, ['type', 'z', 'density', 'speed', 'wind', 'flakeStyle', 'layer'])
      return {
        type: 'snow',
        z: num(e.z, 0, 20, 10),
        density: num(e.density, 0, 180, 60),
        speed: num(e.speed, 5, 100, 34),
        wind: num(e.wind, -40, 40, 11),
        flakeStyle:
          e.flakeStyle === undefined
            ? 'mixed'
            : (label(e.flakeStyle, /^(crystalline|soft|mixed)$/) as SnowEffectSpec['flakeStyle']),
        layer:
          e.layer === undefined
            ? 'all'
            : (label(e.layer, /^(all|far|near)$/) as SnowEffectSpec['layer']),
      }
    }
    if (type === 'particles') {
      record(e, [
        'type',
        'z',
        'sprites',
        'density',
        'speed',
        'gravity',
        'wind',
        'spin',
        'minRadius',
        'maxRadius',
        'opacity',
      ])
      check(Array.isArray(e.sprites) && e.sprites.length >= 1 && e.sprites.length <= 4)
      const minRadius = num(e.minRadius, 2, 24, 5)
      const maxRadius = num(e.maxRadius, minRadius, 32, Math.max(minRadius, 11))
      return {
        type: 'particles',
        z: num(e.z, 0, 20, 10),
        sprites: e.sprites.map((sp: unknown) => image(sp)),
        density: num(e.density, 0, 120, 40),
        speed: num(e.speed, 5, 100, 28),
        gravity: num(e.gravity, -2, 2, 1),
        wind: num(e.wind, -40, 40, 10),
        spin: num(e.spin, 0, 4, 1.2),
        minRadius,
        maxRadius,
        opacity: num(e.opacity, 0.1, 1, 0.85),
      }
    }
    if (type === 'ground') {
      record(e, ['type', 'z', 'kind', 'height', 'radius', 'refillRate'])
      return {
        type: 'ground',
        z: num(e.z, 0, 20, 9),
        kind: e.kind === undefined ? 'snow' : (label(e.kind, /^snow$/) as 'snow'),
        height: num(e.height, 0, 60, 28),
        radius: num(e.radius, 8, 80, 34),
        refillRate: num(e.refillRate, 0.02, 1, 0.22),
      }
    }
    if (type === 'ambient') {
      record(e, ['type', 'z', 'lightColor', 'darkColor', 'lightOpacity', 'darkOpacity'])
      return {
        type: 'ambient',
        z: num(e.z, 0, 20, 1),
        lightColor: e.lightColor === undefined ? '#a2c4e6' : label(e.lightColor, HEX_COLOR_RE),
        darkColor: e.darkColor === undefined ? '#1e3658' : label(e.darkColor, HEX_COLOR_RE),
        lightOpacity: num(e.lightOpacity, 0, 0.55, 0.44),
        darkOpacity: num(e.darkOpacity, 0, 0.45, 0.28),
      }
    }
    // flyby
    record(e, [
      'type',
      'z',
      'preset',
      'sprite',
      'darkSprite',
      'minIntervalSec',
      'maxIntervalSec',
      'durationMs',
      'trail',
      'scale',
    ])
    const preset =
      e.preset === undefined
        ? undefined
        : (label(e.preset, /^santa-sleigh$/) as 'santa-sleigh')
    const sprite = e.sprite === undefined ? undefined : image(e.sprite)
    const darkSprite =
      e.darkSprite === undefined ? sprite : image(e.darkSprite)
    check(preset !== undefined || sprite !== undefined)
    const minIntervalSec = num(e.minIntervalSec, 10, 300, 45)
    const maxIntervalSec = num(e.maxIntervalSec, minIntervalSec, 600, Math.max(minIntervalSec, 75))
    return {
      type: 'flyby',
      z: num(e.z, 0, 20, 4),
      preset,
      sprite,
      darkSprite,
      minIntervalSec,
      maxIntervalSec,
      durationMs: num(e.durationMs, 2000, 12000, 4200),
      trail:
        e.trail === undefined
          ? 'sparkle'
          : (label(e.trail, /^(sparkle|none)$/) as 'sparkle' | 'none'),
      scale: num(e.scale, 0.4, 2, 1),
    }
  })

  const snowDensity = effects.reduce(
    (sum, ef) => sum + (ef.type === 'snow' || ef.type === 'particles' ? ef.density : 0),
    0,
  )
  const firstSnow = effects.find((ef): ef is SnowEffectSpec => ef.type === 'snow')
  const firstGround = effects.find((ef): ef is GroundEffectSpec => ef.type === 'ground')
  const firstSwing = layers.find((l) => l.swing)

  return {
    schemaVersion: 2,
    id,
    name,
    author,
    release,
    backdrop,
    layers,
    effects,
    density: snowDensity,
    speed: firstSnow?.speed ?? 35,
    height: firstGround?.height ?? 0,
    radius: firstGround?.radius ?? 34,
    swing: firstSwing?.swingLimit ?? 7.5,
    returnMs: firstSwing?.returnMs ?? 1300,
  }
}
