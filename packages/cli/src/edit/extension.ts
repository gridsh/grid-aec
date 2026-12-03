/**
 * An extension built across a side of the building (WRT-108, `grid_add_extension`): "a 3 m rear
 * extension, full width, knocked through to the kitchen".
 *
 * The side is the run of straight outside walls of one floor whose rooms face that way, on the
 * outermost line (the longest unbroken run there). Its two ends are the walls square to it that
 * meet it: a party wall (`separating`, C23) is measured to its centre line, any other wall to its
 * outer face, and a run with no wall at an end to that end. The extension takes the full width
 * between them unless a width is given, placed against one end (`from`, `distance`); a width that
 * runs past an end is refused, naming that end and by how much.
 *
 * Depth is measured out from the old wall's outside face to the new end wall's outside face. A
 * wall the extension ends on (a party wall, or the building's own side wall) is carried out to
 * the new end wall, or, when it rises through floors (C19), carried on this floor by a new piece
 * of it; elsewhere the extension builds its own side wall. Its new walls take the thickness asked
 * for, else the old outside wall's. The old walls along the run are cut where the extension
 * starts and ends; what it covers is knocked through (a dividing line, its doors and windows taken
 * out) or kept (an inside wall, its doors and windows kept between the rooms).
 *
 * Its roof (LVL-6, LVL-31): on a floor that states none, its own roof over the new room alone, at
 * its walls' height. A floor holds one roof: where its floor's roof stands over all of it, that
 * roof is set over the rooms it stood over, so it keeps its shape, and the extension takes Grid's
 * flat roof beside it; a sloped one is refused there.
 *
 * Pure: a survey in, a patch out, or `EditRefused` with nothing written.
 */
import { dot, floorOf, indexPlan, metresText, planFloors, signedArea, tolerance, wallAxis, wallSides, type Vec2, type Wall } from '@ongrid/floorplan/geometry'
import { english, joined, name, num, said, type MessageKey, type Said, type Value } from '@ongrid/floorplan/messages'
import { DEFAULT_FLOOR_ID, heightStated, statedWall, wallWithEnds, type Roof } from '@ongrid/floorplan/types/floorplan'
import type { Survey } from '../quantities/survey'
import { emptyPatch, type Direction, type OpeningChange, type Patch, type PartList, type RoomChange } from './edits'
import { freshId, piecesBeside, usedIds } from './merge'
import { EditRefused } from './refused'
import { COMPASS, r3 } from './seat'
import { facing, OPPOSITE } from './split'

export const OLD_WALL = ['open', 'keep'] as const
export type OldWall = (typeof OLD_WALL)[number]
export const EXTENSION_ROOFS = ['flat', 'mono-pitch', 'gable', 'hip'] as const
export type ExtensionRoof = (typeof EXTENSION_ROOFS)[number]

export interface ExtensionRequest {
  readonly side: Direction
  /** Out from the old wall's outside face to the new end wall's outside face, in metres. */
  readonly depth: number
  /** Along the side, between the outside faces of its sides (a party wall's centre line); full width when left out. */
  readonly width?: number
  /** The end of the side it stands against, a compass word across the side, and how far from it. */
  readonly from?: Direction
  readonly distance?: number
  readonly floor?: string
  readonly id?: string
  readonly name?: string
  readonly use?: string
  readonly thickness?: number
  readonly oldWall?: OldWall
  readonly openingWidth?: number
  readonly doorWidth?: number
  readonly roof?: ExtensionRoof
  readonly pitch?: number
}

type Pair = [number, number]
type RawRecord = Record<string, unknown>

/** rooms text's own height of a new door, as `grid_add_opening` and `grid_add_room` give it. */
const DOOR_HEIGHT = 2.1

const refuse = (key: MessageKey, values?: Record<string, Value>): never => {
  throw new EditRefused(english(said(key, values)))
}
const m = (value: number): Value => num(metresText(value))
const names = (ids: readonly string[]): Value => joined(ids.map((id) => name(id)), 'join.comma', 'join.and')

/** The way along the side, and the compass words of its low and high ends. */
function across(side: Direction): { u: Vec2; low: Direction; high: Direction } {
  return side === 'north' || side === 'south' ? { u: { x: 1, y: 0 }, low: 'west', high: 'east' } : { u: { x: 0, y: 1 }, low: 'south', high: 'north' }
}

interface RunWall {
  readonly wall: Wall
  readonly lo: number
  readonly hi: number
}

interface End {
  /** Where the side ends, along it: a party wall's centre line, another wall's outer face, or the run's end. */
  readonly face: number
  /** The wall square to the side the run ends on, with its centre line along the side. */
  readonly wall: Wall | null
  readonly centre: number
}

/** The wall square to the run that meets it at `at`, on the inside of its line, or none. */
function endWall(walls: readonly Wall[], u: Vec2, n: Vec2, line: number, reach: number, at: number, outward: number): End {
  let best: { wall: Wall; centre: number } | null = null
  for (const wall of walls) {
    if (wall.arc !== undefined || wall.virtual === true || wall.railing === true) continue
    const axis = wallAxis(wall)
    if (axis.length === 0 || Math.abs(dot(axis.dir, u)) > tolerance('parallel')) continue
    const centre = dot(axis.start, u)
    if (Math.abs(centre - at) > wall.thickness / 2 + tolerance('gap')) continue
    const outer = Math.max(dot(axis.start, n), dot(axis.end, n))
    const inner = Math.min(dot(axis.start, n), dot(axis.end, n))
    if (outer < line - reach - tolerance('gap') || inner >= line) continue
    if (best === null || Math.abs(centre - at) < Math.abs(best.centre - at)) best = { wall, centre }
  }
  if (best === null) return { face: at, wall: null, centre: at }
  const face = best.wall.kind === 'separating' ? best.centre : best.centre + (outward * best.wall.thickness) / 2
  return { face, wall: best.wall, centre: best.centre }
}

/** How an end of the side is said: at a party wall, at a wall, or at the end of the run's wall. */
function endSaid(end: End, run: readonly RunWall[], low: boolean): Said {
  if (end.wall === null) return said('edit.extension.end.bare', { wall: name((low ? run[0]! : run[run.length - 1]!).wall.id) })
  return said(end.wall.kind === 'separating' ? 'edit.extension.end.party' : 'edit.extension.end.wall', { wall: name(end.wall.id) })
}

/** A wall's record as its file states it, its ends set (a face kept on its face, HND-11). */
function placed(wall: Wall, start: Pair, end: Pair, keepIdentity: boolean): RawRecord {
  const stated = { ...(statedWall(wall) as RawRecord) }
  if (!keepIdentity) delete stated['identity']
  return wallWithEnds(stated, { start, end })
}

export function addExtension(survey: Survey, request: ExtensionRequest): Patch {
  const plan = survey.plan
  const floors = planFloors(plan)
  const floorId = request.floor ?? ([...floors].sort((a, b) => Math.abs(a.level) - Math.abs(b.level) || b.level - a.level)[0]?.id ?? DEFAULT_FLOOR_ID)
  const floor = floors.find((f) => f.id === floorId)
  if (floor === undefined) refuse('edit.extension.noFloor', { floor: name(floorId), known: names(floors.map((f) => f.id)) })
  const stated = plan.floors?.find((f) => f.id === floorId)
  if (stated?.outline !== undefined) refuse('edit.extension.outline', { floor: name(floorId) })
  const side = request.side
  const n = COMPASS[side]
  const { u, low: lowWord, high: highWord } = across(side)
  const P = (a: number, b: number): Pair => [r3(a * u.x + b * n.x), r3(a * u.y + b * n.y)]
  const onFloor = plan.walls.filter((w) => floorOf(w) === floorId)
  const index = indexPlan(plan)

  // The run: outside walls whose rooms face this side, on the outermost line.
  const facingWalls = new Map<string, Wall>()
  for (const room of survey.rooms) {
    const record = plan.rooms.find((r) => r.id === room.facts.id)
    if (record === undefined || floorOf(record) !== floorId) continue
    for (const edge of room.edges) {
      const wall = edge.wall
      if (wall === null || wall.arc !== undefined || wall.virtual === true || wall.railing === true || wall.kind === 'separating') continue
      if (facing(edge) !== side || wallSides(index, wall.id)?.worked !== 'exterior') continue
      facingWalls.set(wall.id, wall)
    }
  }
  if (facingWalls.size === 0) refuse('edit.extension.noSide', { floor: name(floorId), side })
  const lineOf = (wall: Wall): number => dot(wallAxis(wall).start, n)
  const line = Math.max(...[...facingWalls.values()].map(lineOf))
  const onLine = [...facingWalls.values()]
    .filter((w) => Math.abs(lineOf(w) - line) <= tolerance('gap'))
    .map((wall): RunWall => {
      const axis = wallAxis(wall)
      const a = dot(axis.start, u)
      const b = dot(axis.end, u)
      return { wall, lo: Math.min(a, b), hi: Math.max(a, b) }
    })
    .sort((a, b) => a.lo - b.lo)
  const groups: RunWall[][] = []
  for (const w of onLine) {
    const last = groups[groups.length - 1]
    if (last !== undefined && w.lo <= Math.max(...last.map((x) => x.hi)) + tolerance('gap')) last.push(w)
    else groups.push([w])
  }
  const run = groups.reduce((best, g) => (g[g.length - 1]!.hi - g[0]!.lo > best[best.length - 1]!.hi - best[0]!.lo ? g : best))
  const runLo = run[0]!.lo
  const runHi = Math.max(...run.map((w) => w.hi))
  const tw = Math.max(...run.map((w) => w.wall.thickness))
  const lowEnd = endWall(onFloor, u, n, line, tw / 2, runLo, -1)
  const highEnd = endWall(onFloor, u, n, line, tw / 2, runHi, 1)
  const host = run[0]!.wall

  // Its place along the side.
  const guessed: string[] = []
  const A = lowEnd.face
  const B = highEnd.face
  const t = request.thickness ?? host.thickness
  let lo: number
  let hi: number
  if (request.width === undefined) {
    if (request.from !== undefined || request.distance !== undefined) refuse('edit.extension.fromNeedsWidth')
    lo = A
    hi = B
    guessed.push(english(said('edit.extension.guessed.full', { low: endSaid(lowEnd, run, true), high: endSaid(highEnd, run, false), width: m(B - A) })))
  } else {
    const width = request.width
    if (request.from !== undefined && request.from !== lowWord && request.from !== highWord) refuse('edit.extension.fromAcross', { side, low: lowWord, high: highWord })
    const party = [lowEnd, highEnd].filter((e) => e.wall?.kind === 'separating')
    const from = request.from ?? (party.length === 1 ? (party[0] === lowEnd ? lowWord : highWord) : null)
    const d = request.distance ?? 0
    if (from === null) {
      if (request.distance !== undefined) refuse('edit.extension.distanceNeedsFrom', { low: lowWord, high: highWord })
      lo = (A + B) / 2 - width / 2
      hi = lo + width
      guessed.push(english(said('edit.extension.guessed.centred', { side, low: lowWord, high: highWord })))
    } else if (from === lowWord) {
      lo = A + d
      hi = lo + width
      if (request.from === undefined) guessed.push(english(said('edit.extension.guessed.party', { end: lowWord, wall: name(lowEnd.wall!.id) })))
    } else {
      hi = B - d
      lo = hi - width
      if (request.from === undefined) guessed.push(english(said('edit.extension.guessed.party', { end: highWord, wall: name(highEnd.wall!.id) })))
    }
    const over: string[] = []
    if (lo < A - tolerance('gap')) over.push(english(said('edit.extension.pastEnd', { end: lowWord, by: m(A - lo), side, at: endSaid(lowEnd, run, true) })))
    if (hi > B + tolerance('gap')) over.push(english(said('edit.extension.pastEnd', { end: highWord, by: m(hi - B), side, at: endSaid(highEnd, run, false) })))
    if (over.length > 0) throw new EditRefused(`${over.join(' ')} ${english(said('edit.extension.fits', { side, width: m(B - A) }))}`)
  }
  if (!(request.depth > t)) refuse('edit.extension.tooShallow', { depth: m(request.depth), thickness: m(t) })

  // Where its walls stand: its ends on the walls there, else its own side walls; its end wall out at the depth.
  const meetsLow = lowEnd.wall !== null && Math.abs(lo - A) <= tolerance('gap')
  const meetsHigh = highEnd.wall !== null && Math.abs(hi - B) <= tolerance('gap')
  const sLo = meetsLow ? lowEnd.centre : lo + t / 2
  const sHi = meetsHigh ? highEnd.centre : hi - t / 2
  const far = line + tw / 2 + request.depth - t / 2
  const outer = line + tw / 2
  const insideWidth = sHi - sLo - (meetsLow ? lowEnd.wall!.thickness : t) / 2 - (meetsHigh ? highEnd.wall!.thickness : t) / 2
  if (!(insideWidth > 0)) refuse('edit.extension.tooNarrow', { width: m(hi - lo), thickness: m(t) })

  // Nothing may stand where it goes.
  for (const room of survey.rooms) {
    const record = plan.rooms.find((r) => r.id === room.facts.id)
    if (record === undefined || floorOf(record) !== floorId || room.polygon.length < 3) continue
    const us = room.polygon.map((p) => dot(p, u))
    const ns = room.polygon.map((p) => dot(p, n))
    const alongOverlap = Math.min(hi, Math.max(...us)) - Math.max(lo, Math.min(...us))
    const outOverlap = Math.min(far + t / 2, Math.max(...ns)) - Math.max(outer, Math.min(...ns))
    if (alongOverlap > tolerance('gap') && outOverlap > tolerance('gap')) refuse('edit.extension.taken', { room: name(room.facts.name) })
  }

  const used = usedIds(survey)
  const id = freshId(used, request.id ?? 'extension')
  if (request.id !== undefined && id !== request.id) refuse('edit.extension.idTaken', { id: name(request.id) })
  used.add(id)
  const roomName = request.name ?? 'Extension'
  const oldWall = request.oldWall ?? 'open'
  if (request.oldWall === undefined) guessed.push(english(said('edit.extension.guessed.open')))
  if (oldWall === 'open' && request.openingWidth !== undefined) refuse('edit.extension.openingNeedsKeep')

  const said_: string[] = []
  const notKept: string[] = []
  const walls = new Map<string, { start?: Pair; end?: Pair }>()
  const openings = new Map<string, OpeningChange>()
  const removeOpenings = new Set<string>()
  const removeWalls = new Set<string>()
  const addWalls: RawRecord[] = []
  const addOpenings: RawRecord[] = []
  const rooms = new Map<string, RoomChange>()
  const height = heightStated(host) ? { height: host.height } : {}
  const onFloorKey = host.floor !== undefined ? { floor: host.floor } : {}

  // The walls it ends on, carried out to its end wall (on this floor only, for a wall through floors).
  const extended: string[] = []
  const sideWall = (end: End, meets: boolean, s: number, suffix: Direction): string => {
    if (meets) {
      const wall = end.wall!
      const axis = wallAxis(wall)
      const startOut = dot(axis.start, n) >= dot(axis.end, n)
      const tip = startOut ? axis.start : axis.end
      if (dot(tip, n) >= far - tolerance('gap')) return wall.id
      const to = P(end.centre, far)
      if (wall.through !== undefined) {
        const piece = freshId(used, `${wall.id}-${id}`)
        used.add(piece)
        const record = placed(wall, [r3(tip.x), r3(tip.y)], to, false)
        delete record['through']
        addWalls.push({ ...record, id: piece })
        said_.push(english(said('edit.extension.piece', { wall: name(wall.id), piece: name(piece) })))
        extended.push(piece)
        return piece
      }
      const grown = Math.hypot(to[0] - tip.x, to[1] - tip.y)
      walls.set(wall.id, startOut ? { start: to } : { end: to })
      // Openings are placed from the wall's start: a start carried out carries them with it.
      if (startOut) for (const o of plan.openings) if (o.wall === wall.id) openings.set(o.id, { offset: r3(o.offset + grown) })
      extended.push(wall.id)
      return wall.id
    }
    const wid = freshId(used, `${id}-${suffix}`)
    used.add(wid)
    addWalls.push({ id: wid, start: P(s, line), end: P(s, far), thickness: t, ...height, kind: 'exterior', ...onFloorKey })
    return wid
  }
  const loWall = sideWall(lowEnd, meetsLow, sLo, lowWord)
  const hiWall = sideWall(highEnd, meetsHigh, sHi, highWord)
  const farId = freshId(used, `${id}-${side}`)
  used.add(farId)
  addWalls.push({ id: farId, start: P(sLo, far), end: P(sHi, far), thickness: t, ...height, kind: 'exterior', ...onFloorKey })
  const ownWalls = [loWall, farId, hiWall].filter((w) => !extended.includes(w) && !(w === lowEnd.wall?.id || w === highEnd.wall?.id))

  // The old walls along the run, cut where it starts and ends; what it covers knocked through or kept.
  const covered: { id: string; lo: number; hi: number; wall: Wall; s0: number; dir: number }[] = []
  const coveredRooms = new Set<string>()
  const inStretch: string[] = []
  const windowsOut: string[] = []
  let way = false
  for (const r of run) {
    const wall = r.wall
    if (r.hi <= sLo + tolerance('lineInside') || r.lo >= sHi - tolerance('lineInside')) continue
    const axis = wallAxis(wall)
    const s0 = dot(axis.start, u)
    const dir = dot(axis.dir, u) > 0 ? 1 : -1
    const toS = (along: number): number => (along - s0) * dir
    const cuts = [r.lo, ...[sLo, sHi].filter((c) => c - r.lo > tolerance('lineInside') && r.hi - c > tolerance('lineInside')), r.hi]
    const spans = cuts.slice(0, -1).map((a, i) => ({ a, b: cuts[i + 1]! })).map(({ a, b }) => {
      const sa = toS(a)
      const sb = toS(b)
      return { lo: Math.min(sa, sb), hi: Math.max(sa, sb), inside: (a + b) / 2 > sLo && (a + b) / 2 < sHi }
    }).sort((x, y) => x.lo - y.lo)
    const longest = spans.reduce((best, p, i) => (p.hi - p.lo > spans[best]!.hi - spans[best]!.lo ? i : best), 0)
    const pieces = spans.map((p, i) => {
      if (i === longest) return { ...p, id: wall.id }
      const pid = freshId(used, `${wall.id}-${'abc'[i]}`)
      used.add(pid)
      return { ...p, id: pid }
    })
    const at = (s: number): Pair => [r3(axis.start.x + axis.dir.x * s), r3(axis.start.y + axis.dir.y * s)]
    removeWalls.add(wall.id)
    for (const p of pieces) {
      const record = placed(wall, at(p.lo), at(p.hi), p.id === wall.id)
      const change = !p.inside ? {} : oldWall === 'open' ? { kind: 'interior', virtual: true } : { kind: 'interior' }
      addWalls.push({ ...record, id: p.id, ...change })
      if (p.inside) covered.push({ id: p.id, lo: s0 + dir * p.lo, hi: s0 + dir * p.hi, wall, s0, dir })
    }
    // The rooms that named the wall name its pieces beside them.
    for (const room of survey.rooms) {
      const listed = plan.rooms.find((x) => x.id === room.facts.id)!.boundary
      const k = listed.indexOf(wall.id)
      if (k < 0) continue
      coveredRooms.add(room.facts.name)
      if (pieces.length > 1) rooms.set(room.facts.id, { boundary: [...listed.slice(0, k), ...piecesBeside(room, wall, pieces), ...listed.slice(k + 1)] })
    }
    // Its openings: on their piece; in what it covers, taken out or kept; across a cut, refused.
    for (const o of plan.openings) {
      if (o.wall !== wall.id) continue
      const home = pieces.find((p) => p.lo - tolerance('gap') <= o.offset && o.offset + o.width <= p.hi + tolerance('gap'))
      if (home === undefined) refuse('edit.extension.cutOpening', { opening: name(o.id), wall: name(wall.id) })
      // A window kept between two rooms would look into the extension, a fault: it goes with the outside.
      if (home!.inside && (oldWall === 'open' || o.type === 'window')) {
        removeOpenings.add(o.id)
        ;(oldWall === 'open' ? inStretch : windowsOut).push(o.id)
        continue
      }
      if (home!.inside) {
        inStretch.push(o.id)
        way = true
      }
      if (home!.id !== wall.id || home!.lo !== 0) openings.set(o.id, { wall: home!.id, offset: r3(o.offset - home!.lo) })
    }
  }
  const coveredSorted = [...covered].sort((a, b) => a.lo - b.lo)

  // A way through the kept wall.
  if (oldWall === 'keep') {
    const width = request.openingWidth ?? 0
    if (width > 0) {
      const piece = coveredSorted.reduce((best, p) => (Math.abs(p.hi - p.lo) > Math.abs(best.hi - best.lo) ? p : best))
      const length = Math.abs(piece.hi - piece.lo)
      const offset = r3(length / 2 - width / 2)
      const kept = plan.openings.filter((o) => inStretch.includes(o.id))
      const ownOffset = (o: { id: string; offset: number }): number => openings.get(o.id)?.offset ?? o.offset
      const clash = kept.some((o) => (openings.get(o.id)?.wall ?? o.wall) === piece.id && ownOffset(o) < offset + width && offset < ownOffset(o) + o.width)
      if (width > length || clash) refuse('edit.extension.openingFits', { width: m(width), wall: name(piece.id) })
      const oid = freshId(used, `pass-${id}`)
      used.add(oid)
      addOpenings.push({ id: oid, wall: piece.id, type: 'opening', offset, width, sill: 0, height: Math.min(DOOR_HEIGHT, piece.wall.height) })
      said_.push(english(said('edit.extension.opening', { opening: name(oid), width: m(width) })))
      way = true
    }
    if (!way) refuse('edit.extension.keepNoWay')
  }

  // A door in its end wall, to the outside.
  const doorWidth = request.doorWidth ?? 0
  if (doorWidth > 0) {
    const length = sHi - sLo
    if (doorWidth > insideWidth) refuse('edit.extension.doorFits', { width: m(doorWidth), inside: m(insideWidth) })
    const did = freshId(used, `door-${id}`)
    used.add(did)
    addOpenings.push({ id: did, wall: farId, type: 'door', offset: r3(length / 2 - doorWidth / 2), width: doorWidth, sill: 0, height: Math.min(DOOR_HEIGHT, host.height) })
    said_.push(english(said('edit.extension.door', { door: name(did), width: m(doorWidth) })))
  }

  // The new room, counter-clockwise: its sides, its end wall, then the old wall's pieces back along the run.
  let boundary = [loWall, farId, hiWall, ...[...coveredSorted].reverse().map((p) => p.id)]
  const corners = [P(sLo, line), P(sLo, far), P(sHi, far), P(sHi, line)].map(([x, y]) => ({ x, y }))
  if (signedArea(corners) < 0) boundary = [...boundary].reverse()
  const addRooms: RawRecord[] = [{ id, name: roomName, ...(request.use !== undefined ? { use: request.use } : {}), boundary, ...onFloorKey }]

  // Its roof.
  const shape = request.roof ?? 'flat'
  if (shape === 'flat' && request.pitch !== undefined) refuse('edit.extension.pitchFlat')
  if (shape !== 'flat' && request.pitch === undefined) refuse('edit.extension.pitchNeeded', { shape })
  const eaves = host.height
  const parts = new Map<PartList, ReadonlyMap<string, Readonly<Record<string, unknown>>>>()
  const lists = new Map<string, { remove: ReadonlySet<string>; add: readonly RawRecord[] }>()
  const roofSaid: string[] = []
  const floorChanges = new Map<string, Readonly<Record<string, unknown>>>()
  const floorRoof = stated?.roof
  if (floorRoof === undefined) {
    const roof: Roof = {
      shape,
      eaves,
      ...(request.pitch !== undefined ? { pitch: request.pitch } : {}),
      ...(shape === 'mono-pitch' ? { highSide: OPPOSITE[side] } : {}),
      over: { rooms: [id] },
    }
    if (stated !== undefined) floorChanges.set(floorId, { roof })
    else lists.set('floors', { remove: new Set(), add: [{ id: floor!.id, name: floor!.name, level: floor!.level, roof }] })
    roofSaid.push(english(said(shape === 'flat' ? 'edit.extension.roof.flat' : shape === 'mono-pitch' ? 'edit.extension.roof.mono' : 'edit.extension.roof.sloped', { shape, eaves: m(eaves), pitch: num(String(request.pitch ?? 0)) })))
  } else {
    if (shape !== 'flat') refuse('edit.extension.oneRoof', { floor: name(floorId) })
    if (floorRoof.over === undefined) {
      const before = plan.rooms.filter((r) => floorOf(r) === floorId).map((r) => r.id)
      floorChanges.set(floorId, { roof: { ...floorRoof, over: { rooms: before } } })
      roofSaid.push(english(said('edit.extension.roof.beside', { floor: name(floorId), eaves: m(eaves) })))
    } else if (typeof floorRoof.over === 'object' && floorRoof.over.rooms !== undefined) {
      roofSaid.push(english(said('edit.extension.roof.beside', { floor: name(floorId), eaves: m(eaves) })))
    } else {
      roofSaid.push(english(said('edit.extension.roof.under', { floor: name(floorId) })))
    }
  }

  // The floors over it stand back from it as meant (C19), so none is said to be set back by mistake.
  const over = (plan.floors ?? []).filter((f) => f.level > floor!.level && f.overhang === undefined).map((f) => f.id)
  for (const f of over) floorChanges.set(f, { overhang: 'meant' })
  if (over.length > 0) roofSaid.push(english(said('edit.extension.setBack', { floors: names(over) })))
  if (floorChanges.size > 0) parts.set('floors', floorChanges)

  // What it says.
  const where = request.width === undefined
    ? said('edit.extension.place.full', { low: endSaid(lowEnd, run, true), high: endSaid(highEnd, run, false) })
    : said('edit.extension.place.part', { width: m(hi - lo) })
  const lines = [
    english(said('edit.extension.room', { room: name(roomName), width: m(insideWidth), depth: m(request.depth - t), side, floor: name(floorId), where })),
    ...(ownWalls.length > 0
      ? [english(said(request.thickness === undefined ? 'edit.extension.walls.as' : 'edit.extension.walls.given', { walls: names(ownWalls), thickness: m(t), wall: name(host.id) }))]
      : []),
    ...(extended.length > 0 ? [english(said('edit.extension.extended', { walls: names(extended), depth: m(request.depth) }))] : []),
    english(said(oldWall === 'open' ? 'edit.extension.open' : 'edit.extension.keep', { walls: names(coveredSorted.map((p) => p.id)), rooms: names([...coveredRooms]) })),
    ...(inStretch.length > 0 ? [english(said(oldWall === 'open' ? 'edit.extension.removed' : 'edit.extension.kept', { openings: names(inStretch) }))] : []),
    ...(windowsOut.length > 0 ? [english(said('edit.extension.windowsOut', { openings: names(windowsOut) }))] : []),
    ...said_,
    ...roofSaid,
  ]
  if (doorWidth > 0) guessed.push(english(said('edit.extension.guessed.swing')))
  const patch = emptyPatch(lines)
  return {
    ...patch,
    walls,
    openings,
    removeOpenings,
    rooms,
    guessed,
    notKept,
    removeWalls,
    addWalls,
    addRooms,
    addOpenings,
    ...(parts.size > 0 ? { parts } : {}),
    ...(lists.size > 0 ? { lists } : {}),
  }
}
