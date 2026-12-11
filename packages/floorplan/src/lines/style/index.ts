/**
 * Styles for line drawings, from hard ink to soft pencil: the pens each line is drawn with, and
 * for the hand-drawn styles the hand itself.
 *
 * - **Pens.** Each line's role (`../weights`) takes a pen from the drafting table at the drawing's
 *   scale (`PEN_WIDTHS`): the cut heaviest, the profile next, lighter by depth, as ISO 128-20
 *   orders them. A style scales them and may draw what lies past a chosen depth lighter, or leave
 *   it out; lines seen through glass are drawn finer, or left out.
 * - **The hand** (Sketch and Charcoal). Each line runs past its ends by 1 to 3 mm, wobbles along
 *   its length by smooth noise, tapers toward its ends, and is drawn twice, the second pass a
 *   little off the first (after Markosian et al., "Real-time nonphotorealistic rendering",
 *   SIGGRAPH 1997; Kalnins et al., "WYSIWYG NPR", SIGGRAPH 2002; and Bénard and Hertzmann, "Line
 *   drawings from 3D models", 2019). A line that ends against a nearer one stops short of it, a
 *   halo (Elber, "Line illustrations in computer graphics", 1995). Every choice is drawn from a
 *   generator seeded by the drawing's seed and the line's part, so the same drawing comes out
 *   the same every time, and a drawing for a CAD file never wobbles.
 * - **Dense lines** (louvres, slats) closer on paper than the style's least spacing are thinned
 *   to it, every other one dropped.
 * - **Colour by use** takes its tints from a palette told apart by people with each common kind
 *   of colour blindness (Okabe and Ito, "Color universal design", 2008).
 *
 * Styles: Ink, Fine, Sketch, Charcoal, Blueprint, Competition. Pure: lines in, strokes out.
 */
import { PEN_WIDTHS, draftingScaleFor, type LineWeight } from '../../geometry/drafting'
import type { LineRole, WeighedLine } from '../weights'
import type { Point } from '../hatch'

/** The styles a drawing can be drawn in. */
export const STYLE_NAMES = ['ink', 'fine', 'sketch', 'charcoal', 'blueprint', 'competition'] as const
export type StyleName = (typeof STYLE_NAMES)[number]

/** How a hand draws: millimetres on paper. */
export interface Hand {
  /** How far a line runs past each end, least and most. */
  readonly overshoot: readonly [number, number]
  /** How far a line strays across its way, at most, and the length over which it turns. */
  readonly wobble: number
  readonly wavelength: number
  /** The width at a line's ends as a share of its middle's. */
  readonly taper: number
  /** How many times each line is drawn. */
  readonly passes: 1 | 2
  /** How far a line ending against a nearer one stops short of it. */
  readonly halo: number
}

/** A style: its paper and ink, its pens, its hand, and how it fills. */
export interface Style {
  readonly name: StyleName
  readonly paper: string
  readonly ink: string
  /** Each pen's width as a share of the drafting table's. */
  readonly weight: number
  readonly hand: Hand | null
  /** The cut: filled solid, hatched, or filled with a tone. */
  readonly cut: 'solid' | 'hatch' | 'tone'
  /** Shadows: filled with a tone, or hatched. */
  readonly shadow: 'tone' | 'hatch'
  /** The tone of a shadow, and of a face in shade, as opacities of the ink. */
  readonly shadowTone: number
  readonly shadeTone: number
  /** Whether materials' patterns are laid on the faces seen. */
  readonly patterns: boolean
  /** Whether floors are washed in their use's tint. */
  readonly wash: boolean
  /** Lines seen through glass: a finer pen, or left out. */
  readonly glass: 'finer' | 'out'
  /** What lies past `beyond` metres of depth (in a perspective, of distance) is drawn lighter, or left out; null draws all alike. */
  readonly distant: { readonly beyond: number; readonly as: 'lighter' | 'out' } | null
  /** The least spacing of parallel lines on paper, millimetres: closer ones are thinned. */
  readonly leastSpacing: number
}

const NO_HAND = null

/** The six styles. Blueprint draws white on blue; Competition washes floors by use and draws far lines lighter. */
export const STYLES: Readonly<Record<StyleName, Style>> = {
  ink: { name: 'ink', paper: '#ffffff', ink: '#000000', weight: 1, hand: NO_HAND, cut: 'solid', shadow: 'tone', shadowTone: 0.28, shadeTone: 0.14, patterns: true, wash: false, glass: 'finer', distant: null, leastSpacing: 0.35 },
  fine: { name: 'fine', paper: '#ffffff', ink: '#1a1a1a', weight: 0.7, hand: NO_HAND, cut: 'hatch', shadow: 'hatch', shadowTone: 0.2, shadeTone: 0.1, patterns: false, wash: false, glass: 'finer', distant: null, leastSpacing: 0.3 },
  sketch: { name: 'sketch', paper: '#fbfaf6', ink: '#262626', weight: 1, hand: { overshoot: [1, 3], wobble: 0.35, wavelength: 18, taper: 0.45, passes: 2, halo: 0.8 }, cut: 'hatch', shadow: 'hatch', shadowTone: 0.22, shadeTone: 0.12, patterns: false, wash: false, glass: 'out', distant: null, leastSpacing: 0.5 },
  charcoal: { name: 'charcoal', paper: '#f4f1ea', ink: '#2b2b2b', weight: 1.8, hand: { overshoot: [1, 2.5], wobble: 0.6, wavelength: 24, taper: 0.3, passes: 2, halo: 1.2 }, cut: 'solid', shadow: 'tone', shadowTone: 0.35, shadeTone: 0.2, patterns: false, wash: false, glass: 'out', distant: { beyond: 30, as: 'lighter' }, leastSpacing: 0.8 },
  blueprint: { name: 'blueprint', paper: '#163b6b', ink: '#f2f6fb', weight: 0.9, hand: NO_HAND, cut: 'hatch', shadow: 'hatch', shadowTone: 0.25, shadeTone: 0.12, patterns: false, wash: false, glass: 'finer', distant: null, leastSpacing: 0.35 },
  competition: { name: 'competition', paper: '#ffffff', ink: '#111111', weight: 0.85, hand: NO_HAND, cut: 'solid', shadow: 'tone', shadowTone: 0.3, shadeTone: 0.12, patterns: false, wash: true, glass: 'finer', distant: { beyond: 25, as: 'lighter' }, leastSpacing: 0.35 },
}

/** Each role's pen, from the drafting table's weights. */
const ROLE_WEIGHT: Readonly<Record<LineRole, LineWeight>> = { cut: 'cut', near: 'fine', back: 'finest', far: 'finest', opening: 'finest', hidden: 'finest', figure: 'finest' }

/** A line's width on paper, millimetres: its own pen at the drawing's scale, by the style. */
export function penWidth(line: Pick<WeighedLine, 'pen' | 'role'>, style: Style, scale: number): number {
  const table = PEN_WIDTHS[draftingScaleFor(scale)]
  return table[line.pen ?? ROLE_WEIGHT[line.role]] * style.weight
}

/**
 * The tints a floor is washed in by its use, in order of use: seven of the eight colours of Okabe
 * and Ito's palette, told apart with each common colour blindness (its grey is left out, which a
 * deuteranope takes for its purple), drawn thin so lines read over them.
 */
export const USE_TINTS: readonly string[] = ['#e69f00', '#56b4e9', '#009e73', '#f0e442', '#0072b2', '#d55e00', '#cc79a7']

/** A use's tint: uses in the order they are first met share the palette in turn. */
export function tintOfUse(uses: readonly string[], use: string): string {
  const at = uses.indexOf(use)
  return USE_TINTS[(at < 0 ? 0 : at) % USE_TINTS.length]!
}

/** A stroke on paper: points in millimetres, y down; its width at each point (tapered), its colour and opacity. */
export interface Stroke {
  readonly points: readonly Point[]
  /** The width at each point; one width means the whole stroke. */
  readonly widths: readonly number[]
  readonly colour: string
  readonly opacity: number
  /** Millimetres of dash and gap; none for a whole line. */
  readonly dash: readonly number[] | null
}

/** A seeded generator, `mulberry32`. */
function generator(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** A seed from text: 32-bit FNV-1a. */
export function seedOf(...parts: readonly (string | number)[]): number {
  let h = 0x811c9dc5
  for (const c of parts.join('|')) {
    h ^= c.charCodeAt(0)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h >>> 0
}

/**
 * Smooth noise along a line: values at every `wavelength` from the seed, joined by a smooth step,
 * from −1 to 1; the same seed and length give the same curve.
 */
export function smoothNoise(seed: number, wavelength: number): (s: number) => number {
  const next = generator(seed)
  const knots: number[] = []
  const at = (k: number): number => {
    while (knots.length <= k) knots.push(next() * 2 - 1)
    return knots[k]!
  }
  return (s: number) => {
    const u = Math.max(0, s) / wavelength
    const k = Math.floor(u)
    const f = u - k
    const smooth = f * f * (3 - 2 * f)
    return at(k) * (1 - smooth) + at(k + 1) * smooth
  }
}

const length = (points: readonly Point[]): number => points.reduce((sum, p, i) => (i === 0 ? 0 : sum + Math.hypot(p[0] - points[i - 1]![0], p[1] - points[i - 1]![1])), 0)

/** The most a line is run past its ends, as a share of its length. */
const OVERSHOOT_SHARE = 0.1

/** A polyline run past its ends by `before` and `after` millimetres, along its first and last pieces. */
export function overshot(points: readonly Point[], before: number, after: number): Point[] {
  if (points.length < 2) return [...points]
  const out = [...points]
  const a = points[0]!
  const b = points[1]!
  const la = Math.hypot(b[0] - a[0], b[1] - a[1])
  if (la > 0) out[0] = [a[0] - ((b[0] - a[0]) / la) * before, a[1] - ((b[1] - a[1]) / la) * before]
  const y = points[points.length - 1]!
  const x = points[points.length - 2]!
  const ly = Math.hypot(y[0] - x[0], y[1] - x[1])
  if (ly > 0) out[out.length - 1] = [y[0] + ((y[0] - x[0]) / ly) * after, y[1] + ((y[1] - x[1]) / ly) * after]
  return out
}

/** A polyline cut short at its start by `from` and its end by `to` millimetres; null when nothing is left. */
export function shortened(points: readonly Point[], from: number, to: number): Point[] | null {
  const total = length(points)
  if (from + to >= total) return null
  const at = (s: number): { readonly i: number; readonly p: Point } => {
    let run = 0
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1]!
      const b = points[i]!
      const l = Math.hypot(b[0] - a[0], b[1] - a[1])
      if (run + l >= s && l > 0) {
        const t = (s - run) / l
        return { i, p: [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])] }
      }
      run += l
    }
    return { i: points.length - 1, p: points[points.length - 1]! }
  }
  const start = at(from)
  const end = at(total - to)
  return [start.p, ...points.slice(start.i, end.i), end.p]
}

/**
 * A line as a hand draws it: run past its ends (those `ends` allows), resampled every millimetre,
 * moved across its way by smooth noise that fades to nothing at its ends, its width tapering
 * toward both ends.
 */
export function handLine(points: readonly Point[], width: number, hand: Hand, seed: number, pass: number, ends: { readonly from: boolean; readonly to: boolean } = { from: true, to: true }): { readonly points: Point[]; readonly widths: number[] } {
  const next = generator(seedOf(seed, pass))
  const span = hand.overshoot[1] - hand.overshoot[0]
  // Never more than a tenth of the line: a short piece (a figure's outline, a glazing bar) is not run past its own size.
  const most = length(points) * OVERSHOOT_SHARE
  const before = Math.min(most, hand.overshoot[0] + next() * span)
  const after = Math.min(most, hand.overshoot[0] + next() * span)
  // An end stopped short by a halo is not run past.
  const run = overshot(points, ends.from ? before : 0, ends.to ? after : 0)
  const noise = smoothNoise(seedOf(seed, pass, 'wobble'), hand.wavelength)
  const total = length(run)
  const out: Point[] = []
  const widths: number[] = []
  const amplitude = hand.wobble * (pass === 0 ? 1 : 0.7)
  // The second pass a little off the first, as a hand going over a line again.
  const off = pass === 0 ? 0 : (next() - 0.5) * hand.wobble
  let s = 0
  for (let i = 0; i + 1 < run.length; i++) {
    const a = run[i]!
    const b = run[i + 1]!
    const l = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (l === 0) continue
    const [nx, ny] = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]
    const steps = Math.max(1, Math.ceil(l))
    for (let k = i === 0 ? 0 : 1; k <= steps; k++) {
      const t = k / steps
      const here = s + t * l
      // The wobble fades in and out over the first and last few millimetres, so ends stay put.
      const fade = Math.min(1, here / 3, (total - here) / 3)
      const d = (noise(here) * amplitude + off) * Math.max(0, fade)
      out.push([a[0] + t * (b[0] - a[0]) + nx * d, a[1] + t * (b[1] - a[1]) + ny * d])
      const u = total === 0 ? 0.5 : here / total
      widths.push(width * (hand.taper + (1 - hand.taper) * Math.sin(Math.PI * Math.min(1, Math.max(0, u)))))
    }
    s += l
  }
  return { points: out, widths }
}

/** What a drawing is drawn on: its unit per millimetre of paper, its scale, and its seed. */
export interface PaperOf {
  readonly perMillimetre: number
  /** The scale the pens are taken at: 100 for 1:100; a perspective takes 100. */
  readonly scale: number
  readonly seed: number
  /** A CAD file: no wobble, no overshoot, no halo, ever. */
  readonly forCad?: boolean
}

/** A drawing's point on paper, millimetres, y down. */
export const onPaper = (p: Point, perMillimetre: number): Point => [p[0] / perMillimetre + 0, -p[1] / perMillimetre + 0]

/**
 * Lines closer than the least spacing to a parallel line kept before them, over most of their
 * length, are left out: dense louvres are thinned to what the paper can hold. Points in millimetres.
 */
export function thinned<T extends { readonly points: readonly Point[] }>(lines: readonly T[], least: number): T[] {
  const kept: T[] = []
  const byWay = new Map<number, { readonly offset: number; readonly from: number; readonly to: number }[]>()
  for (const line of lines) {
    if (line.points.length !== 2) {
      kept.push(line)
      continue
    }
    const [a, b] = [line.points[0]!, line.points[1]!]
    const l = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (l === 0) continue
    // Its way folded to a half turn, to a tenth of a degree; its offset across it and its extent along it.
    let angle = Math.atan2(b[1] - a[1], b[0] - a[0])
    if (angle < 0) angle += Math.PI
    if (angle >= Math.PI) angle -= Math.PI
    const way = Math.round((angle * 1800) / Math.PI)
    const [ux, uy] = [Math.cos((way * Math.PI) / 1800), Math.sin((way * Math.PI) / 1800)]
    const offset = -uy * a[0] + ux * a[1]
    const [s0, s1] = [ux * a[0] + uy * a[1], ux * b[0] + uy * b[1]].sort((x, y) => x - y) as [number, number]
    const near = (byWay.get(way) ?? []).some((o) => Math.abs(o.offset - offset) < least && Math.min(o.to, s1) - Math.max(o.from, s0) > 0.5 * (s1 - s0))
    if (near) continue
    byWay.set(way, [...(byWay.get(way) ?? []), { offset, from: s0, to: s1 }])
    kept.push(line)
  }
  return kept
}

/** How far a point lies from a polyline. */
function distance(p: Point, points: readonly Point[]): number {
  let best = Infinity
  for (let i = 0; i + 1 < points.length; i++) {
    const a = points[i]!
    const b = points[i + 1]!
    const dx = b[0] - a[0]
    const dy = b[1] - a[1]
    const l2 = dx * dx + dy * dy
    const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2))
    best = Math.min(best, Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy))
  }
  return best
}

/** A line's ends meet another line when they lie this near it, millimetres on paper. */
const MEETS = 0.01

/** The strokes of a drawing's lines in a style, on paper; see the file's head. */
export function lineStrokes(lines: readonly WeighedLine[], style: Style, paper: PaperOf): Stroke[] {
  const hand = paper.forCad === true ? null : style.hand
  const drawn = lines
    .filter((l) => !(l.behindGlass && style.glass === 'out'))
    .filter((l) => !(style.distant?.as === 'out' && l.depth > style.distant.beyond))
    .map((l) => ({ line: l, points: l.points.map((p) => onPaper(p, paper.perMillimetre)) }))
  // Thinned heaviest first, so of two lines too near each other the wall's outline stays and the
  // window frame's finer line goes; then drawn in the drawing's own order.
  const order = new Map(drawn.map((d, i) => [d, i]))
  const heaviest = [...drawn].sort((a, b) => penWidth(b.line, style, paper.scale) - penWidth(a.line, style, paper.scale) || order.get(a)! - order.get(b)!)
  const kept = thinned(heaviest, style.leastSpacing).sort((a, b) => order.get(a)! - order.get(b)!)
  // Where a line ends on a nearer one along its run, passing behind it (a T): the halo's gap. At
  // a corner, where the two lines end together, there is none, and the hand runs past it.
  const halo = (line: WeighedLine, points: readonly Point[], end: Point): boolean =>
    hand !== null &&
    kept.some((o) => {
      if (o.line === line || !(o.line.depth < line.depth - 1e-9) || o.line.role === 'figure' || !(distance(end, o.points) < MEETS)) return false
      if (!(distance(end, o.points) <= Math.min(distance(points[0]!, o.points), distance(points[points.length - 1]!, o.points)) + 1e-12)) return false
      const ends = [o.points[0]!, o.points[o.points.length - 1]!]
      return ends.every((e) => Math.hypot(e[0] - end[0], e[1] - end[1]) > hand.halo)
    })
  const out: Stroke[] = []
  kept.forEach(({ line, points }, index) => {
    let width = penWidth(line, style, paper.scale)
    if (line.behindGlass) width *= 0.6
    const opacity = style.distant?.as === 'lighter' && line.depth > style.distant.beyond ? 0.45 : 1
    const dash = line.role === 'hidden' ? [1.5, 1] : null
    if (hand === null) {
      out.push({ points, widths: [width], colour: style.ink, opacity, dash })
      return
    }
    const cutFrom = halo(line, points, points[0]!) ? hand.halo : 0
    const cutTo = halo(line, points, points[points.length - 1]!) ? hand.halo : 0
    const short = cutFrom + cutTo > 0 ? shortened(points, cutFrom, cutTo) : [...points]
    if (short === null) return
    const seed = seedOf(paper.seed, line.path, index)
    for (let pass = 0; pass < hand.passes; pass++) {
      // A figure takes the drawing's wobble and seed, never an overshoot: a person is not a corner.
      const runs = line.role !== 'figure'
      const drawnLine = handLine(short, width * (pass === 0 ? 1 : 0.6), hand, seed, pass, { from: runs && cutFrom === 0, to: runs && cutTo === 0 })
      out.push({ points: drawnLine.points, widths: drawnLine.widths, colour: style.ink, opacity: opacity * (pass === 0 ? 1 : 0.55), dash })
    }
  })
  return out
}
