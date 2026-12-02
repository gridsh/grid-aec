/**
 * CMD-131: what a drafter changed, read part by part from the file they saved (`edited`) against
 * the same file as Grid writes it from the plan now (`fresh`). Both are read the same way and are
 * on the plan's own axes, so a thing where Grid draws it now is unchanged and only differences are
 * read, in Grid's terms:
 *
 * - A wall moved square to itself. From a DXF: its two faces found again among the edges of its
 *   outline that run along it, as far apart as it is thick (`readBackMoved`), the pair nearest
 *   where it stood that is no other wall's; a joined outline of several walls is read wall by wall.
 *   From an IFC: its element's place moved. A wall moved along itself or turned is not read.
 * - A door, window or opening slid along its wall, and its width, height and sill (a DXF insert's
 *   attributes; an IFC door's or window's overall width and height).
 * - An item moved or turned; a column moved (and, from an IFC, turned).
 * - A room's name (a DXF tag's `NAME`, an IFC space's long name) and its stated number (`NUMBER`).
 * - A door, window, opening or item whose things are all gone: taken out.
 *
 * Anything else that differs is listed, by part, as not read. Pure: the plan and two readings in.
 */
import { tolerance, wallAxis, type FloorPlan, type Vec2, type Wall } from '@ongrid/floorplan/geometry'
import { name as nameValue, joined } from '@ongrid/floorplan/messages'
import { DXF_OPENING_ATTRIBUTES, DXF_ROOM_TAG } from '@ongrid/floorplan/geometry'
import { dotP, keyText, minus, plus, turnBetween, turned, type FileParts, type P, type PartKey, type ReadThing } from './parts'
import { sayEn } from './refused'

export type ReadFormat = 'dxf' | 'ifc'

export interface OpeningRead {
  /** How far it slid along its wall, start to end. */
  readonly along?: number
  readonly width?: number
  readonly height?: number
  readonly sill?: number
}

export interface Reading {
  /** Each wall moved square to itself, by how far along its normal (`wallAxis`). */
  readonly walls: Map<string, number>
  readonly openings: Map<string, OpeningRead>
  readonly items: Map<string, { readonly at: P; readonly turn: number }>
  readonly columns: Map<string, { readonly at: P; readonly turn: number | null }>
  readonly rooms: Map<string, { name?: string; number?: string }>
  readonly removeOpenings: Set<string>
  readonly removeItems: Set<string>
  /** What the file changes that is not read back, one sentence each. */
  readonly notRead: string[]
}

const moved = (): number => tolerance('readBackMoved')
const near = (a: P, b: P): boolean => Math.hypot(a[0] - b[0], a[1] - b[1]) <= moved()
const v2 = (p: Vec2): P => [p.x, p.y]

/** The tags of a DXF opening's attributes Grid reads back, and those it does not. */
const SIZE_TAGS = { width: DXF_OPENING_ATTRIBUTES.width, height: DXF_OPENING_ATTRIBUTES.height, sill: DXF_OPENING_ATTRIBUTES.sill } as const
/** What a thing says that Grid works out itself (a room's area): never read, never a change. */
const WORKED_OUT = new Set<string>([DXF_ROOM_TAG.area])

/** Two things alike: the same type, points and turn, and the same words but those worked out. */
function alike(a: ReadThing, b: ReadThing): boolean {
  if (a.type !== b.type || a.points.length !== b.points.length || a.mirrored !== b.mirrored) return false
  if (!a.points.every((p, i) => near(p, b.points[i]!))) return false
  if (Math.abs(turnBetween(a.turn, b.turn)) > tolerance('readBackTurn')) return false
  const tags = new Set([...a.says.keys(), ...b.says.keys()])
  return [...tags].every((tag) => WORKED_OUT.has(tag) || a.says.get(tag) === b.says.get(tag))
}

/** The things of each type, in order: the n-th of a type in one file is the n-th in the other. */
function byType(things: readonly ReadThing[]): Map<string, ReadThing[]> {
  const out = new Map<string, ReadThing[]>()
  for (const thing of things) out.set(thing.type, [...(out.get(thing.type) ?? []), thing])
  return out
}

/** A part as the answer names it: `wall "w3"`, `walls "w3" and "w4"`. */
function partText(key: PartKey): string {
  const ids = joined(key.ids.map((id) => nameValue(id)), 'join.comma', 'join.and')
  return sayEn(key.ids.length === 1 ? 'readBack.part.one' : 'readBack.part.many', { kind: key.word, ids })
}

/** The pairs of things of one type, fresh with edited; the edited ones past the fresh count are copies. */
function paired(fresh: readonly ReadThing[], edited: readonly ReadThing[], types?: ReadonlySet<string>): { pairs: [ReadThing, ReadThing][]; copies: number; lost: number } {
  const a = byType(fresh)
  const b = byType(edited)
  const pairs: [ReadThing, ReadThing][] = []
  let copies = 0
  let lost = 0
  for (const type of new Set([...a.keys(), ...b.keys()])) {
    if (types !== undefined && !types.has(type)) continue
    const x = a.get(type) ?? []
    const y = b.get(type) ?? []
    for (let i = 0; i < Math.min(x.length, y.length); i++) pairs.push([x[i]!, y[i]!])
    copies += Math.max(0, y.length - x.length)
    lost += Math.max(0, x.length - y.length)
  }
  return { pairs, copies, lost }
}

/** One move shared by every point of every pair, else null. */
function oneMove(pairs: readonly [ReadThing, ReadThing][]): P | null {
  let move: P | null = null
  for (const [a, b] of pairs) {
    if (a.points.length !== b.points.length) return null
    for (const [i, p] of a.points.entries()) {
      const d = minus(b.points[i]!, p)
      if (move === null) move = d
      else if (!near(d, move)) return null
    }
  }
  return move
}

interface Edge {
  readonly a: P
  readonly b: P
}

/** The edges of a part's outlines and lines. */
function edgesOf(things: readonly ReadThing[]): Edge[] {
  const out: Edge[] = []
  for (const thing of things) {
    if (thing.type === 'LINE' && thing.points.length === 2) out.push({ a: thing.points[0]!, b: thing.points[1]! })
    if (thing.type !== 'LWPOLYLINE') continue
    const ring = thing.points
    for (let i = 0; i < ring.length; i++) out.push({ a: ring[i]!, b: ring[(i + 1) % ring.length]! })
  }
  return out
}

/** Where the edges along a wall lie across it: each edge parallel to it that shares a length of it. */
function faceOffsets(edges: readonly Edge[], wall: Wall): number[] {
  const axis = wallAxis(wall)
  const u: P = v2(axis.dir)
  const n: P = v2(axis.normal)
  const s0 = dotP(v2(axis.start), u) - wall.thickness / 2
  const s1 = dotP(v2(axis.end), u) + wall.thickness / 2
  const out: number[] = []
  for (const edge of edges) {
    const d = minus(edge.b, edge.a)
    const length = Math.hypot(d[0], d[1])
    if (!(length > moved())) continue
    if (Math.abs(d[0] * u[1] - d[1] * u[0]) / length > tolerance('readBackParallel')) continue
    const [lo, hi] = [dotP(edge.a, u), dotP(edge.b, u)].sort((x, y) => x - y) as [number, number]
    if (Math.min(hi, s1) - Math.max(lo, s0) <= moved()) continue
    out.push(dotP(edge.a, n))
  }
  return out
}

const has = (values: readonly number[], v: number): boolean => values.some((o) => Math.abs(o - v) <= moved())

/**
 * How far a wall moved square to itself, from its outline in the two files: 0 when its faces are
 * where they were, null when they are not found again as a pair.
 */
function wallFromOutline(wall: Wall, fresh: readonly ReadThing[], edited: readonly ReadThing[]): number | null {
  const n = v2(wallAxis(wall).normal)
  const c = dotP(v2(wallAxis(wall).start), n)
  const half = wall.virtual === true ? 0 : wall.thickness / 2
  const before = faceOffsets(edgesOf(fresh), wall)
  const after = faceOffsets(edgesOf(edited), wall)
  if (!has(before, c - half) || !has(before, c + half)) return null
  if (has(after, c - half) && has(after, c + half)) return 0
  const values = [...new Set(after.map((o) => Math.round(o / moved()) * moved()))].sort((x, y) => x - y)
  let best: number | null = null
  for (let i = 0; i < values.length; i++) {
    for (let j = i; j < values.length; j++) {
      if (Math.abs(values[j]! - values[i]! - half * 2) > moved()) continue
      // A pair Grid draws now is another wall's faces, not this one's moved.
      if (has(before, values[i]!) && has(before, values[j]!)) continue
      const d = (values[i]! + values[j]!) / 2 - c
      if (best === null || Math.abs(d) < Math.abs(best)) best = d
    }
  }
  return best
}

/** A length an attribute holds, in metres, by the file's unit; null when it holds none. */
function attributeLength(text: string | undefined, metresPerUnit: number): number | null {
  if (text === undefined || text.trim() === '') return null
  const value = Number(text.trim())
  return Number.isFinite(value) ? value * metresPerUnit : null
}

export interface CompareOptions {
  readonly format: ReadFormat
  /** A DXF's unit in metres, for the lengths its attributes hold. */
  readonly metresPerUnit: number
}

export function compareParts(plan: FloorPlan, fresh: FileParts, edited: FileParts, options: CompareOptions): Reading {
  const reading: Reading = { walls: new Map(), openings: new Map(), items: new Map(), columns: new Map(), rooms: new Map(), removeOpenings: new Set(), removeItems: new Set(), notRead: [] }
  const walls = new Map(plan.walls.map((w) => [w.id, w] as const))
  const openings = new Map(plan.openings.map((o) => [o.id, o] as const))
  const items = new Map((plan.items ?? []).map((i) => [i.id, i] as const))
  const columns = new Map((plan.columns ?? []).map((c) => [c.id, c] as const))
  const rooms = new Map(plan.rooms.map((r) => [r.id, r] as const))
  const notRead = (key: PartKey, why: 'changed' | 'turned' | 'along' | 'offWall' | 'curved' | 'copied' | 'gone' | 'kind' | 'outline' | 'mirrored' | 'size' | 'unknown'): void => {
    reading.notRead.push(sayEn(`readBack.notRead.${why}`, { part: partText(key) }))
  }
  /** Each wall read from an outline, the first reading kept; two outlines that disagree leave it unread. */
  const wallMoves = new Map<string, number | null>()
  const roomOutlines: PartKey[] = []

  for (const [text, before] of fresh.parts) {
    const key = before.key
    const after = edited.parts.get(text)
    if (after === undefined) {
      const id = key.ids[0]!
      if ((key.kind === 'door' || key.kind === 'window' || key.kind === 'opening') && key.ids.length === 1 && openings.has(id)) reading.removeOpenings.add(id)
      else if (key.kind === 'item' && key.ids.length === 1 && items.has(id)) reading.removeItems.add(id)
      else notRead(key, 'gone')
      continue
    }
    const { pairs, copies } = paired(before.things, after.things)
    if (copies > 0) notRead(key, 'copied')
    const changed = pairs.filter(([a, b]) => !alike(a, b))
    if (changed.length === 0 && before.things.length === after.things.length) continue
    switch (key.kind) {
      case 'wall': {
        if (options.format === 'ifc') {
          const wall = walls.get(key.ids[0]!)
          const element = changed[0]
          if (wall === undefined || element === undefined) break
          if (wall.arc !== undefined) {
            notRead(key, 'curved')
            break
          }
          const [a, b] = element
          if (Math.abs(turnBetween(a.turn, b.turn)) > tolerance('readBackTurn')) {
            notRead(key, 'turned')
            break
          }
          const v = minus(b.points[0]!, a.points[0]!)
          const axis = wallAxis(wall)
          if (Math.abs(dotP(v, v2(axis.dir))) > moved()) notRead(key, 'along')
          const d = dotP(v, v2(axis.normal))
          if (Math.abs(d) > moved()) wallMoves.set(wall.id, d)
          break
        }
        const outlines = (things: readonly ReadThing[]): ReadThing[] => things.filter((t) => t.type === 'LWPOLYLINE' || t.type === 'LINE')
        let unread = false
        for (const id of key.ids) {
          const wall = walls.get(id)
          if (wall === undefined) continue
          if (wall.arc !== undefined) {
            unread = true
            continue
          }
          const d = wallFromOutline(wall, outlines(before.things), outlines(after.things))
          if (d === null) {
            unread = true
            continue
          }
          if (Math.abs(d) <= moved()) continue
          const known = wallMoves.get(id)
          wallMoves.set(id, known === undefined || (known !== null && Math.abs(known - d) <= moved()) ? d : null)
        }
        if (unread) notRead(key, 'changed')
        break
      }
      case 'door':
      case 'window':
      case 'opening': {
        const opening = openings.get(key.ids[0]!)
        const wall = opening === undefined ? undefined : walls.get(opening.wall)
        if (opening === undefined || wall === undefined) break
        const types = options.format === 'dxf' ? new Set(['INSERT']) : undefined
        const own = paired(before.things, after.things, types).pairs.filter(([a, b]) => !alike(a, b))
        if (own.length === 0) {
          if (options.format === 'dxf' && changed.length > 0) notRead(key, 'changed')
          break
        }
        const [a, b] = own[0]!
        if (b.mirrored !== a.mirrored) {
          notRead(key, 'mirrored')
          break
        }
        if (Math.abs(turnBetween(a.turn, b.turn)) > tolerance('readBackTurn')) {
          notRead(key, 'turned')
          break
        }
        const read: { along?: number; width?: number; height?: number; sill?: number } = {}
        if (wall.arc !== undefined) {
          if (!near(a.points[0]!, b.points[0]!)) notRead(key, 'curved')
        } else {
          const axis = wallAxis(wall)
          let v = minus(b.points[0]!, a.points[0]!)
          // An IFC opening is placed in its wall: the wall's own move is not the opening's.
          if (options.format === 'ifc') {
            const host = edited.parts.get(keyText({ word: 'wall', ids: [wall.id] }))?.things[0]
            const was = fresh.parts.get(keyText({ word: 'wall', ids: [wall.id] }))?.things[0]
            if (host !== undefined && was !== undefined) v = minus(v, minus(host.points[0]!, was.points[0]!))
          }
          const along = dotP(v, v2(axis.dir))
          const across = dotP(v, v2(axis.normal))
          // From a DXF a door moved with its moved wall is where the wall takes it.
          const wallMove = wallMoves.get(wall.id) ?? 0
          if (Math.abs(across) > moved() && (options.format === 'ifc' || Math.abs(across - wallMove) > moved())) notRead(key, 'offWall')
          if (Math.abs(along) > moved()) read.along = along
        }
        const size = (field: 'width' | 'height' | 'sill'): void => {
          const tag = options.format === 'dxf' ? SIZE_TAGS[field] : field
          const scale = options.format === 'dxf' ? options.metresPerUnit : 1
          const wasText = a.says.get(tag) ?? ''
          const nowText = b.says.get(tag) ?? ''
          if (wasText === nowText) return
          const now = attributeLength(nowText, scale)
          if (now === null || now < 0 || (field !== 'sill' && now === 0)) {
            notRead(key, 'size')
            return
          }
          const was = attributeLength(wasText, scale)
          if (was !== null && Math.abs(now - was) <= moved()) return
          read[field] = now
        }
        size('width')
        size('height')
        if (options.format === 'dxf') size('sill')
        if (options.format === 'dxf') {
          for (const tag of [DXF_OPENING_ATTRIBUTES.mark, DXF_OPENING_ATTRIBUTES.type]) if ((a.says.get(tag) ?? '') !== (b.says.get(tag) ?? '')) notRead(key, 'changed')
        }
        if (Object.keys(read).length > 0) reading.openings.set(opening.id, read)
        break
      }
      case 'item': {
        const item = items.get(key.ids[0]!)
        const types = options.format === 'dxf' ? new Set(['INSERT']) : undefined
        const own = paired(before.things, after.things, types).pairs.filter(([a, b]) => !alike(a, b))
        if (item === undefined || own.length === 0) break
        const [a, b] = own[0]!
        if (a.mirrored !== b.mirrored) {
          notRead(key, 'mirrored')
          break
        }
        const turn = turnBetween(a.turn, b.turn)
        const at = plus(turned([item.at[0], item.at[1]], a.points[0]!, turn), minus(b.points[0]!, a.points[0]!))
        reading.items.set(item.id, { at, turn: ((((item.turn ?? 0) + (Math.abs(turn) <= tolerance('readBackTurn') ? 0 : turn)) % 360) + 360) % 360 })
        break
      }
      case 'column': {
        const column = columns.get(key.ids[0]!)
        if (column === undefined) break
        if (options.format === 'dxf') {
          const move = oneMove(paired(before.things, after.things, new Set(['LWPOLYLINE'])).pairs)
          if (move === null) notRead(key, 'changed')
          else reading.columns.set(column.id, { at: plus([column.at[0], column.at[1]], move), turn: null })
          break
        }
        const [a, b] = changed[0] ?? []
        if (a === undefined || b === undefined) break
        const turn = turnBetween(a.turn, b.turn)
        const at = plus(turned([column.at[0], column.at[1]], a.points[0]!, turn), minus(b.points[0]!, a.points[0]!))
        reading.columns.set(column.id, { at, turn: Math.abs(turn) <= tolerance('readBackTurn') ? null : ((((column.turn ?? 0) + turn) % 360) + 360) % 360 })
        break
      }
      case 'room': {
        const room = rooms.get(key.ids[0]!)
        if (room === undefined) break
        const change: { name?: string; number?: string } = {}
        if (options.format === 'dxf') {
          const tag = paired(before.things, after.things, new Set(['INSERT'])).pairs[0]
          if (tag !== undefined) {
            const [a, b] = tag
            const name = b.says.get(DXF_ROOM_TAG.name)
            const number = b.says.get(DXF_ROOM_TAG.number)
            if (name !== undefined && name !== a.says.get(DXF_ROOM_TAG.name) && name.trim() !== '') change.name = name.trim()
            if (number !== undefined && number !== a.says.get(DXF_ROOM_TAG.number) && number.trim() !== '') change.number = number.trim()
          }
          const outline = paired(before.things, after.things, new Set(['LWPOLYLINE'])).pairs
          if (outline.some(([a, b]) => !alike(a, b))) roomOutlines.push(key)
        } else {
          const [a, b] = changed[0] ?? []
          if (a !== undefined && b !== undefined) {
            const long = b.says.get('longName')
            if (long !== undefined && long !== a.says.get('longName') && long.trim() !== '') change.name = long.trim()
          }
        }
        if (Object.keys(change).length > 0) reading.rooms.set(room.id, change)
        break
      }
      default:
        notRead(key, 'kind')
    }
  }

  for (const [id, d] of wallMoves) {
    if (d === null) notRead({ kind: 'wall', word: 'wall', ids: [id] }, 'changed')
    else reading.walls.set(id, d)
  }
  // A room's outline follows its walls: one changed with none of its walls moved is not read.
  for (const key of roomOutlines) {
    const room = rooms.get(key.ids[0]!)
    const walled = [...(room?.boundary ?? []), ...(room?.holes ?? []).flat()].some((id) => reading.walls.has(id))
    if (!walled) notRead(key, 'outline')
  }
  for (const [text, after] of edited.parts) if (!fresh.parts.has(text)) notRead(after.key, 'unknown')
  return reading
}
