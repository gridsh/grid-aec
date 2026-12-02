/**
 * A planning module grid in rooms text (WRT-111): the grid a modular building is planned on, its
 * rooms sized and placed on it, and the modules each room and each floor takes, counted by Grid.
 *
 *   module <length>                                  WRT-83: the length `5mod` is five of; no grid
 *   module <width> [x <depth>] [at x,y] [turn <deg> [clockwise]] [centre|outside]
 *       the planning module's grid: a module <width> along the grid's x and <depth> along its y
 *       (as wide as deep when unstated), its lines from x,y (0,0 unless written), turned
 *       counter-clockwise, and what the rooms on it measure to: the walls' centre lines (`centre`,
 *       unless written) or the outer envelope (`outside`: the outside faces of the outside walls
 *       and the centre lines of the walls between rooms, as a room sized `outside` measures)
 *
 * On a room line: `<a> x <b> modules` is a size of a modules along x by b along y, and `at module
 * <i>,<j>` the crossing i modules along x and j along y from the grid's origin, the corner the
 * room's size measures to. A room sized or placed so measures to the grid's basis unless its line
 * says `inside`, `centre` or `outside`; the compiler then works out its inside size from the walls
 * round it, as it does for any room sized to its centre lines or outside faces. In a unit, `at
 * module` counts from the unit's own 0,0; `place <unit> as <label> at module <i>,<j>` puts the
 * corner its rooms' sizes measure to on that crossing, turned with the grid unless the line says
 * `turn`. A room line's `at module` on a turned grid is refused: such rooms are written in a unit.
 *
 * Once the plan is written, each room that is no zone is measured as the grid measures it: its
 * inside outline moved out along each side to the centre line of the wall there (and, for the
 * envelope, to the outside face of an exterior wall), in the grid's frame. Its modules are its floor
 * so measured over one module's; a module of a floor is used when its middle lies in one of its
 * rooms, and empty otherwise, in the box the floor's rooms take on the grid. A side that is not on
 * a line of the grid is said, one note a room (`rooms/off-module`). The grid is added to the
 * plan's structural grids as `module`, so it is drawn.
 *
 * Pure: words in, words out; a plan in, figures and notes out.
 */
import type { FloorPlan, Room, StructuralGrid, Wall } from '../types/floorplan'
import { english, joined, num, said, type Said } from '../messages/say'
import { indexPlan, type PlanIndex } from '../geometry/plan'
import { roomOutline } from '../geometry/room'
import { floorOf } from '../geometry/floors'
import { pointInPolygon } from '../geometry/innerPoint'
import { limit, tolerance } from '../geometry/tolerances'
import type { Vec2 } from '../geometry/vec2'
import { f2, isNumberWord, isPointWord, metres, numberOf, pointOf, RoomsStop, type PlainNumbers } from './words'

/** What the rooms on the grid measure to. */
export type ModuleBasis = 'centre' | 'outside'

/** The planning module's grid, as its line declares it. */
export interface ModuleGrid {
  readonly line: number
  /** The module along the grid's x and along its y, in metres. */
  readonly width: number
  readonly depth: number
  readonly origin: readonly [number, number]
  /** Degrees, counter-clockwise. */
  readonly turn: number
  readonly basis: ModuleBasis
}

/** A module line read: the length `5mod` is five of (none when the module has two sizes), and its grid, if it declares one. */
export interface ModuleLine {
  readonly module?: number
  readonly sizes?: readonly [number, number]
  readonly grid: ModuleGrid | null
}

/** The id of the structural grid the planning module's grid is drawn as. */
export const MODULE_GRID_ID = 'module'

const SIZE_WORDS = new Set(['x', '×', 'by'])
const MODULE_WORDS = new Set(['modules', 'module', 'mods', 'mod'])
const BASIS_WORDS = new Set(['inside', 'centre', 'center', 'outside'])

const gridForm = (at: number, word: string): never => {
  throw new RoomsStop('rooms/module', english(said('rooms.module.gridForm', { line: at, word })), at)
}

/** An angle in degrees, `30`, `30°` or `30deg`. */
function degreesOf(word: string | undefined, at: number): number {
  const value = word === undefined ? Number.NaN : Number(word.replace(/(°|deg|degrees)$/, ''))
  if (!Number.isFinite(value)) return gridForm(at, word ?? 'turn')
  return value
}

/** A length of the module line: above 0 and not itself in modules. */
function moduleLength(word: string | undefined, at: number, plain: PlainNumbers): number {
  if (word === undefined || /mod/.test(word)) throw new RoomsStop('rooms/module', english(said('rooms.module.usage', { line: at })), at)
  const value = numberOf(word, at, plain)
  if (!(value > 0)) throw new RoomsStop('rooms/module', english(said('rooms.module.usage', { line: at })), at)
  return value
}

/** WRT-83 and WRT-111: a `module` line, its words after `module`. */
export function readModuleLine(t: readonly string[], at: number, plain: PlainNumbers): ModuleLine {
  const first = t[1]
  // `3.6x12` written as one word.
  const pair = first === undefined ? null : /^([^x×]+)[x×]([^x×]+)$/.exec(first)
  let width: number
  let depth: number | null = null
  let i = 2
  if (pair !== null && isNumberWord(pair[1]!) && isNumberWord(pair[2]!)) {
    width = moduleLength(pair[1], at, plain)
    depth = moduleLength(pair[2], at, plain)
  } else width = moduleLength(first, at, plain)
  if (t.length === 2 && depth === null) return { module: width, grid: null }
  let origin: readonly [number, number] = [0, 0]
  let turn = 0
  let basis: ModuleBasis | null = null
  const seen = new Set<string>()
  const once = (key: string): void => {
    if (seen.has(key)) gridForm(at, key)
    seen.add(key)
  }
  while (i < t.length) {
    const w = t[i]!
    if (SIZE_WORDS.has(w) && depth === null && i === 2) {
      depth = moduleLength(t[i + 1], at, plain)
      i += 2
    } else if (w === 'at' && t[i + 1] !== undefined && isPointWord(t[i + 1]!)) {
      once('at')
      origin = pointOf(t[i + 1]!, at, plain)
      i += 2
    } else if (w === 'turn') {
      once('turn')
      turn = degreesOf(t[i + 1], at)
      i += 2
      if (t[i] === 'clockwise') {
        turn = -turn
        i++
      } else if (t[i] === 'counter-clockwise' || t[i] === 'anticlockwise') i++
    } else if (w === 'centre' || w === 'center' || w === 'outside') {
      once('basis')
      basis = w === 'outside' ? 'outside' : 'centre'
      i++
    } else gridForm(at, w)
  }
  const d = depth ?? width
  const grid: ModuleGrid = { line: at, width, depth: d, origin, turn: turn % 360, basis: basis ?? 'centre' }
  return Math.abs(width - d) <= tolerance('joint') ? { module: width, grid } : { sizes: [width, d], grid }
}

/** A count of modules on a room line: a plain number, whole or not. */
function countOf(word: string | undefined, at: number): number {
  if (word === undefined || !/^[0-9]*\.?[0-9]+$/.test(word)) throw new RoomsStop('rooms/module', english(said('rooms.module.count', { line: at, word: word ?? '' })), at)
  return Number(word)
}

/** Whether a room line states what its size measures to (`inside <room> corner` is a place, not a basis). */
function statesBasis(t: readonly string[]): boolean {
  return t.some((w, i) => i >= 4 && BASIS_WORDS.has(w) && !(w === 'inside' && t[i + 2] === 'corner'))
}

const asMetres = (value: number): string => `${metres(value)}m`

/**
 * WRT-111: the point of a crossing of the grid, `<i>,<j>` modules from its origin. In a unit, from
 * the unit's own 0,0 and square to it: the unit is placed on the grid by its own place line.
 */
export function moduleCrossing(point: string | undefined, at: number, module: ModuleLine | null, inUnit: boolean): readonly [number, number] {
  const written = `at module ${point ?? ''}`.trim()
  const grid = module?.grid ?? null
  if (grid === null) throw new RoomsStop('rooms/module', english(said('rooms.module.noGrid', { line: at, words: written })), at)
  const parts = point === undefined ? [] : point.split(',')
  if (parts.length !== 2 || !parts.every((p) => /^-?[0-9]*\.?[0-9]+$/.test(p))) throw new RoomsStop('rooms/module', english(said('rooms.module.count', { line: at, word: point ?? '' })), at)
  const along = { x: Number(parts[0]) * grid.width, y: Number(parts[1]) * grid.depth }
  if (inUnit) return [along.x, along.y]
  const rad = (grid.turn * Math.PI) / 180
  return [grid.origin[0] + along.x * Math.cos(rad) - along.y * Math.sin(rad), grid.origin[1] + along.x * Math.sin(rad) + along.y * Math.cos(rad)]
}

/**
 * WRT-111: a room line's words with its size in modules and its place on the grid as lengths in
 * metres, and the grid's basis added when the line states none. A line with neither is given back
 * as it is.
 */
export function moduleRoomWords(t: readonly string[], at: number, module: ModuleLine | null, inUnit: boolean): string[] {
  const out: string[] = []
  let onGrid = false
  let basisAt = -1
  for (let i = 0; i < t.length; i++) {
    const w = t[i]!
    // `<a> x <b> modules` or `<a>x<b> modules`.
    if (i >= 4 && MODULE_WORDS.has(w) && w !== 'module') {
      const one = /^([0-9.]+)[x×]([0-9.]+)$/.exec(out[out.length - 1] ?? '')
      const three = out.length >= 3 && SIZE_WORDS.has(out[out.length - 2]!) ? [out[out.length - 3]!, out[out.length - 1]!] : null
      if (one === null && three === null) throw new RoomsStop('rooms/module', english(said('rooms.module.count', { line: at, word: out[out.length - 1] ?? w })), at)
      const [a, b] = one !== null ? [one[1]!, one[2]!] : (three as [string, string])
      const written = one !== null ? `${a}x${b} ${w}` : `${a} x ${b} ${w}`
      const sizes = module?.grid ?? (module?.module !== undefined ? { width: module.module, depth: module.module } : module?.sizes !== undefined ? { width: module.sizes[0], depth: module.sizes[1] } : null)
      if (sizes === null) throw new RoomsStop('rooms/module', english(said('rooms.module.noModule', { line: at, words: written })), at)
      out.splice(out.length - (one !== null ? 1 : 3), one !== null ? 1 : 3, asMetres(countOf(a, at) * sizes.width), 'x', asMetres(countOf(b, at) * sizes.depth))
      if (module?.grid !== null && module?.grid !== undefined) onGrid = true
      basisAt = out.length
      continue
    }
    // `at module <i>,<j>`.
    if (i >= 4 && w === 'at' && t[i + 1] === 'module') {
      const grid = module?.grid ?? null
      if (grid !== null && !inUnit && Math.abs(grid.turn) > tolerance('joint')) {
        const written = `at module ${t[i + 2] ?? ''}`.trim()
        throw new RoomsStop('rooms/module', english(said('rooms.module.turned', { line: at, words: written, turn: num(String(grid.turn)) })), at)
      }
      const [x, y] = moduleCrossing(t[i + 2], at, module, inUnit)
      out.push('at', `${asMetres(x)},${asMetres(y)}`)
      onGrid = true
      if (basisAt < 0) basisAt = out.length
      i += 2
      continue
    }
    out.push(w)
  }
  const grid = module?.grid ?? null
  if (onGrid && grid !== null && !statesBasis(out) && basisAt >= 0) out.splice(basisAt, 0, grid.basis)
  return out
}

// ---------------------------------------------------------------------------------------------
// The figures, from the plan as written

/** One room's modules: its floor at the grid's basis over one module's. */
export interface RoomModules {
  readonly room: string
  readonly modules: number
}

/** One floor's modules on the grid. */
export interface FloorModules {
  readonly floor: string
  readonly rooms: readonly RoomModules[]
  /** Null when the floor takes more modules than are counted one by one (`moduleCellsMost`). */
  readonly used: number | null
  readonly empty: number | null
  /** The box the floor's rooms take on the grid, in modules along x and along y. */
  readonly columns: number
  readonly rows: number
}

/** WRT-111: the planning module's figures, for the result and the answer. */
export interface ModuleFigures {
  readonly width: number
  readonly depth: number
  readonly origin: readonly [number, number]
  readonly turn: number
  readonly basis: ModuleBasis
  readonly floors: readonly FloorModules[]
  /** Whether the grid is drawn, as the structural grid `module`. */
  readonly drawn: boolean
}

/** A note the figures make, as the compiler records its others. */
export interface ModuleNote {
  readonly code: string
  readonly line: number | null
  readonly message: string
}

type Pt = { x: number; y: number }

const cross = (a: Pt, b: Pt): number => a.x * b.y - a.y * b.x
const dot = (a: Pt, b: Pt): number => a.x * b.x + a.y * b.y
const minus = (a: Pt, b: Pt): Pt => ({ x: a.x - b.x, y: a.y - b.y })

/** A wall's centre line as a point and a unit direction; null for a curved wall or one of no length. */
function axisOf(wall: Wall): { p: Pt; u: Pt; length: number } | null {
  if (wall.arc !== undefined) return null
  const p = { x: wall.start[0], y: wall.start[1] }
  const d = { x: wall.end[0] - wall.start[0], y: wall.end[1] - wall.start[1] }
  const length = Math.hypot(d.x, d.y)
  if (length <= tolerance('joint')) return null
  return { p, u: { x: d.x / length, y: d.y / length }, length }
}

/**
 * How far out each side of the room's inside outline moves to the grid's basis: to the centre
 * line of the wall along it, and on to an outside wall's outside face for the envelope.
 */
function sideOffsets(room: Room, polygon: readonly Pt[], index: PlanIndex, basis: ModuleBasis): number[] {
  const walls = [...room.boundary, ...(room.holes ?? []).flat()].map((id) => index.wallsById.get(id)).filter((w): w is Wall => w !== undefined)
  const reach = tolerance('wallContact')
  return polygon.map((a, i) => {
    const b = polygon[(i + 1) % polygon.length]!
    const along = minus(b, a)
    const length = Math.hypot(along.x, along.y)
    if (length <= tolerance('joint')) return 0
    const u = { x: along.x / length, y: along.y / length }
    // Counter-clockwise, the room lies on the left: out is to the right.
    const out = { x: u.y, y: -u.x }
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
    let best: { offset: number; miss: number } | null = null
    for (const wall of walls) {
      const axis = axisOf(wall)
      if (axis === null || Math.abs(cross(u, axis.u)) > tolerance('writtenParallel')) continue
      const half = wall.virtual === true ? 0 : wall.thickness / 2
      const offset = dot(minus(axis.p, mid), out)
      if (offset < -reach || offset > 2 * half + reach) continue
      const station = dot(minus(mid, axis.p), axis.u)
      if (station < -half - reach || station > axis.length + half + reach) continue
      const miss = Math.abs(offset - half)
      if (best === null || miss < best.miss) best = { offset: basis === 'outside' && wall.virtual !== true && wall.kind === 'exterior' ? offset + half : offset, miss }
    }
    return best?.offset ?? 0
  })
}

/** The outline with each side moved out by its offset, its corners where the moved sides meet. */
function grown(polygon: readonly Pt[], offsets: readonly number[]): Pt[] {
  const n = polygon.length
  const lines = polygon.map((a, i) => {
    const b = polygon[(i + 1) % n]!
    const along = minus(b, a)
    const length = Math.hypot(along.x, along.y) || 1
    const u = { x: along.x / length, y: along.y / length }
    const out = { x: u.y, y: -u.x }
    return { p: { x: a.x + out.x * offsets[i]!, y: a.y + out.y * offsets[i]! }, u }
  })
  return polygon.map((corner, i) => {
    const before = lines[(i + n - 1) % n]!
    const after = lines[i]!
    const det = cross(before.u, after.u)
    if (Math.abs(det) <= tolerance('writtenParallel')) return after.p
    const t = cross(minus(after.p, before.p), after.u) / det
    return { x: before.p.x + before.u.x * t, y: before.p.y + before.u.y * t }
  })
}

const area = (ring: readonly Pt[]): number => Math.abs(ring.reduce((sum, p, i) => sum + cross(p, ring[(i + 1) % ring.length]!), 0)) / 2

/** The way a side faces on the drawing, from its outward normal. */
function facing(out: Pt): string {
  if (Math.abs(out.x) >= Math.abs(out.y)) return out.x > 0 ? 'east' : 'west'
  return out.y > 0 ? 'north' : 'south'
}

/** Letters for a grid's y lines from 0: A, B, ... Z, AA, AB. */
function letters(n: number): string {
  let out = ''
  let k = n
  do {
    out = String.fromCharCode(65 + (k % 26)) + out
    k = Math.floor(k / 26) - 1
  } while (k >= 0)
  return out
}

/**
 * WRT-111: each room's and each floor's modules on the grid, the notes for sides off it, and the
 * grid as a structural grid to draw, its lines covering every floor's rooms.
 */
export function moduleGridFigures(plan: FloorPlan, grid: ModuleGrid, lines: ReadonlyMap<string, number>): { figures: ModuleFigures; notes: ModuleNote[]; drawn: StructuralGrid | null } {
  const index = indexPlan(plan)
  const rad = (grid.turn * Math.PI) / 180
  const [cos, sin] = [Math.cos(rad), Math.sin(rad)]
  const toGrid = (p: Pt): Pt => {
    const d = { x: p.x - grid.origin[0], y: p.y - grid.origin[1] }
    return { x: d.x * cos + d.y * sin, y: -d.x * sin + d.y * cos }
  }
  const toPlan = (p: Pt): Pt => ({ x: grid.origin[0] + p.x * cos - p.y * sin, y: grid.origin[1] + p.x * sin + p.y * cos })
  const near = tolerance('moduleOffLine')
  const notes: ModuleNote[] = []
  const rooms = plan.rooms.filter((r) => r.partOf === undefined)
  const shapes = new Map<string, { outline: Pt[]; holes: Pt[][]; floor: string }>()
  for (const room of rooms) {
    let outline
    try {
      outline = roomOutline(room, index)
    } catch {
      continue
    }
    if (outline.fault !== null || outline.polygon.length < 3) continue
    const floor = floorOf(room)
    const offsets = sideOffsets(room, outline.polygon, index, grid.basis)
    const measured = grown(outline.polygon, offsets).map(toGrid)
    const holes = outline.holes.map((hole) => hole.polygon.map(toGrid))
    shapes.set(room.id, { outline: measured, holes, floor })
    // The sides off the grid's lines, said once for the room.
    const off: Said[] = []
    measured.forEach((a, i) => {
      const b = measured[(i + 1) % measured.length]!
      const along = minus(b, a)
      const length = Math.hypot(along.x, along.y)
      if (length <= near) return
      const side = facing(minus(toPlan({ x: along.y / length, y: -along.x / length }), toPlan({ x: 0, y: 0 })))
      const flat = Math.abs(along.y) <= near
      const upright = Math.abs(along.x) <= near
      if (!flat && !upright) {
        off.push(said('rooms.module.across', { side }))
        return
      }
      const value = flat ? a.y : a.x
      const step = flat ? grid.depth : grid.width
      const miss = Math.abs(value - Math.round(value / step) * step)
      if (miss > near) off.push(said('rooms.module.offSide', { side, off: num(f2(miss)) }))
    })
    if (off.length > 0) notes.push({ code: 'rooms/off-module', line: lines.get(room.id) ?? null, message: english(said('rooms.module.off', { room: room.id, sides: joined(off, 'join.comma') })) })
  }
  const one = grid.width * grid.depth
  const floors: FloorModules[] = []
  const floorIds = [...new Set([...(plan.floors ?? []).map((f) => f.id), ...rooms.map((r) => floorOf(r))])]
  let all: [number, number, number, number] | null = null
  for (const floor of floorIds) {
    const own = rooms.filter((r) => floorOf(r) === floor && shapes.has(r.id))
    if (own.length === 0) continue
    const points = own.flatMap((r) => shapes.get(r.id)!.outline)
    const i0 = Math.floor(Math.min(...points.map((p) => p.x)) / grid.width + near / grid.width)
    const i1 = Math.ceil(Math.max(...points.map((p) => p.x)) / grid.width - near / grid.width)
    const j0 = Math.floor(Math.min(...points.map((p) => p.y)) / grid.depth + near / grid.depth)
    const j1 = Math.ceil(Math.max(...points.map((p) => p.y)) / grid.depth - near / grid.depth)
    all = all === null ? [i0, j0, i1, j1] : [Math.min(all[0], i0), Math.min(all[1], j0), Math.max(all[2], i1), Math.max(all[3], j1)]
    const columns = i1 - i0
    const rows = j1 - j0
    let used: number | null = null
    if (columns * rows <= limit('moduleCellsMost')) {
      used = 0
      for (let i = i0; i < i1; i++) {
        for (let j = j0; j < j1; j++) {
          const middle: Vec2 = { x: (i + 0.5) * grid.width, y: (j + 0.5) * grid.depth }
          if (own.some((r) => pointInPolygon(middle, shapes.get(r.id)!.outline, shapes.get(r.id)!.holes))) used++
        }
      }
    }
    const roomModules = own.map((r) => {
      const shape = shapes.get(r.id)!
      const floorArea = area(shape.outline) - shape.holes.reduce((sum, hole) => sum + area(hole), 0)
      return { room: r.id, modules: Math.round((floorArea / one) * 100) / 100 }
    })
    floors.push({ floor, rooms: roomModules, used, empty: used === null ? null : columns * rows - used, columns, rows })
  }
  let drawn: StructuralGrid | null = null
  if (all !== null) {
    const [i0, j0, i1, j1] = all
    if (i1 - i0 + 1 <= limit('gridLinesMost') && j1 - j0 + 1 <= limit('gridLinesMost')) {
      const start = toPlan({ x: i0 * grid.width, y: j0 * grid.depth })
      const xs = Array.from({ length: i1 - i0 + 1 }, (_, k) => String(i0 + k))
      const ys = j0 >= 0 ? Array.from({ length: j1 - j0 + 1 }, (_, k) => letters(j0 + k)) : null
      drawn = {
        id: MODULE_GRID_ID,
        name: english(said('rooms.module.gridName')),
        origin: [Number(metres(start.x)), Number(metres(start.y))],
        ...(Math.abs(grid.turn) > tolerance('joint') ? { turn: grid.turn } : {}),
        x: { spacing: Array.from({ length: i1 - i0 }, () => grid.width), names: xs },
        y: { spacing: Array.from({ length: j1 - j0 }, () => grid.depth), ...(ys === null ? {} : { names: ys }) },
      }
    } else notes.push({ code: 'rooms/module', line: grid.line, message: english(said('rooms.module.notDrawn', { most: limit('gridLinesMost') })) })
  }
  return { figures: { width: grid.width, depth: grid.depth, origin: grid.origin, turn: grid.turn, basis: grid.basis, floors, drawn: drawn !== null }, notes, drawn }
}

/** WRT-111: the answer's lines for the planning module. */
export function moduleAnswer(figures: ModuleFigures): string[] {
  const basis = said(`rooms.module.basis.${figures.basis}`)
  const lines = [
    english(
      said(figures.drawn ? 'rooms.module.answer' : 'rooms.module.answerUndrawn', {
        width: num(f2(figures.width)),
        depth: num(f2(figures.depth)),
        x: num(metres(figures.origin[0])),
        y: num(metres(figures.origin[1])),
        turned: Math.abs(figures.turn) > tolerance('joint') ? said('rooms.module.answer.turned', { turn: num(String(figures.turn)) }) : '',
        basis,
      })
    ),
  ]
  for (const floor of figures.floors) {
    const rooms = joined(
      floor.rooms.map((r) => said('rooms.module.answer.room', { room: r.room, count: num(String(r.modules)) })),
      'join.comma'
    )
    lines.push(
      `  ${english(
        floor.used === null
          ? said('rooms.module.answer.floorUncounted', { floor: floor.floor, columns: floor.columns, rows: floor.rows, most: limit('moduleCellsMost'), rooms })
          : said('rooms.module.answer.floor', { floor: floor.floor, used: floor.used, empty: floor.empty ?? 0, columns: floor.columns, rows: floor.rows, rooms })
      )}`
    )
  }
  lines.push(english(said('rooms.module.answer.rule', { basis })))
  return lines
}
