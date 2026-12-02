/**
 * A room placed from its survey (WRT-115): the lengths and angles taped round it, fitted.
 *
 *   survey <room> "<name>" <use|-> at x,y [heading <deg>] [clockwise] [square] [within <m>] [<room line words> ...]
 *     sides <length> <length> <length> ...   every side round the room, from corner A
 *     <corner>-<corner> <length>              one side, or a diagonal (any two corners)
 *     angle <corner> <degrees>                the room's inside angle at that corner
 *   end
 *
 * The corners are lettered A, B, C ... round the room, counter-clockwise unless `clockwise`;
 * corner A stands at the point written and side A-B runs along the heading (east is 0, counted
 * counter-clockwise). Every side is read. A room of n corners needs 2n - 3 readings to be placed:
 * fewer are refused with how many more, unless `square` takes each corner with no angle read as a
 * right angle, at a tenth of a reading's weight. Grid places the corners by a least-squares fit
 * of every reading (damped Gauss-Newton), lengths in metres and an angle turned into metres by
 * the mean of its two sides, and says how far each reading is from the fit. With every side and
 * angle read, the walk round the room by them and the angles' sum say where it fails to close.
 *
 * The words after the survey's own are the room line's (`height`, `walls`, `number` ...). The
 * room is written as the polygon the corners make (`room <id> "<name>" <use> polygon ...`), and
 * its readings are kept as the plan's taped lengths (C15) once it is drawn.
 *
 * Pure: words in, a fit and the room line's words out, or a refusal with its line.
 */
import { english, num, said, type Values } from '../messages/say'
import type { MessageKey } from '../messages/en'
import { tolerance } from '../geometry/tolerances'
import type { TapedUnit } from '../types/floorplan'
import { isNumberWord, numberOf, pointOf, RoomsStop, type PlainNumbers } from './words'
import { tapedUnitOf } from './taped'

type P = readonly [number, number]

/** The first word of a survey block. */
export const SURVEY_LINE_WORD = 'survey'

/** One reading: a length between two corners (a side when they are next to each other), or an inside angle. */
export type SurveyReading =
  | { readonly kind: 'length'; readonly a: number; readonly b: number; readonly value: number; readonly line: number; readonly unit?: TapedUnit }
  | { readonly kind: 'angle'; readonly at: number; readonly value: number; readonly line: number }

/** A survey block as written. */
export interface SurveyBlock {
  readonly line: number
  readonly room: string
  readonly name: string
  readonly use: string
  readonly at: P
  /** Degrees, east 0, counter-clockwise: the way side A-B runs. */
  readonly heading: number
  readonly clockwise: boolean
  readonly square: boolean
  readonly within?: number
  /** The room line's own words written after the survey's. */
  readonly roomWords: readonly string[]
  readonly corners: number
  readonly readings: readonly SurveyReading[]
}

/** A reading with what the fitted room gives for it. */
export type FittedReading = SurveyReading & { readonly fitted: number }

/** The fit of a survey. */
export interface SurveyFit {
  /** The corners in the plan, A first, in the order lettered. */
  readonly corners: readonly P[]
  readonly readings: readonly FittedReading[]
  /** Readings beyond what places the corners. */
  readonly spare: number
  /** The corners taken as square (`square`), by index. */
  readonly assumed: readonly number[]
  /** Walked by every side and angle from `from`, where the walk ends against where it started, in the plan. */
  readonly walk?: { readonly from: number; readonly dx: number; readonly dy: number }
  /** Every angle read: their sum, and a closed room's. */
  readonly angleSum?: { readonly sum: number; readonly expected: number }
}

const stop = (at: number, key: MessageKey, values?: Values): never => {
  throw new RoomsStop('rooms/survey', english(said(key, { line: at, ...values })), at)
}

/** A corner's letter: A for 0. */
export const cornerLetter = (k: number): string => String.fromCharCode(65 + k)
const LETTERS = 26

/** What a reading is of, as the answer names it: `A-C`, `angle B`. */
export const readingName = (r: SurveyReading): string => (r.kind === 'length' ? `${cornerLetter(r.a)}-${cornerLetter(r.b)}` : `angle ${cornerLetter(r.at)}`)

/** The words the survey line takes, beside the room line's. */
const OWN_WORDS = new Set(['at', 'heading', 'clockwise', 'square', 'within'])

/**
 * A survey block's lines into what they say: `head` the survey line's words, `body` the lines
 * up to `end`. Refused with its line (`rooms/survey`).
 */
export function readSurvey(head: readonly string[], body: ReadonlyArray<{ readonly line: number; readonly words: readonly string[] }>, at: number, plain: PlainNumbers): SurveyBlock {
  const [, room, name, use] = head
  if (room === undefined || name === undefined || use === undefined) return stop(at, 'rooms.survey.form')
  let point: P | null = null
  let heading = 0
  let clockwise = false
  let square = false
  let within: number | undefined
  const roomWords: string[] = []
  for (let i = 4; i < head.length; i++) {
    const w = head[i]!
    const next = head[i + 1]
    if (w === 'at' && next !== undefined && point === null) {
      point = pointOf(next, at, plain)
      i++
    } else if (w === 'heading' && next !== undefined && /^[-+]?(?:[0-9]+\.?[0-9]*|\.[0-9]+)$/.test(next.replace(/(deg|°)$/, ''))) {
      heading = Number(next.replace(/(deg|°)$/, ''))
      i++
    } else if (w === 'clockwise') clockwise = true
    else if (w === 'square') square = true
    else if (w === 'within' && next !== undefined && isNumberWord(next)) {
      within = numberOf(next, at, plain)
      if (!(within > 0)) stop(at, 'rooms.survey.form')
      i++
    } else if (OWN_WORDS.has(w)) return stop(at, 'rooms.survey.form')
    else roomWords.push(w)
  }
  if (point === null) return stop(at, 'rooms.survey.form')
  const readings: SurveyReading[] = []
  let sides: number[] | null = null
  let sidesLine = at
  let highest = -1
  const letter = (word: string, line: number): number => {
    const k = /^[A-Za-z]$/.test(word) ? word.toUpperCase().charCodeAt(0) - 65 : -1
    if (k < 0) stop(line, 'rooms.survey.lineForm', { word })
    highest = Math.max(highest, k)
    return k
  }
  for (const { line, words } of body) {
    const [first, second, third] = words
    if (first === 'sides') {
      if (sides !== null) stop(line, 'rooms.survey.sidesTwice', { room, first: sidesLine })
      sides = words.slice(1).map((w) => {
        const value = numberOf(w, line, plain)
        if (!(value > 0)) stop(line, 'rooms.survey.lineForm', { word: w })
        return value
      })
      if (sides.length < 3 || sides.length > LETTERS) stop(line, 'rooms.survey.noSides', { room })
      sidesLine = line
      const unit = tapedUnitOf(words[1]!, plain)
      sides.forEach((value, k) => readings.push({ kind: 'length', a: k, b: (k + 1) % sides!.length, value, line, ...(unit === undefined ? {} : { unit }) }))
    } else if (first === 'angle' && second !== undefined && third !== undefined && words.length === 3) {
      const value = Number(third.replace(/(deg|°)$/, ''))
      if (!(Number.isFinite(value) && value > 0 && value < 360)) stop(line, 'rooms.survey.lineForm', { word: third })
      readings.push({ kind: 'angle', at: letter(second, line), value, line })
    } else if (first !== undefined && second !== undefined && words.length === 2 && /^[A-Za-z]-[A-Za-z]$/.test(first)) {
      const a = letter(first[0]!, line)
      const b = letter(first[2]!, line)
      if (a === b) stop(line, 'rooms.survey.lineForm', { word: first })
      const value = numberOf(second, line, plain)
      if (!(value > 0)) stop(line, 'rooms.survey.lineForm', { word: second })
      const unit = tapedUnitOf(second, plain)
      readings.push({ kind: 'length', a: Math.min(a, b), b: Math.max(a, b), value, line, ...(unit === undefined ? {} : { unit }) })
    } else stop(line, 'rooms.survey.lineForm', { word: first ?? '' })
  }
  const corners = sides?.length ?? highest + 1
  if (corners < 3) return stop(at, 'rooms.survey.noSides', { room })
  if (highest >= corners) stop(at, 'rooms.survey.corner', { room, count: corners, last: cornerLetter(corners - 1), corner: cornerLetter(highest) })
  // Every side is read: in `sides`, or as a reading of its two corners.
  const isSide = (r: SurveyReading, k: number): boolean => r.kind === 'length' && ((r.a === k && r.b === (k + 1) % corners) || (r.b === k && r.a === (k + 1) % corners))
  for (let k = 0; k < corners; k++) {
    if (!readings.some((r) => isSide(r, k))) stop(at, 'rooms.survey.sideMissing', { room, a: cornerLetter(k), b: cornerLetter((k + 1) % corners) })
  }
  return { line: at, room, name, use, at: point, heading, clockwise, square, ...(within === undefined ? {} : { within }), roomWords, corners, readings }
}

// ---------------------------------------------------------------------------------------------
// The fit

const sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1]]
const cross = (a: P, b: P): number => a[0] * b[1] - a[1] * b[0]
const dot = (a: P, b: P): number => a[0] * b[0] + a[1] * b[1]
const norm = (a: P): number => Math.hypot(a[0], a[1])
const DEG = Math.PI / 180

/** The inside angle at corner k of a counter-clockwise ring, in radians, between 0 and a whole turn. */
function insideAngle(pts: readonly P[], k: number): number {
  const n = pts.length
  const v1 = sub(pts[(k + 1) % n]!, pts[k]!)
  const v2 = sub(pts[(k + n - 1) % n]!, pts[k]!)
  const a = Math.atan2(cross(v1, v2), dot(v1, v2))
  return a <= 0 ? a + 2 * Math.PI : a
}

/** A difference of angles in radians, folded to a half turn either way. */
const turnDiff = (a: number, b: number): number => {
  const d = (a - b) % (2 * Math.PI)
  return d > Math.PI ? d - 2 * Math.PI : d <= -Math.PI ? d + 2 * Math.PI : d
}

/** The corners from the unknowns: A at 0,0 and B on the x axis, in the survey's own frame. */
function cornersOf(x: readonly number[], n: number): P[] {
  const pts: P[] = [[0, 0], [x[0]!, 0]]
  for (let k = 2; k < n; k++) pts.push([x[2 * k - 3]!, x[2 * k - 2]!])
  return pts
}

/** Solves a small square system by elimination with the largest pivot; null when it is singular. */
function solve(a: number[][], b: number[]): number[] | null {
  const n = b.length
  const m = a.map((row, i) => [...row, b[i]!])
  const scale = Math.max(...m.map((row) => Math.max(...row.slice(0, n).map(Math.abs))), 1)
  for (let c = 0; c < n; c++) {
    let p = c
    for (let r = c + 1; r < n; r++) if (Math.abs(m[r]![c]!) > Math.abs(m[p]![c]!)) p = r
    if (Math.abs(m[p]![c]!) <= tolerance('noLength') * scale) return null
    ;[m[c], m[p]] = [m[p]!, m[c]!]
    for (let r = c + 1; r < n; r++) {
      const f = m[r]![c]! / m[c]![c]!
      for (let k = c; k <= n; k++) m[r]![k]! -= f * m[c]![k]!
    }
  }
  const out = new Array<number>(n).fill(0)
  for (let r = n - 1; r >= 0; r--) {
    let s = m[r]![n]!
    for (let k = r + 1; k < n; k++) s -= m[r]![k]! * out[k]!
    out[r] = s / m[r]![r]!
  }
  return out
}

/** Two circles' crossing on the left of the way from `back` to `a`, or null when they do not meet. */
function crossing(a: P, ra: number, b: P, rb: number, back: P): P | null {
  const d = norm(sub(b, a))
  if (d <= tolerance('noLength') || d > ra + rb || d < Math.abs(ra - rb)) return null
  const along = (ra * ra - rb * rb + d * d) / (2 * d)
  const h = Math.sqrt(Math.max(0, ra * ra - along * along))
  const u: P = [(b[0] - a[0]) / d, (b[1] - a[1]) / d]
  const mid: P = [a[0] + u[0] * along, a[1] + u[1] * along]
  const one: P = [mid[0] - u[1] * h, mid[1] + u[0] * h]
  const two: P = [mid[0] + u[1] * h, mid[1] - u[0] * h]
  const way = sub(a, back)
  return cross(way, sub(one, a)) >= cross(way, sub(two, a)) ? one : two
}

/** How many readings place a room of n corners. */
export const readingsNeeded = (n: number): number => 2 * n - 3

/** Fits the corners to the readings. Refused with the block's line when they cannot place it. */
export function fitSurvey(block: SurveyBlock): SurveyFit {
  const n = block.corners
  const distinct = new Set(block.readings.map((r) => (r.kind === 'length' ? `l${r.a}-${r.b}` : `a${r.at}`)))
  const angled = new Set(block.readings.flatMap((r) => (r.kind === 'angle' ? [r.at] : [])))
  const need = readingsNeeded(n)
  const assumed = block.square ? Array.from({ length: n }, (_, k) => k).filter((k) => !angled.has(k)) : []
  if (distinct.size + assumed.length < need) {
    return stop(block.line, 'rooms.survey.few', { room: block.room, count: n, need, have: distinct.size, more: need - distinct.size - assumed.length })
  }
  const sideRead = (k: number): number => {
    const r = block.readings.find((x) => x.kind === 'length' && ((x.a === k && x.b === (k + 1) % n) || (x.b === k && x.a === (k + 1) % n)))
    return r?.value ?? 0
  }
  const lengthOf = (a: number, b: number): number | null => {
    const r = block.readings.find((x) => x.kind === 'length' && ((x.a === a && x.b === b) || (x.a === b && x.b === a)))
    return r === undefined ? null : r.value
  }
  const angleOf = (k: number): number | null => {
    const r = block.readings.find((x) => x.kind === 'angle' && x.at === k)
    return r === undefined ? (assumed.includes(k) ? 90 : null) : r.value
  }
  // An angle's residual in metres: its error in radians times the mean of its two sides.
  const armOf = (k: number): number => (sideRead(k) + sideRead((k + n - 1) % n)) / 2
  const terms: Array<{ weight: number; of: (pts: readonly P[]) => number }> = [
    ...block.readings.map((r) => ({
      weight: 1,
      of: r.kind === 'length' ? (pts: readonly P[]) => norm(sub(pts[r.b]!, pts[r.a]!)) - r.value : (pts: readonly P[]) => turnDiff(insideAngle(pts, r.at), r.value * DEG) * armOf(r.at),
    })),
    ...assumed.map((k) => ({ weight: Math.sqrt(1 / 10), of: (pts: readonly P[]) => turnDiff(insideAngle(pts, k), Math.PI / 2) * armOf(k) })),
  ]

  // A first guess, corner by corner: where two readings reach placed corners, their circles' crossing; else a walk by the angle.
  const mean = ((n - 2) * Math.PI) / n
  const pts: P[] = [[0, 0], [sideRead(0), 0]]
  for (let k = 2; k < n; k++) {
    const prev = pts[k - 1]!
    const back = pts[k - 2]!
    const along = sideRead(k - 1)
    let at: P | null = null
    for (let j = 0; j < k - 1 && at === null; j++) {
      const r = lengthOf(j, k)
      if (r !== null) at = crossing(prev, along, pts[j]!, r, back)
    }
    if (at === null) {
      const dir = Math.atan2(prev[1] - back[1], prev[0] - back[0]) + Math.PI - (angleOf(k - 1) === null ? mean : angleOf(k - 1)! * DEG)
      at = [prev[0] + along * Math.cos(dir), prev[1] + along * Math.sin(dir)]
    }
    pts.push(at)
  }
  let x = [pts[1]![0], ...pts.slice(2).flatMap((p) => [p[0], p[1]])]
  const residuals = (v: readonly number[]): number[] => {
    const c = cornersOf(v, n)
    return terms.map((t) => t.of(c) * t.weight)
  }
  const cost = (r: readonly number[]): number => r.reduce((s, v) => s + v * v, 0)
  const h = Math.sqrt(tolerance('noLength'))
  const jacobian = (v: readonly number[], r0: readonly number[]): number[][] =>
    v.map((_, j) => {
      const moved = [...v]
      moved[j]! += h
      return residuals(moved).map((r, i) => (r - r0[i]!) / h)
    })
  let r = residuals(x)
  let lambda = 1 / 1000
  const ITERATIONS = 200
  for (let it = 0; it < ITERATIONS; it++) {
    const jt = jacobian(x, r) // by unknown, then by term
    const jtj = jt.map((a) => jt.map((b) => a.reduce((s, v, i) => s + v * b[i]!, 0)))
    const g = jt.map((a) => -a.reduce((s, v, i) => s + v * r[i]!, 0))
    let stepped = false
    for (let tries = 0; tries < 20 && !stepped; tries++) {
      const damped = jtj.map((row, i) => row.map((v, j) => (i === j ? v * (1 + lambda) + lambda : v)))
      const step = solve(damped, g)
      if (step === null) {
        lambda *= 10
        continue
      }
      const next = x.map((v, i) => v + step[i]!)
      const rn = residuals(next)
      if (cost(rn) < cost(r)) {
        const small = Math.max(...step.map(Math.abs)) <= tolerance('joint')
        x = next
        r = rn
        lambda = Math.max(lambda / 10, tolerance('noLength'))
        stepped = true
        if (small) it = ITERATIONS
      } else lambda *= 10
    }
    if (!stepped) break
  }
  // Corners the readings do not fix move without changing any reading.
  const jt = jacobian(x, r)
  const jtj = jt.map((a) => jt.map((b) => a.reduce((s, v, i) => s + v * b[i]!, 0)))
  if (solve(jtj, jtj.map(() => 0)) === null) return stop(block.line, 'rooms.survey.loose', { room: block.room })
  const local = cornersOf(x, n)
  if (crosses(local)) return stop(block.line, 'rooms.survey.crossed', { room: block.room })
  // Into the plan: lettered clockwise is the same room mirrored, then turned by the heading and moved to its point.
  const turn = block.heading * DEG
  const [c, s] = [Math.cos(turn), Math.sin(turn)]
  const toPlan = (p: P): P => {
    const y = block.clockwise ? -p[1] : p[1]
    return [block.at[0] + p[0] * c - y * s, block.at[1] + p[0] * s + y * c]
  }
  const fitted = block.readings.map((r): FittedReading => ({ ...r, fitted: r.kind === 'length' ? norm(sub(local[r.b]!, local[r.a]!)) : insideAngle(local, r.at) / DEG }))
  // With every side and all but at most one angle read, the walk round the room from the corner with none.
  const missing = Array.from({ length: n }, (_, k) => k).filter((k) => !angled.has(k))
  let walk: SurveyFit['walk']
  if (missing.length <= 1) {
    const from = missing[0] ?? 0
    let at = local[from]!
    let dir = Math.atan2(local[(from + 1) % n]![1] - at[1], local[(from + 1) % n]![0] - at[0])
    for (let step = 0; step < n; step++) {
      const k = (from + step) % n
      if (step > 0) dir += Math.PI - angleOf(k)! * DEG
      at = [at[0] + sideRead(k) * Math.cos(dir), at[1] + sideRead(k) * Math.sin(dir)]
    }
    const [ex, ey] = toPlan(at)
    const [sx, sy] = toPlan(local[from]!)
    walk = { from, dx: ex - sx, dy: ey - sy }
  }
  const angleSum = missing.length === 0 ? { sum: [...angled].reduce((s, k) => s + angleOf(k)!, 0), expected: (n - 2) * 180 } : undefined
  return { corners: local.map(toPlan), readings: fitted, spare: distinct.size - need, assumed, ...(walk === undefined ? {} : { walk }), ...(angleSum === undefined ? {} : { angleSum }) }
}

/** Whether two sides of a ring cross, or it turns the wrong way round (a fit folded over). */
function crosses(pts: readonly P[]): boolean {
  const n = pts.length
  let area = 0
  for (let k = 0; k < n; k++) area += cross(pts[k]!, pts[(k + 1) % n]!)
  if (area <= 0) return true
  const hit = (a: P, b: P, c: P, d: P): boolean => {
    const d1 = cross(sub(b, a), sub(c, a))
    const d2 = cross(sub(b, a), sub(d, a))
    const d3 = cross(sub(d, c), sub(a, c))
    const d4 = cross(sub(d, c), sub(b, c))
    return d1 * d2 < 0 && d3 * d4 < 0
  }
  for (let i = 0; i < n; i++) {
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue
      if (hit(pts[i]!, pts[(i + 1) % n]!, pts[j]!, pts[(j + 1) % n]!)) return true
    }
  }
  return false
}

// ---------------------------------------------------------------------------------------------
// What the room line writes and what the answer says

const fixed = (value: number, places: number): string => String(Number(value.toFixed(places)) + 0)

/** The room line the survey writes: a polygon at the corners fitted, in metres, then the room line's own words. */
export function surveyRoomWords(block: SurveyBlock, fit: SurveyFit): string[] {
  return ['room', block.room, block.name, block.use, 'polygon', ...fit.corners.map((p) => `${fixed(p[0], 4)}m,${fixed(p[1], 4)}m`), ...block.roomWords]
}

/** A reading's figure as the answer gives it: metres to the millimetre, degrees to a tenth. */
const figure = (r: SurveyReading, value: number): string => (r.kind === 'length' ? `${value.toFixed(3)} m` : `${value.toFixed(1)}°`)

/** What the answer says about a fit: what placed it, how it closes, and each reading past its tolerance. */
export function surveyNotes(block: SurveyBlock, fit: SurveyFit): { guesses: string[]; warnings: Array<{ code: string; line: number; message: string }> } {
  const at = block.line
  const room = block.room
  const guesses: string[] = []
  const warnings: Array<{ code: string; line: number; message: string }> = []
  const assumed = fit.assumed.length === 0 ? '' : said('rooms.survey.assumed', { count: fit.assumed.length, list: fit.assumed.map(cornerLetter).join(', ') })
  guesses.push(english(said('rooms.survey.made', { line: at, room, corners: block.corners, readings: block.readings.length, spare: Math.max(0, fit.spare), assumed, at: `${fixed(block.at[0], 3)},${fixed(block.at[1], 3)}`, heading: fixed(block.heading, 2) })))
  // How far each reading is from the fit, in its own measure, against the tolerance a taped one agrees within.
  const off = fit.readings.map((r) => ({ r, by: r.kind === 'length' ? Math.abs(r.fitted - r.value) : Math.abs(turnDiff(r.fitted * DEG, r.value * DEG)) / DEG }))
  const limitOf = (r: SurveyReading): number => (r.kind === 'length' ? (block.within ?? tolerance('tapedAgree')) : tolerance('tapedAngleAgree'))
  const largest = [...off].sort((a, b) => b.by / limitOf(b.r) - a.by / limitOf(a.r))[0]
  if (fit.spare <= 0 && fit.assumed.length === 0) guesses.push(english(said('rooms.survey.exact', { line: at, room })))
  else if (largest !== undefined && off.every((o) => o.by <= limitOf(o.r))) {
    guesses.push(english(said('rooms.survey.closes', { line: at, room, reading: readingName(largest.r), read: num(figure(largest.r, largest.r.value)), fits: num(figure(largest.r, largest.r.fitted)) })))
  }
  for (const o of off) {
    if (o.by <= limitOf(o.r)) continue
    const values = { line: o.r.line, room, reading: readingName(o.r), read: num(figure(o.r, o.r.value)), fits: num(figure(o.r, o.r.fitted)), off: num(figure(o.r, o.by)), within: num(figure(o.r, limitOf(o.r))) }
    warnings.push({ code: 'rooms/survey', line: o.r.line, message: english(said('rooms.survey.off', values)) })
  }
  if (fit.walk !== undefined) {
    const gap = Math.hypot(fit.walk.dx, fit.walk.dy)
    guesses.push(english(said('rooms.survey.walk', { line: at, room, corner: cornerLetter(fit.walk.from), gap: num(gap.toFixed(3)), dx: num(fit.walk.dx.toFixed(3)), dy: num(fit.walk.dy.toFixed(3)) })))
  }
  if (fit.angleSum !== undefined) {
    const diff = fit.angleSum.sum - fit.angleSum.expected
    guesses.push(english(said('rooms.survey.angleSum', { line: at, room, sum: num(fixed(fit.angleSum.sum, 2)), diff: num(fixed(diff, 2)), expected: fit.angleSum.expected, count: block.corners })))
  }
  return { guesses, warnings }
}
