/**
 * Placing figures in a drawing (LIN-3): each one tried where its anchor puts it, by hard rules,
 * and dropped where it fits nowhere: a figure is never made smaller to fit.
 *
 * A figure's box, grown by a millimetre on paper, touches no annotation; it stays inside the
 * stretch its room allows (clear of the walls the drawing cuts, under the ceiling); a filled
 * figure covers at most a quarter of any window or door and nothing of the main entrance's leaf;
 * it stands clear of the figures already placed; and it is unlike every figure already on the
 * sheet: two figures scaled to the same height, mirrored or not, may share at most 0.85 of their
 * area. A figure too like one before it is drawn again from its slot, a few times, before it is
 * dropped. What is dropped is counted, by why.
 */
import type { Value } from '../recipes'
import { drawKey, drawOne } from '../recipes'
import { tolerance } from '../geometry/tolerances'
import { across, buildFigure, boxOf, fromAbove, type FigureShape } from './build'
import { FIGURE_LIMITS } from './limits'
import { FIGURE_SIZES } from './sizes'
import { asPolygons, multiArea, overlap, without, type Projection } from './outline'
import type { MultiPolygon } from 'polygon-clipping'
import type { Box, DrawnFigure, FigurePose, FigureSaid, FigureSettings, FigureView, LeftOutWhy, Point } from './types'

/** The figures already on one sheet, so a drawing's figures are unlike those of the drawings before it. */
export interface FigureSheet {
  readonly kept: { readonly shape: MultiPolygon; readonly area: number }[]
}

/** A sheet with no figure on it yet. */
export function newFigureSheet(): FigureSheet {
  return { kept: [] }
}

/** What every drawing hands in for its figures. */
export interface FigureDrawingAsk {
  /** The drawing's `figures` settings, or off. */
  readonly figures: FigureSettings | 'off'
  /** The drawing's scale: 100 for 1:100. */
  readonly scale: number
  /** The boxes of the annotations already placed, in the drawing's metres. */
  readonly avoid?: readonly Box[]
  /** The sheet the drawing is on, when it shares one with others. */
  readonly sheet?: FigureSheet
}

/** One figure to try. */
export interface Want {
  readonly slot: string
  readonly recipe: string
  readonly values: Readonly<Record<string, Value>>
  readonly room: string | null
  readonly floor: string
  readonly level: number
  /** Where its feet go in the drawing. */
  readonly feet: Point
  /** How it is seen: turned from facing the viewer, degrees (a section's or an elevation's), or the way it faces on a plan. */
  readonly turn: number
  readonly facing?: readonly [number, number]
  /** How far across it may stand, its box inside; and the height its box keeps under. */
  readonly span?: readonly [number, number]
  readonly ceiling?: number
  /** Drawn from this height up only: behind a solid parapet. */
  readonly above?: number
  /** It may slide across to fit, up to this far either way, in metres. */
  readonly slide?: number
  /** Where it may stand on a plan: its room's outline, and what else it may not stand on. */
  readonly inside?: MultiPolygon
  readonly blocked?: MultiPolygon
  /** The wish it answers, by its place, for what is said. */
  readonly wish?: string
  /** The ground's height where it slides to, when its feet follow a sloping ground. */
  readonly ground?: (x: number) => number
  /** It stands indoors. */
  readonly indoors?: boolean
}

/** The windows and doors of an elevation, and the main entrance's leaf. */
export interface Openings {
  readonly rects: readonly Box[]
  readonly leaf: Box | null
}

/** A drawing's placing: what it holds so far and what it dropped. */
export class Placing {
  readonly figures: DrawnFigure[] = []
  readonly boxes: Box[] = []
  readonly dropped = new Map<string, { count: number; why: LeftOutWhy; place?: string }>()
  readonly instead = new Map<string, number>()
  /** For each figure drawn, by part: the slot its draws were keyed by, and its values. */
  readonly drawnFrom = new Map<string, { readonly slot: string; readonly want: Want }>()
  private readonly sheet: FigureSheet
  private readonly avoid: readonly Box[]
  private readonly clear: number
  private readonly tol: number

  constructor(
    readonly ask: FigureDrawingAsk & { readonly figures: FigureSettings },
    readonly mode: 'across' | 'above',
    readonly openings: Openings = { rects: [], leaf: null }
  ) {
    this.sheet = ask.sheet ?? newFigureSheet()
    this.avoid = ask.avoid ?? []
    this.clear = (FIGURE_LIMITS.annotationClear * ask.scale) / 1000
    this.tol = tolerance('shellGrid')
  }

  get seed(): number {
    return this.ask.figures.seed
  }

  /** Counts figures left out. */
  drop(why: LeftOutWhy, count: number, place?: string): void {
    if (count <= 0) return
    const key = `${why}|${place ?? ''}`
    const had = this.dropped.get(key)
    this.dropped.set(key, { count: (had?.count ?? 0) + count, why, ...(place === undefined ? {} : { place }) })
  }

  /** Counts figures drawn standing where a seated one was wished. */
  standingInstead(place: string, count: number): void {
    this.instead.set(place, (this.instead.get(place) ?? 0) + count)
  }

  /** Tries one figure; true when it is drawn. */
  place(want: Want): boolean {
    return this.placeFirst([want])
  }

  /**
   * Tries one figure at each of its places in turn and draws it at the first it fits; where it
   * fits at none, it is dropped and counted, by why it did not fit at the first.
   */
  placeFirst(wants: readonly Want[]): boolean {
    let first: LeftOutWhy | null = null
    for (const want of wants) {
      const why = this.tryOne(want)
      if (why === null) return true
      first ??= why
    }
    const want = wants[0]
    if (want) this.drop(first ?? 'no-room', want.recipe === 'figure/talking-pair' || want.recipe === 'figure/adult-with-child' ? 2 : 1, want.wish)
    return false
  }

  /** Draws one figure where it fits, else says why it does not. */
  private tryOne(want: Want): LeftOutWhy | null {
    // A part names one figure: a slot already drawn on is taken.
    if (this.drawnFrom.has(`figure/${want.slot}`)) return 'no-room'
    for (let n = 0; n <= FIGURE_LIMITS.likenessTries; n++) {
      const slot = n === 0 ? want.slot : `${want.slot}~${n}`
      const shape = this.build(want, slot)
      const fitted = this.fit(want, shape)
      // Where it does not fit, another draw of the same figure fits no better.
      if (typeof fitted === 'string') return fitted
      const normal = this.normal(shape)
      if (this.alike(normal)) continue
      this.sheet.kept.push({ shape: normal, area: multiArea(normal) })
      this.figures.push(this.drawn(want, shape, fitted))
      this.drawnFrom.set(`figure/${want.slot}`, { slot, want })
      this.boxes.push(fitted.box)
      return null
    }
    return 'alike'
  }

  private build(want: Want, slot: string): FigureShape {
    const projection: Projection = this.mode === 'above' ? fromAbove(want.facing ?? [0, 1]) : across(want.turn)
    return buildFigure({ recipe: want.recipe, seed: this.seed, slot, values: want.values, projection, scale: this.ask.scale, indoors: want.indoors ?? false })
  }

  /** Where the figure fits, moved by the least slide that lets it; else why it does not. */
  private fit(want: Want, shape: FigureShape): { rings: Point[][]; box: Box; at: Point; lift: number } | Exclude<LeftOutWhy, 'alike'> {
    const lift = this.mode === 'across' ? -shape.box[1] : 0
    const slide = want.slide ?? 0
    const step = 0.3
    const tries: number[] = [0]
    for (let k = 1; k * step <= slide + 1e-9; k++) tries.push(k * step, -k * step)
    let first: Exclude<LeftOutWhy, 'alike'> | null = null
    for (const dx of tries) {
      const x = want.feet[0] + dx
      const at: Point = [snap(x, this.tol), snap(want.ground ? want.ground(x) : want.feet[1], this.tol)]
      let rings = shape.rings.map((ring) => ring.map(([x, y]) => [snap(x + at[0], this.tol), snap(y + lift + at[1], this.tol)] as Point))
      if (want.above !== undefined) {
        rings = clipAbove(rings, want.above, this.tol)
        if (rings.length === 0) {
          first ??= 'no-room'
          continue
        }
      }
      const box = boxOf(rings)
      const why = this.refuse(want, rings, box)
      if (why === null) return { rings, box, at, lift }
      first ??= why
    }
    return first ?? 'no-room'
  }

  private refuse(want: Want, rings: Point[][], box: Box): Exclude<LeftOutWhy, 'alike'> | null {
    const tiny = 1e-9
    if (want.span && (box[0] < want.span[0] - tiny || box[2] > want.span[1] + tiny)) return 'cut-wall'
    if (want.ceiling !== undefined && box[3] > want.ceiling + tiny) return 'cut-wall'
    const grown: Box = [box[0] - this.clear, box[1] - this.clear, box[2] + this.clear, box[3] + this.clear]
    if (this.avoid.some((b) => touches(grown, b))) return 'annotation'
    // Figures are spread: a quarter of a metre between two in an elevation or a section.
    const gap = this.mode === 'across' ? FIGURE_LIMITS.spread : 0.05
    if (this.boxes.some((b) => touches([box[0] - gap, box[1] - gap, box[2] + gap, box[3] + gap], b))) return 'no-room'
    const shape = asPolygons(rings)
    if (want.inside && multiArea(minus(shape, want.inside)) > 1e-4) return 'no-room'
    if (want.blocked && multiArea(overlap(shape, want.blocked)) > 1e-4) return 'no-room'
    if (this.mode === 'across' && this.ask.figures.treatment !== 'line') {
      const { rects, leaf } = this.openings
      if (leaf && touches(box, leaf) && multiArea(overlap(shape, rectShape(leaf))) > 1e-6) return 'opening'
      for (const r of rects) {
        if (!touches(box, r)) continue
        const whole = (r[2] - r[0]) * (r[3] - r[1])
        if (whole > 0 && multiArea(overlap(shape, rectShape(r))) > FIGURE_LIMITS.openingCover * whole) return 'opening'
      }
    }
    return null
  }

  /** The figure scaled to the height of its first person, its feet at the origin, for likeness. */
  private normal(shape: FigureShape): MultiPolygon {
    const h = shape.people[0]?.stature ?? 1.7
    const cx = (shape.box[0] + shape.box[2]) / 2
    const base = this.mode === 'across' ? shape.box[1] : (shape.box[1] + shape.box[3]) / 2
    return asPolygons(shape.rings.map((ring) => ring.map(([x, y]) => [(x - cx) / h, (y - base) / h] as Point)))
  }

  private alike(normal: MultiPolygon): boolean {
    const area = multiArea(normal)
    const mirrored = normal.map((poly) => poly.map((ring) => ring.map(([x, y]) => [-x, y] as [number, number]).reverse()))
    for (const kept of this.sheet.kept) {
      const most = Math.max(area, kept.area)
      if (most <= 0) continue
      for (const shape of [normal, mirrored]) {
        if (multiArea(overlap(shape, kept.shape)) > FIGURE_LIMITS.likeness * most) return true
      }
    }
    return false
  }

  private drawn(want: Want, shape: FigureShape, fitted: { rings: Point[][]; box: Box; at: Point; lift: number }): DrawnFigure {
    const act = shape.people[0]?.act ?? 'stand'
    const down = shape.people.flatMap((p) => (p.soles === null ? [] : [p.soles]))
    const soles = this.mode === 'across' && down.length > 0 ? snap(fitted.at[1] + fitted.lift + Math.min(...down), this.tol) : null
    return {
      part: `figure/${want.slot}`,
      slot: want.slot,
      recipe: want.recipe,
      pose: poseOf(act),
      view: this.mode === 'above' ? 'top' : viewOf(want.turn),
      rings: fitted.rings,
      feet: fitted.at,
      level: want.level,
      statures: shape.people.map((p) => p.stature),
      box: fitted.box,
      room: want.room,
      floor: want.floor,
      ...(want.above === undefined ? {} : { from: want.above }),
      soles,
    }
  }

  /** The drawing's figures, sorted by part, and what it says of them. */
  result(): { figures: DrawnFigure[]; said: FigureSaid[] } {
    const figures = [...this.figures].sort((a, b) => (a.part < b.part ? -1 : a.part > b.part ? 1 : 0))
    const said: FigureSaid[] = []
    if (figures.length > 0) said.push({ code: 'lines/figure-note', least: FIGURE_SIZES.adult.least, most: FIGURE_SIZES.adult.most })
    for (const [place, count] of [...this.instead.entries()].sort()) said.push({ code: 'lines/figure-standing-instead', count, place })
    for (const [, d] of [...this.dropped.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
      said.push({ code: 'lines/figure-left-out', count: d.count, why: d.why, ...(d.place === undefined ? {} : { place: d.place }) })
    }
    return { figures, said }
  }
}

const snap = (v: number, grid: number): number => Math.round(v / grid) * grid + 0

const touches = (a: Box, b: Box): boolean => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]

const rectShape = (b: Box): MultiPolygon => [[[[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]], [b[0], b[1]]]]]

const minus = (a: MultiPolygon, b: MultiPolygon): MultiPolygon => without(a, b)

/** The rings cut off below a height, as a figure behind a solid parapet is seen. */
function clipAbove(rings: Point[][], above: number, grid: number): Point[][] {
  const box = boxOf(rings)
  if (box[3] <= above) return []
  const kept = overlap(asPolygons(rings), rectShape([box[0] - 1, above, box[2] + 1, box[3] + 1]))
  const out: Point[][] = []
  for (const poly of kept) for (const ring of poly) out.push(ring.slice(0, -1).map(([x, y]) => [snap(x, grid), snap(y, grid)] as Point))
  return out
}

/** The view a turn gives, to the nearest eighth of a turn. */
export function viewOf(deg: number): FigureView {
  const q = (((Math.round(deg / 45) * 45) % 360) + 360) % 360
  const a = q > 180 ? 360 - q : q
  return a === 0 ? 'front' : a === 45 ? 'three-quarter' : a === 90 ? 'side' : a === 135 ? 'back-three-quarter' : 'back'
}

/** The pose a body's act is said as. */
export function poseOf(act: string): FigurePose {
  switch (act) {
    case 'sit':
    case 'stand':
    case 'walk':
    case 'lean':
    case 'reach':
    case 'talk':
    case 'climb':
    case 'push':
    case 'wheelchair':
      return act
    default:
      return 'walk'
  }
}

/** A number from 0 to 1 drawn for a slot, the same every time. */
export function chance(seed: number, slot: string, name: string): number {
  return drawOne({ uniform: [0, 1] }, drawKey('figure/place', 1, seed, slot.replace(/\|/g, '/'), name)) as number
}

/** One of weighted options drawn for a slot, the same every time. */
export function choose<T extends string | number>(seed: number, slot: string, name: string, options: readonly (readonly [T, number])[]): T {
  return drawOne({ pick: options }, drawKey('figure/place', 1, seed, slot.replace(/\|/g, '/'), name)) as T
}
