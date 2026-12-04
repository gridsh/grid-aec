/**
 * ARE-124: a kit's wall panels counted at a stated module (`grid_takeoff for=panels`).
 *
 * Every solid straight wall is taken into a run: the walls in a row on one line, of one kind,
 * thickness, height and wall type, joined end to end on one floor, carried on past the walls that
 * meet it from the side. A run is measured between its corners by the corner rule asked for, from
 * where the lines of the walls cross, so a wall drawn to a face reads as one drawn to a centre line:
 *
 * - `long`: at a corner of two runs, the longer goes on to the other's far face and the other stops
 *   at its near face; `short` the other way round. A tie goes to the run marked first.
 * - `centre`: every run to the crossing of the centre lines.
 * - A run that ends against the side of another (a T) stops at its face, by `long` and `short`.
 * - A free end stays where it is drawn.
 *
 * Each run is laid from its start in whole panels of the module and one cut panel for what is left.
 * A panel's height is the highest the wall's top stands over it (the floor's roof and a sloping top
 * read as the take-off reads them), its low the lowest. A curved wall, a garden wall, a dividing
 * line and a railing hold no panels. Its own module: a factory module schedule is another matter.
 */
import {
  floorOf,
  landscapeWalls,
  phaseReading,
  tolerance,
  topBetween,
  wallAxis,
  wallTopProfile,
  type FloorPlan,
  type Wall,
} from '@ongrid/floorplan/geometry'
import { english, joined, name, num, said, type Value } from '@ongrid/floorplan/messages'
import type { Display } from '@ongrid/floorplan/types/units'
import type { Survey } from './survey'
import { csv, lengthText, thicknessText } from './units'

/** How a run is measured at a corner. */
export const PANEL_CORNERS = ['long', 'short', 'centre'] as const
export type PanelCorner = (typeof PANEL_CORNERS)[number]

/** What a run's end meets: nothing, a corner it runs past, a corner or a side it stops at, a crossing of centre lines. */
export type PanelEnd = 'free' | 'past' | 'stops' | 'centre'

export interface PanelRun {
  /** `W1`, `W2`, ... in floor order, then the order of the plan's walls. */
  readonly mark: string
  readonly floor: string
  readonly floorName: string
  /** Its walls by id, from its start. */
  readonly walls: readonly string[]
  readonly kind: Wall['kind']
  readonly thickness: number
  readonly wallType: string | null
  /** Its length as drawn, end to end along its line. */
  readonly drawn: number
  /** Its length as panelled, between its ends by the corner rule. */
  readonly length: number
  readonly start: PanelEnd
  readonly end: PanelEnd
  readonly whole: number
  /** The cut panel's width, null when the run is whole panels. */
  readonly cut: number | null
  /** True when the run is whole panels of the module. */
  readonly onModule: boolean
  /** Off the module: the nearest length on it below (null under one module) and above. */
  readonly shorter: number | null
  readonly longer: number | null
}

export interface Panel {
  /** `W1-1`, `W1-2`, ... from the run's start. */
  readonly mark: string
  readonly run: string
  readonly floor: string
  /** Metres from the run's panelled start. */
  readonly from: number
  readonly to: number
  readonly width: number
  readonly cut: boolean
  /** The highest the wall's top stands over it, and the lowest. */
  readonly height: number
  readonly low: number
  /** The doors, windows and openings that fall in it, by id. */
  readonly openings: readonly string[]
}

export interface PanelSize {
  readonly width: number
  readonly height: number
  readonly cut: boolean
  readonly count: number
}

export interface PanelTakeoff {
  readonly module: number
  readonly corner: PanelCorner
  readonly runs: readonly PanelRun[]
  readonly panels: readonly Panel[]
  readonly sizes: readonly PanelSize[]
  readonly totals: { readonly runs: number; readonly panels: number; readonly whole: number; readonly cut: number; readonly withOpenings: number }
  /** The marks of the runs that need a cut panel. */
  readonly offModule: readonly string[]
  /** Walls that hold no panels, with why. */
  readonly leftOut: readonly { readonly wall: string; readonly why: 'curved' | 'garden' }[]
  readonly rule: string
}

interface Point {
  readonly x: number
  readonly y: number
}

/** A wall placed on its run's line: its span in run metres, from the run's origin, and which way it runs. */
interface Placed {
  readonly wall: Wall
  readonly from: number
  readonly to: number
  /** Run metres at the wall's start; its direction along the run, +1 or -1. */
  readonly at: number
  readonly sign: number
}

interface Line {
  readonly floor: string
  readonly walls: Wall[]
  readonly origin: Point
  readonly dir: Point
  placed: Placed[]
  /** Its drawn span, in run metres from the origin. */
  min: number
  max: number
  index: number
}

const cross = (a: Point, b: Point): number => a.x * b.y - a.y * b.x
const dot = (a: Point, b: Point): number => a.x * b.x + a.y * b.y
const minus = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y })
const point = ([x, y]: readonly [number, number]): Point => ({ x, y })

/** The run's direction: left to right, else bottom to top, so a run is read the same way on every call. */
function runDirection(wall: Wall): Point {
  const { dir } = wallAxis(wall)
  const forward = Math.abs(dir.x) > tolerance('writtenParallel') ? dir.x > 0 : dir.y > 0
  return forward ? { x: dir.x, y: dir.y } : { x: -dir.x, y: -dir.y }
}

/** Two walls that make one run: one floor, kind, thickness, height and type, in a row on one line, end to end. */
function inRow(a: Wall, b: Wall): boolean {
  if (a.kind !== b.kind || a.wallType !== b.wallType) return false
  const same = tolerance('flushFaces')
  if (Math.abs(a.thickness - b.thickness) > same || Math.abs(a.height - b.height) > same) return false
  // A wall with a sloping top of its own is a run of its own.
  if (a.heightEnd !== undefined || b.heightEnd !== undefined) return false
  const da = wallAxis(a).dir
  const db = wallAxis(b).dir
  if (Math.abs(cross(da, db)) > tolerance('writtenParallel')) return false
  const gap = tolerance('gap')
  const ends = [point(a.start), point(a.end)]
  const meet = [point(b.start), point(b.end)].some((p) => ends.some((q) => Math.hypot(p.x - q.x, p.y - q.y) <= gap))
  if (!meet) return false
  // On one line, not side by side: the far end of b lies on a's line.
  const off = (p: Point): number => Math.abs(cross(da, minus(p, point(a.start))))
  return off(point(b.start)) <= gap && off(point(b.end)) <= gap
}

/** The walls of one floor joined into runs, each placed on its line. */
function linesOf(floor: string, walls: readonly Wall[]): Line[] {
  const parent = walls.map((_, i) => i)
  const root = (i: number): number => (parent[i] === i ? i : (parent[i] = root(parent[i]!)))
  for (let i = 0; i < walls.length; i++) {
    for (let j = i + 1; j < walls.length; j++) if (inRow(walls[i]!, walls[j]!)) parent[root(j)] = root(i)
  }
  const groups = new Map<number, Wall[]>()
  walls.forEach((wall, i) => groups.set(root(i), [...(groups.get(root(i)) ?? []), wall]))
  return [...groups.values()].map((group) => {
    const first = group[0]!
    const dir = runDirection(first)
    const origin = point(first.start)
    const along = (p: Point): number => dot(minus(p, origin), dir)
    const placed = group
      .map((wall) => {
        const a = along(point(wall.start))
        const b = along(point(wall.end))
        return { wall, from: Math.min(a, b), to: Math.max(a, b), at: a, sign: b >= a ? 1 : -1 }
      })
      .sort((p, q) => p.from - q.from)
    return { floor, walls: placed.map((p) => p.wall), origin, dir, placed, min: placed[0]!.from, max: Math.max(...placed.map((p) => p.to)), index: 0 }
  })
}

/** Where two lines cross, in run metres along each from its origin; null when they are parallel. */
function crossing(a: Line, b: Line): { readonly onA: number; readonly onB: number; readonly sine: number } | null {
  const sine = cross(a.dir, b.dir)
  if (Math.abs(sine) <= tolerance('writtenParallel')) return null
  const w = minus(b.origin, a.origin)
  return { onA: cross(w, b.dir) / sine, onB: cross(w, a.dir) / sine, sine: Math.abs(sine) }
}

/** The end of run `a` at its start (`side` -1) or its end (+1), in run metres, by the corner rule, and what it meets. */
function endOf(a: Line, side: -1 | 1, lines: readonly Line[], corner: PanelCorner): { readonly at: number; readonly meets: PanelEnd } {
  const drawnAt = side < 0 ? a.min : a.max
  const gap = tolerance('gap')
  let best: { readonly at: number; readonly other: Line; readonly sine: number; readonly corner: boolean; readonly distance: number } | null = null
  for (const other of lines) {
    if (other === a || other.floor !== a.floor) continue
    const x = crossing(a, other)
    if (x === null) continue
    const reachA = other.walls[0]!.thickness / 2 / x.sine + gap
    const reachB = a.walls[0]!.thickness / 2 / x.sine + gap
    const distance = Math.abs(x.onA - drawnAt)
    if (distance > reachA) continue
    if (x.onB < other.min - reachB || x.onB > other.max + reachB) continue
    const atCorner = Math.min(Math.abs(x.onB - other.min), Math.abs(x.onB - other.max)) <= reachB
    // A side it stops against wins over a corner; then the nearest crossing; then the thicker wall.
    const same = best !== null && best.corner === atCorner && Math.abs(distance - best.distance) <= gap
    const better = best === null || (best.corner && !atCorner) || (same ? other.walls[0]!.thickness > best.other.walls[0]!.thickness : best.corner === atCorner && distance < best.distance)
    if (better) best = { at: x.onA, other, sine: x.sine, corner: atCorner, distance }
  }
  if (best === null) return { at: drawnAt, meets: 'free' }
  if (corner === 'centre') return { at: best.at, meets: 'centre' }
  const half = best.other.walls[0]!.thickness / 2 / best.sine
  const goesPast = best.corner && passes(a, best.other, corner)
  return goesPast ? { at: best.at + side * half, meets: 'past' } : { at: best.at - side * half, meets: 'stops' }
}

/** By `long`, the longer of two runs at a corner goes past it; by `short`, the shorter; a tie to the run marked first. */
function passes(a: Line, b: Line, corner: PanelCorner): boolean {
  const la = a.max - a.min
  const lb = b.max - b.min
  if (Math.abs(la - lb) <= tolerance('panelFit')) return a.index < b.index
  return corner === 'long' ? la > lb : la < lb
}

/** The highest and lowest the run's top stands over [from, to] run metres from its origin. */
function heightOver(plan: FloorPlan, line: Line, from: number, to: number): { readonly high: number; readonly low: number } {
  const a = Math.max(line.min, Math.min(from, line.max))
  const b = Math.max(line.min, Math.min(to, line.max))
  let high = -Infinity
  let low = Infinity
  for (const p of line.placed) {
    const lo = Math.max(a, p.from)
    const hi = Math.min(b, p.to)
    // A panel past the run's drawn ends (at a corner) reads the top of the wall at that end.
    if (hi < lo - tolerance('panelFit')) continue
    const top = wallTopProfile(plan, p.wall)
    if (top === null) {
      high = Math.max(high, p.wall.height)
      low = Math.min(low, p.wall.height)
      continue
    }
    const u1 = (lo - p.at) * p.sign
    const u2 = (hi - p.at) * p.sign
    const span = topBetween(top, Math.min(u1, u2), Math.max(u1, u2))
    high = Math.max(high, span.high)
    low = Math.min(low, span.low)
  }
  const stated = line.walls[0]!.height
  return Number.isFinite(high) ? { high, low } : { high: stated, low: stated }
}

/** ARE-124: how the panels are counted, in Grid's words, for the corner rule asked for. */
export const panelRule = (corner: PanelCorner): string => english(said(`takeoff.panels.rule.${corner}`))

/**
 * ARE-124: the plan's solid straight walls in runs, each laid in panels of `module` metres from its
 * start, measured between its corners by `corner`. `floors` keeps to those floors.
 */
export function planPanels(survey: Survey, module: number, corner: PanelCorner = 'long', floors?: readonly string[]): PanelTakeoff {
  const plan = survey.plan
  const fit = tolerance('panelFit')
  const reading = plan.base === undefined ? null : phaseReading(plan)
  const garden = landscapeWalls(plan)
  const leftOut: { wall: string; why: 'curved' | 'garden' }[] = []
  const lines: Line[] = []
  const names = new Map<string, string>()
  const order = new Map(plan.walls.map((wall, i) => [wall.id, i] as const))
  for (const floor of survey.facts.floors) {
    names.set(floor.id, floor.name ?? floor.id)
    if (floors !== undefined && !floors.includes(floor.id)) continue
    // A wall is panelled on its own floor, once, though it rises through others.
    const walls = plan.walls.filter((wall) => floorOf(wall) === floor.id).filter((wall) => {
      // The take-off's walls: no dividing line, no railing, not a fit-out's base.
      if (wall.virtual === true || wall.railing === true || (reading !== null && reading.wall(wall) === 'existing')) return false
      if (wall.arc !== undefined) leftOut.push({ wall: wall.id, why: 'curved' })
      else if (garden.has(wall.id)) leftOut.push({ wall: wall.id, why: 'garden' })
      else return Math.hypot(wall.end[0] - wall.start[0], wall.end[1] - wall.start[1]) > fit
      return false
    })
    lines.push(...linesOf(floor.id, walls).sort((p, q) => Math.min(...p.walls.map((w) => order.get(w.id)!)) - Math.min(...q.walls.map((w) => order.get(w.id)!))))
  }
  lines.forEach((line, i) => (line.index = i))
  const runs: PanelRun[] = []
  const panels: Panel[] = []
  for (const line of lines) {
    const mark = `W${line.index + 1}`
    const start = endOf(line, -1, lines, corner)
    const end = endOf(line, 1, lines, corner)
    const length = Math.max(0, end.at - start.at)
    const whole = Math.floor((length + fit) / module)
    const rest = length - whole * module
    const cut = rest > fit ? rest : null
    const openings = plan.openings.flatMap((o) => {
      const p = line.placed.find((q) => q.wall.id === o.wall)
      if (p === undefined) return []
      const a = p.at + p.sign * o.offset - start.at
      const b = p.at + p.sign * (o.offset + o.width) - start.at
      return [{ id: o.id, from: Math.min(a, b), to: Math.max(a, b) }]
    })
    const widths = [...Array.from({ length: whole }, () => module), ...(cut === null ? [] : [cut])]
    let at = 0
    widths.forEach((width, i) => {
      const from = at
      const to = at + width
      at = to
      const { high, low } = heightOver(plan, line, start.at + from, start.at + to)
      panels.push({
        mark: `${mark}-${i + 1}`,
        run: mark,
        floor: line.floor,
        from,
        to,
        width,
        cut: i >= whole,
        height: high,
        low,
        openings: openings.filter((o) => Math.min(o.to, to) - Math.max(o.from, from) > fit).map((o) => o.id),
      })
    })
    const first = line.walls[0]!
    runs.push({
      mark,
      floor: line.floor,
      floorName: names.get(line.floor) ?? line.floor,
      walls: line.walls.map((w) => w.id),
      kind: first.kind,
      thickness: first.thickness,
      wallType: first.wallType ?? null,
      drawn: line.max - line.min,
      length,
      start: start.meets,
      end: end.meets,
      whole,
      cut,
      onModule: cut === null,
      shorter: cut === null || whole === 0 ? null : whole * module,
      longer: cut === null ? null : (whole + 1) * module,
    })
  }
  const sizes = new Map<string, PanelSize>()
  for (const p of panels) {
    const key = `${p.cut ? 1 : 0}|${p.width.toFixed(3)}|${p.height.toFixed(3)}`
    const had = sizes.get(key)
    sizes.set(key, { width: had?.width ?? p.width, height: had?.height ?? p.height, cut: p.cut, count: (had?.count ?? 0) + 1 })
  }
  const cutCount = panels.filter((p) => p.cut).length
  return {
    module,
    corner,
    runs,
    panels,
    sizes: [...sizes.values()].sort((a, b) => Number(a.cut) - Number(b.cut) || b.width - a.width || b.height - a.height),
    totals: { runs: runs.length, panels: panels.length, whole: panels.length - cutCount, cut: cutCount, withOpenings: panels.filter((p) => p.openings.length > 0).length },
    offModule: runs.filter((r) => !r.onModule).map((r) => r.mark),
    leftOut,
    rule: panelRule(corner),
  }
}

/** ARE-124: the panel count in lines: the count, the sizes, each run with its panels and openings, the runs off the module, what holds none, the rule. */
export function panelLines(t: PanelTakeoff, units: Display, csvAsked: boolean): string[] {
  const length = (metres: number): Value => num(lengthText(metres, units))
  const height = (metres: number): Value => num(lengthText(metres, units, 'height'))
  const several = new Set(t.runs.map((r) => r.floor)).size > 1
  const words = (key: Parameters<typeof said>[0], values: Parameters<typeof said>[1]): string => english(said(key, values))
  const lines: string[] = []
  if (t.runs.length === 0) lines.push(english(said('takeoff.panels.none')))
  else {
    lines.push(words('takeoff.panels.heading', { module: length(t.module), panels: t.totals.panels, runs: t.totals.runs, whole: t.totals.whole, cut: t.totals.cut, openings: t.totals.withOpenings }))
    lines.push(words('takeoff.panels.sizes', { sizes: joined(t.sizes.map((size) => said(size.cut ? 'takeoff.panels.size.cut' : 'takeoff.panels.size.whole', { count: size.count, width: length(size.width), height: height(size.height) })), 'join.semicolon') }))
    lines.push(english(said('takeoff.panels.runs')))
    for (const run of t.runs) {
      const panels = t.panels.filter((p) => p.run === run.mark)
      if (panels.length === 0) continue
      const held = new Map<string, string[]>()
      for (const p of panels) for (const o of p.openings) held.set(o, [...(held.get(o) ?? []), p.mark])
      const values = {
        mark: run.mark,
        kind: run.kind,
        thickness: num(thicknessText(run.thickness, units)),
        walls: joined(run.walls.map((w) => name(w)), 'join.comma'),
        floor: several ? said('takeoff.panels.run.floor', { floor: name(run.floorName) }) : '',
        length: length(run.length),
        drawn: length(run.drawn),
        whole: run.whole,
        first: panels[0]!.mark,
        last: panels[run.whole - 1]?.mark ?? panels[0]!.mark,
        cutMark: panels[panels.length - 1]!.mark,
        cut: length(run.cut ?? 0),
        openings: held.size === 0 ? '' : said('takeoff.panels.run.openings', { list: joined([...held].map(([o, marks]) => said('takeoff.panels.opening', { opening: name(o), panels: joined(marks, 'join.comma', 'join.and') })), 'join.semicolon') }),
      }
      lines.push(`  ${words(run.cut === null ? 'takeoff.panels.run.whole' : run.whole === 0 ? 'takeoff.panels.run.short' : 'takeoff.panels.run.cut', values)}`)
    }
    const off = t.runs.filter((r) => !r.onModule && r.longer !== null)
    lines.push(off.length === 0
      ? english(said('takeoff.panels.onModule'))
      : words('takeoff.panels.offModule', { runs: joined(off.map((r) => r.shorter === null
        ? said('takeoff.panels.off.under', { mark: r.mark, length: length(r.length), longer: length(r.longer!) })
        : said('takeoff.panels.off', { mark: r.mark, length: length(r.length), shorter: length(r.shorter), longer: length(r.longer!) })), 'join.semicolon') }))
  }
  for (const why of ['curved', 'garden'] as const) {
    const walls = t.leftOut.filter((w) => w.why === why).map((w) => name(w.wall))
    if (walls.length > 0) lines.push(words(`takeoff.panels.leftOut.${why}`, { walls: joined(walls, 'join.comma') }))
  }
  lines.push(t.rule)
  if (!csvAsked && t.panels.length > 0) lines.push(english(said('takeoff.panels.csv')))
  return lines
}

/** ARE-124: the panel schedule as CSV, one row per panel, in metres. */
export function panelCsv(t: PanelTakeoff): string {
  const runs = new Map(t.runs.map((r) => [r.mark, r] as const))
  return csv(
    ['mark', 'run', 'floor', 'walls', 'kind', 'thickness m', 'from m', 'to m', 'width m', 'height m', 'low m', 'panel', 'openings'],
    t.panels.map((p) => {
      const run = runs.get(p.run)!
      return [p.mark, p.run, run.floorName, run.walls.join(' '), run.kind, run.thickness, p.from, p.to, p.width, p.height, p.low, p.cut ? 'cut' : 'whole', p.openings.join(' ')]
    }),
  )
}
