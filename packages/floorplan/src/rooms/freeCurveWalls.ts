/**
 * WRT-116: a wall that is part of an ellipse, a smooth curve or a CAD polyline (ARE-133, C37),
 * written on a rooms text line of its own by its id and the curve's own figures:
 *
 *   wall <id> ellipse centre x,y radii <a> <b> [turn <deg>] from <deg> to <deg> [<t>] [<kind>] [height <h>]
 *   wall <id> spline x,y x,y x,y ... [<t>] [<kind>] [height <h>]
 *   wall <id> polyline x,y [bulge <b>] x,y [bulge <b>] x,y ... [<t>] [<kind>] [height <h>]
 *
 * An ellipse is its centre, its two radii (the first along `turn` degrees from east, 0 unless
 * written), and the angles of the ellipse's own parameter it runs from and to, as a CAD ellipse
 * is written; its ends are worked out from them. A spline's points are its start, the points it
 * passes through and its end (the first point again to close it). A polyline's points are its
 * start, its corners and its end, and a `bulge` after a point is the piece from it to the next (0,
 * straight, unless written). The thickness is the floor's outside walls' unless written, the
 * kind exterior unless written, the height the walls line's unless written. The line is the plan
 * file's wall, as `raw wall` writes it; a room names it in its boundary by its id.
 *
 * The read-back writes such a wall with these words when it holds nothing else they do not say
 * (`freeCurveWallLine`), and as its JSON otherwise.
 *
 * Pure: words in, the plan file's wall out; a stated wall in, its words out.
 */
import { WallKindSchema, type WallKind } from '../types/floorplan'
import { tolerance } from '../geometry/tolerances'
import { english, said } from '../messages/say'
import { isNumberWord, isPointWord, numberOf, pointOf, RoomsStop, type PlainNumbers } from './words'

type P = [number, number]

/** The curves a wall line may be, by the word after its id. */
export const FREE_CURVE_WORDS = ['ellipse', 'spline', 'polyline'] as const
export type FreeCurveWord = (typeof FREE_CURVE_WORDS)[number]

const KINDS: readonly string[] = WallKindSchema.options

/** Whether a line's words are a free-curve wall line: `wall <id> ellipse|spline|polyline ...`. */
export function isFreeCurveLine(t: readonly string[]): boolean {
  return t[0] === 'wall' && t.length >= 3 && t[1] !== 'between' && (FREE_CURVE_WORDS as readonly string[]).includes(t[2]!)
}

/** A wall's ellipse, smooth curve or polyline, as its JSON holds it, or undefined: a closed one has its two ends at one point and still a length. */
export function freeCurveOf(part: Readonly<Record<string, unknown>>): unknown {
  return part['ellipse'] ?? part['spline'] ?? part['polyline']
}

/** To the micrometre (or micro-degree), with no negative zero. */
const keep6 = (v: number): number => Math.round(v * 1e6) / 1e6 + 0

/** The point of an ellipse at parameter `t` degrees. */
function onEllipse(c: readonly [number, number], radii: readonly [number, number], turn: number, t: number): P {
  const phi = (turn * Math.PI) / 180
  const r = (t * Math.PI) / 180
  const x = radii[0] * Math.cos(r)
  const y = radii[1] * Math.sin(r)
  return [keep6(c[0] + x * Math.cos(phi) - y * Math.sin(phi)), keep6(c[1] + x * Math.sin(phi) + y * Math.cos(phi))]
}

/** Defaults the floor gives a wall its line leaves them to. */
export interface FreeCurveDefaults {
  readonly thickness: number
  readonly height: number | null
}

/**
 * The plan file's wall a free-curve wall line writes, or a refusal (`RoomsStop`) naming the line
 * and how it is written.
 */
export function freeCurveWallOf(t: readonly string[], at: number, plain: PlainNumbers, defaults: FreeCurveDefaults): Record<string, unknown> {
  const id = t[1]!
  const curve = t[2] as FreeCurveWord
  const refuse = (): never => {
    throw new RoomsStop('rooms/syntax', english(said(`rooms.freeCurve.${curve}`, { line: at, id })), at)
  }
  const figure = (word: string | undefined): number => {
    // An angle or a bulge is a plain number, never a length, whatever the display.
    if (word === undefined || !/^[-+]?(\d+\.?\d*|\.\d+)$/.test(word)) return refuse()
    return Number(word)
  }
  const length = (word: string | undefined): number => (word === undefined ? refuse() : numberOf(word, at, plain))
  let thickness: number | null = null
  let kind: WallKind | null = null
  let height: number | null = null
  let i = 3
  /** The words every free-curve line may end with: its thickness, its kind and its height. */
  const tail = (): boolean => {
    const w = t[i]!
    if (w === 'height') {
      height = length(t[i + 1])
      i += 2
    } else if (KINDS.includes(w)) {
      kind = w as WallKind
      i++
    } else if (isNumberWord(w) && thickness === null) {
      thickness = numberOf(w, at, plain)
      i++
    } else return false
    return true
  }
  let shape: Record<string, unknown>
  let start: P
  let end: P
  if (curve === 'ellipse') {
    let centre: P | null = null
    let radii: P | null = null
    let turn: number | null = null
    let from: number | null = null
    let to: number | null = null
    while (i < t.length) {
      const w = t[i]!
      if ((w === 'centre' || w === 'center') && t[i + 1] !== undefined && isPointWord(t[i + 1]!)) {
        centre = pointOf(t[i + 1]!, at, plain)
        i += 2
      } else if (w === 'radii' && t[i + 1] !== undefined && isPointWord(t[i + 1]!)) {
        radii = pointOf(t[i + 1]!, at, plain)
        i += 2
      } else if (w === 'radii') {
        radii = [length(t[i + 1]), length(t[i + 2])]
        i += 3
      } else if (w === 'turn' || w === 'from' || w === 'to') {
        const value = figure(t[i + 1])
        if (w === 'turn') turn = value
        else if (w === 'from') from = value
        else to = value
        i += 2
      } else if (!tail()) refuse()
    }
    if (centre === null || radii === null || from === null || to === null) return refuse()
    start = onEllipse(centre, radii, turn ?? 0, from)
    // A whole ellipse starts and ends at one point.
    end = Math.abs(Math.abs(to - from) - 360) < tolerance('noLength') ? start : onEllipse(centre, radii, turn ?? 0, to)
    shape = { centre, radii, ...(turn === null ? {} : { turn }), from, to }
  } else {
    const points: P[] = []
    const bulges: number[] = []
    while (i < t.length) {
      const w = t[i]!
      if (isPointWord(w)) {
        points.push(pointOf(w, at, plain))
        i++
      } else if (curve === 'polyline' && w === 'bulge' && points.length > 0 && bulges[points.length - 1] === undefined) {
        bulges[points.length - 1] = figure(t[i + 1])
        i += 2
      } else if (!tail()) refuse()
    }
    if (points.length < (curve === 'spline' ? 3 : 2)) return refuse()
    // A bulge after the last point has no piece to bow.
    if (curve === 'polyline' && bulges.length > points.length - 1) return refuse()
    start = points[0]!
    end = points[points.length - 1]!
    const through = points.slice(1, -1)
    shape = curve === 'spline' ? { through } : { through, bulges: points.slice(1).map((_, k) => bulges[k] ?? 0) }
  }
  const height2 = height ?? defaults.height
  return {
    id,
    start,
    end,
    thickness: thickness ?? defaults.thickness,
    ...(height2 === null ? {} : { height: height2 }),
    kind: kind ?? 'exterior',
    [curve]: shape,
  }
}

// ---------------------------------------------------------------------------------------------
// Read back

/** What a wall's words say; any other field keeps the wall's JSON line. */
const SAID = new Set(['id', 'start', 'end', 'thickness', 'height', 'kind', 'floor', ...FREE_CURVE_WORDS])

/** A number as rooms text writes a curve's figure: exactly, with no exponent. */
function exact(v: number): string {
  const s = String(v + 0)
  return /e/i.test(s) ? String(Number(v.toFixed(12))) : s
}

const isPoint = (v: unknown): v is P => Array.isArray(v) && v.length === 2 && v.every((x) => typeof x === 'number' && Number.isFinite(x))
const pointWord = (p: P): string => `${exact(p[0])},${exact(p[1])}`
const same = (a: P, b: P): boolean => Math.hypot(a[0] - b[0], a[1] - b[1]) <= tolerance('roomsWritten')

/**
 * The words of a wall as the plan file states it (`statedWall`), when it is an ellipse, a smooth
 * curve or a polyline and holds nothing the words do not say; null otherwise.
 */
export function freeCurveWallLine(stated: Record<string, unknown>): string | null {
  const curves = FREE_CURVE_WORDS.filter((k) => stated[k] !== undefined)
  if (curves.length !== 1 || Object.entries(stated).some(([k, v]) => v !== undefined && !SAID.has(k))) return null
  const curve = curves[0]!
  const { id, start, end, thickness, height, kind } = stated
  if (typeof id !== 'string' || !isPoint(start) || !isPoint(end) || typeof thickness !== 'number') return null
  if (height !== undefined && typeof height !== 'number') return null
  if (kind !== undefined && (typeof kind !== 'string' || !KINDS.includes(kind))) return null
  const shape = stated[curve] as Record<string, unknown>
  let words: string
  if (curve === 'ellipse') {
    const { centre, radii, turn, from, to, ...rest } = shape
    if (Object.keys(rest).length > 0 || !isPoint(centre) || !isPoint(radii) || typeof from !== 'number' || typeof to !== 'number') return null
    if (turn !== undefined && typeof turn !== 'number') return null
    // The words work its ends out from its angles: a wall whose ends stand elsewhere keeps its JSON.
    const closed = Math.abs(Math.abs(to - from) - 360) < tolerance('noLength')
    if (!same(start, onEllipse(centre, radii, turn ?? 0, from)) || !same(end, closed ? start : onEllipse(centre, radii, turn ?? 0, to))) return null
    words = `centre ${pointWord(centre)} radii ${exact(radii[0])} ${exact(radii[1])}${turn === undefined ? '' : ` turn ${exact(turn)}`} from ${exact(from)} to ${exact(to)}`
  } else {
    const { through, bulges, ...rest } = shape
    if (Object.keys(rest).length > 0 || !Array.isArray(through) || !through.every(isPoint)) return null
    const points: P[] = [start, ...through, end]
    if (curve === 'spline') {
      if (bulges !== undefined || points.length < 3) return null
      words = points.map(pointWord).join(' ')
    } else {
      if (!Array.isArray(bulges) || bulges.length !== points.length - 1 || !bulges.every((b) => typeof b === 'number' && Number.isFinite(b))) return null
      words = points.map((p, k) => (k < bulges.length && bulges[k] !== 0 ? `${pointWord(p)} bulge ${exact(bulges[k] as number)}` : pointWord(p))).join(' ')
    }
  }
  const tail = [exact(thickness), ...(kind === undefined ? ['interior'] : kind === 'exterior' ? [] : [kind]), ...(height === undefined ? [] : ['height', exact(height)])]
  return `wall ${id} ${curve} ${words} ${tail.join(' ')}`
}
