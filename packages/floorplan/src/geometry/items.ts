/**
 * Fixtures on the plan (CNT-12, C6): where each stands, what it covers, how it is drawn and what
 * is worth a look about it.
 *
 * CNT-11 decided the shape of a placed item and that this version holds fixed fixtures only: a
 * toilet, a basin, a shower, a bath and a kitchen run. A fixture is never a wall and never a
 * room. It adds no floor area and closes no outline; the room it stands in is found from the
 * outlines, never named, and it takes from that room only the floor it stands on (`free floor`).
 *
 * Every size is the author's. A symbol is drawn inside the footprint the plan states, in
 * proportions of it, so whatever the size the drawing is to scale. The proportions are Grid's own
 * way of drawing and say nothing about how big a fixture should be.
 *
 * Pure: a plan in, shapes and issues out.
 */

import type { Item, ItemKind } from '../types/floorplan'
import type { Said, Value } from '../messages/say'
import { english, joined, name, num, said } from '../messages/say'
import { pointSaid, withSaid } from './issueWords'
import type { FloorPlan, PlanIndex, Room, Wall } from './plan'
import { openingsOf } from './plan'
import { floorOf, planFloors } from './floors'
import type { Vec2 } from './vec2'
import { area } from './vec2'
import { tryRoomShape, type RoomShape } from './room'
import { roomZones } from './zones'
import { pointInPolygon } from './innerPoint'
import { intersectionArea, ringOf, union } from './polygons'
import { limit, tolerance } from './tolerances'
import { wallPlanSlices, wallSlicePolygon } from './wall'
import { nearestFloorId } from './levels'
import { metresText } from './rounding'
import type { Issue } from './validate'
import { ITEM_KIND_DEFINITIONS, isInsetKind, isItemKind, isOwnItemKind, isPointKind, itemKindDefinition, itemKinds, liesUnderfoot, standsOutdoor, takesFloor, type ItemBlock, type ItemSymbol, type SymbolPen } from './itemKinds'
import { BUILT_IN_ITEMS, builtInItem } from '../library/builtIn'
import { likelyId } from '../types/nearest'
import { sameSeatingSet, seatingSets, setClearanceZones } from './seatingSets'
import { hollowFault, hollowOverflows, isHollow, itemHollow, type Hollow } from './hollows'
import { boxCorners, runBoxes, runFootprint, runUnitLines, runWorktop, turnsCorners, type RunBox } from './kitchenRuns'

export { ITEM_KINDS, type Item, type ItemKind } from '../types/floorplan'
export { isItemKind, type ItemBlock, type ItemSymbol } from './itemKinds'

// ── How high it is ───────────────────────────────────────────────────────────────────────────

/** CNT-55: metres from the floor of its room to the item's underside: its `elevation`, else 0. */
export function itemElevation(item: Pick<Item, 'elevation'>): number {
  return item.elevation !== undefined && item.elevation > 0 ? item.elevation : 0
}

/** CNT-55: metres from the floor of its room to the item's top: its elevation and its height. */
export function itemTop(item: Pick<Item, 'elevation' | 'height'>): number {
  return itemElevation(item) + item.height
}

/**
 * CNT-55: whether the item hangs above the plan's cut (its underside `itemRaised` or more above
 * the floor, a wall unit, a hood): it is drawn dashed, takes no floor, and stands in no clear
 * floor another keeps.
 */
export function isRaised(item: Pick<Item, 'elevation'>): boolean {
  return itemElevation(item) >= tolerance('itemRaised')
}

/** CNT-55: how far two items' heights meet, in metres: 0 when one is wholly above the other. */
function heightsMeet(a: Item, b: Item): number {
  return Math.min(itemTop(a), itemTop(b)) - Math.max(itemElevation(a), itemElevation(b))
}

/** What a person calls each of Grid's own kinds, in a sentence (`itemKindWord` for any kind). */
export const ITEM_KIND_WORDS: Readonly<Record<ItemKind, string>> = Object.fromEntries(ITEM_KIND_DEFINITIONS.map((d) => [d.kind, d.word])) as Record<ItemKind, string>

/** An item's name starting a line: its kind, then its id (`itemNounSaid`, in English). */
export function itemNoun(item: Pick<Item, 'id' | 'kind' | 'label'>): string {
  return english(itemNounSaid(item))
}

/**
 * CNT-13: an item named inside a sentence: its kind and id, `kitchen run "k1"`, with the label
 * first when the plan states one, `"Table 2" (kitchen run "t2")`. Both are the plan's own words,
 * so both are quoted. In English; `itemNameSaid` by its key and values.
 */
export function itemName(item: Pick<Item, 'id' | 'kind' | 'label'>): string {
  return english(itemNameSaid(item))
}

/** `itemNoun` by its key and values (MSG-11). */
export function itemNounSaid(item: Pick<Item, 'id' | 'kind'>): Said {
  return said(`issue.part.Item.${isOwnItemKind(item.kind) ? item.kind : 'item'}`, { id: name(item.id) })
}

/** `itemName` by its key and values (MSG-11). */
export function itemNameSaid(item: Pick<Item, 'id' | 'kind' | 'label'>): Said {
  const kind = said(`issue.part.item.${isOwnItemKind(item.kind) ? item.kind : 'item'}`, { id: name(item.id) })
  return item.label === undefined || item.label.trim() === '' ? kind : said('issue.part.labelled', { label: name(item.label), kind })
}

/** A length in metres, as a figure: the sentence writes the unit. */
const m = (value: number): Value => num(metresText(value))

// ── Where it stands ──────────────────────────────────────────────────────────────────────────

/** The item's own axes: `across` along its width, left to right seen from its front, `front` from its back to its front. */
interface Frame {
  readonly at: Vec2
  readonly across: Vec2
  readonly front: Vec2
  readonly width: number
  readonly depth: number
  /**
   * CNT-62: the curve it is bent to, when it is: `radius` to its middle line and `side`, -1 with
   * the centre behind it, 1 with the centre in front of it.
   */
  readonly curve?: { readonly radius: number; readonly side: 1 | -1 }
}

function frameOf(item: Item): Frame {
  const turn = ((item.turn ?? 0) * Math.PI) / 180
  const cos = Math.cos(turn)
  const sin = Math.sin(turn)
  return {
    at: { x: item.at[0], y: item.at[1] },
    across: { x: cos, y: sin },
    front: { x: -sin, y: cos },
    width: item.size[0],
    depth: item.size[1],
    ...(item.curve === undefined ? {} : { curve: { radius: item.curve.radius, side: item.curve.centre === 'front' ? 1 : -1 } })
  }
}

/**
 * A point given in shares of the item: `u` from -0.5 (its left) to 0.5, `v` from -0.5 (its back)
 * to 0.5 (its front). CNT-62: on a curved item `u` runs along its curve and `v` across it, so a
 * share of its width is a share of its length along its middle line.
 */
function point(f: Frame, u: number, v: number): Vec2 {
  let a = u * f.width
  let b = v * f.depth
  if (f.curve !== undefined) {
    const { radius, side } = f.curve
    const turn = a / radius
    // From the curve's centre, `radius` behind (or in front of) its middle, out to the point.
    const out = radius - side * b
    a = out * Math.sin(turn)
    b = side * (radius - out * Math.cos(turn))
  }
  return { x: f.at.x + f.across.x * a + f.front.x * b, y: f.at.y + f.across.y * a + f.front.y * b }
}

/**
 * CNT-62: the points along a line of the item at `v`, from `u0` to `u1`: its two ends when it is
 * straight; on a curved item one more at every `arcStep` it turns, so the line follows the curve.
 */
function along(f: Frame, v: number, u0: number, u1: number): Vec2[] {
  const steps = f.curve === undefined ? 1 : Math.max(1, Math.ceil((Math.abs(u1 - u0) * f.width) / f.curve.radius / tolerance('arcStep')))
  const out: Vec2[] = []
  for (let i = 0; i <= steps; i++) out.push(point(f, u0 + ((u1 - u0) * i) / steps, v))
  return out
}

/** A box between two corners in shares of the item, counter-clockwise, its long sides following a curve. */
function boxOf(f: Frame, u0: number, v0: number, u1: number, v1: number): Vec2[] {
  return [...along(f, v0, u0, u1), ...along(f, v1, u1, u0)]
}

/**
 * The floor an item covers: its four corners, counter-clockwise, back left first. CNT-62: a curved
 * item's back and front follow its curve, a point at every `arcStep` it turns.
 */
export function itemFootprint(item: Item): Vec2[] {
  // CNT-73: a run that turns corners covers the floor round all its legs.
  if (turnsCorners(item)) return runFootprint(item)
  return boxOf(frameOf(item), -0.5, -0.5, 0.5, 0.5)
}

/**
 * CNT-62: the floor an item covers as convex pieces, for the checks that measure how far two
 * shapes reach into each other: its footprint when it is straight; a curved item's footprint cut
 * across at every `arcStep` it turns.
 */
export function itemPieces(item: Item): Vec2[][] {
  // CNT-73: a run that turns corners, one straight box a leg.
  if (turnsCorners(item)) return runBoxes(item).map(boxCorners)
  const f = frameOf(item)
  if (f.curve === undefined) return [itemFootprint(item)]
  const back = along(f, -0.5, -0.5, 0.5)
  const front = along(f, 0.5, -0.5, 0.5)
  const pieces: Vec2[][] = []
  for (let i = 0; i + 1 < back.length; i++) pieces.push([back[i]!, back[i + 1]!, front[i + 1]!, front[i]!])
  return pieces
}

/** CNT-62: how far two items reach into each other, by their convex pieces: the deepest of any two. */
function itemsPenetration(a: readonly (readonly Vec2[])[], b: readonly (readonly Vec2[])[]): number {
  let deepest = 0
  for (const p of a) for (const q of b) deepest = Math.max(deepest, convexPenetration(p, q))
  return deepest
}

/**
 * CNT-62: what is wrong with the curve an item is bent to, or null when it can be drawn: its
 * inner side must stay short of the curve's centre (`radius` more than half its depth), and its
 * length along its middle line must not run past a whole turn.
 */
export function itemCurveFault(item: Pick<Item, 'size' | 'curve'>): 'tight' | 'past-turn' | null {
  if (item.curve === undefined) return null
  if (!(item.curve.radius > item.size[1] / 2)) return 'tight'
  if (item.size[0] / item.curve.radius > 2 * Math.PI) return 'past-turn'
  return null
}

/**
 * CNT-62: the stools along an item's front (`stools`), each a circle `stoolSize` across, its back
 * at the item's front, spread evenly along its length. Empty for an item that states none.
 */
export function itemStools(item: Item): Vec2[][] {
  const count = item.stools ?? 0
  if (count === 0) return []
  const f = frameOf(item)
  const size = limit('stoolSize')
  const v = 0.5 + size / 2 / f.depth
  const out: Vec2[][] = []
  for (let i = 0; i < count; i++) {
    const u = -0.5 + (i + 0.5) / count
    const middle = point(f, u, v)
    const ring: Vec2[] = []
    const steps = 16
    for (let k = 0; k < steps; k++) {
      const t = (2 * Math.PI * k) / steps
      ring.push({ x: middle.x + (size / 2) * Math.cos(t), y: middle.y + (size / 2) * Math.sin(t) })
    }
    out.push(ring)
  }
  return out
}

/** The room an item stands in: the smallest room on its floor whose floor holds the item's middle, or null. */
export function itemRoom(item: Item, rooms: readonly { readonly room: Room; readonly shape: RoomShape }[]): Room | null {
  const at = { x: item.at[0], y: item.at[1] }
  const floor = floorOf(item)
  let best: { room: Room; area: number } | null = null
  for (const { room, shape } of rooms) {
    if (floorOf(room) !== floor) continue
    if (!pointInPolygon(at, shape.polygon, shape.holes)) continue
    const size = area(shape.polygon)
    if (best === null || size < best.area) best = { room, area: size }
  }
  return best?.room ?? null
}

/**
 * Every room of the plan whose outline closes, with its shape. Broken rooms are left out, and so
 * are zones (CNT-8): a fixture stands in the room, whichever of its zones it is in.
 */
export function roomShapes(index: PlanIndex, broken: ReadonlySet<string> = new Set()): { room: Room; shape: RoomShape }[] {
  const zones = roomZones(index)
  return index.plan.rooms.flatMap((room) => {
    if (broken.has(room.id) || zones.zoneOf.has(room.id)) return []
    const shape = tryRoomShape(room, index)
    return shape === null ? [] : [{ room, shape }]
  })
}

// ── How it is drawn ──────────────────────────────────────────────────────────────────────────

/** The pen a kind's symbol is drawn with, in shares of the item's footprint (`SymbolPen`). */
function penOf(f: Frame): SymbolPen {
  const ellipse = (u: number, v: number, ru: number, rv: number, steps = 24): Vec2[] => {
    const out: Vec2[] = []
    for (let i = 0; i < steps; i++) {
      const t = (2 * Math.PI * i) / steps
      out.push(point(f, u + ru * Math.cos(t), v + rv * Math.sin(t)))
    }
    return out
  }
  return {
    width: f.width,
    depth: f.depth,
    point: (u, v) => point(f, u, v),
    box: (u0, v0, u1, v1) => boxOf(f, u0, v0, u1, v1),
    along: (v, u0 = -0.5, u1 = 0.5) => along(f, v, u0, u1),
    ellipse,
    circle: (u, v, r, steps = 16) => ellipse(u, v, r / f.width, r / f.depth, steps),
    roundedBox: (u0, v0, u1, v1, r, steps = 4) => {
      const ru = r / f.width
      const rv = r / f.depth
      const corners: [number, number, number][] = [
        [u1 - ru, v0 + rv, -Math.PI / 2],
        [u1 - ru, v1 - rv, 0],
        [u0 + ru, v1 - rv, Math.PI / 2],
        [u0 + ru, v0 + rv, Math.PI]
      ]
      const out: Vec2[] = []
      for (const [cu, cv, from] of corners) {
        for (let i = 0; i <= steps; i++) {
          const t = from + (Math.PI / 2) * (i / steps)
          out.push(point(f, cu + ru * Math.cos(t), cv + rv * Math.sin(t)))
        }
      }
      return out
    }
  }
}

/**
 * The symbol of an item, drawn inside its footprint by its kind's entry in the registry
 * (`itemKinds.ts`). Null for a kind Grid does not hold.
 */
export function itemSymbol(item: Item): ItemSymbol | null {
  const definition = itemKindDefinition(item.kind)
  if (definition === undefined) return null
  // CNT-69: a hollow set into the floor is drawn by its outline, whatever its kind.
  const hollow = itemHollow(item)
  if (hollow !== null) return hollowSymbol(item, hollow)
  // CNT-73: a run that turns corners is drawn as its outline, the lines between its units and the
  // holes cut in its worktop; a straight run with units, its kind's symbol and the same.
  if (item.run !== undefined) return runSymbol(item, turnsCorners(item) ? { rings: [itemFootprint(item)], lines: [] } : definition.symbol(penOf(frameOf(item))))
  const symbol = definition.symbol(penOf(frameOf(item)), item)
  // CNT-62: and its stools in front of it.
  const stools = itemStools(item)
  return stools.length === 0 ? symbol : { rings: [...symbol.rings, ...stools], lines: symbol.lines }
}

/** CNT-73: a run's symbol with the lines between its units and its worktop's cut-outs, where their sizes are stated. */
function runSymbol(item: Item, base: ItemSymbol): ItemSymbol {
  const holes = runWorktop(item).cutouts.flatMap((c) => (c.outline === null ? [] : [c.outline]))
  return { rings: [...base.rings, ...holes], lines: [...base.lines, ...runUnitLines(item)] }
}

/** CNT-73: a straight box of a run as an item's frame, so the kind's own drawing fills it. */
function boxFrame(box: RunBox): Frame {
  return { at: box.at, across: box.across, front: box.front, width: box.width, depth: box.depth }
}

/**
 * DXF (CNT-20): the symbol of an item in its own frame, as a block holds it: unturned, its middle
 * at (0, 0), its back towards -Y. Null for a kind Grid does not hold.
 */
export function itemBlockSymbol(item: Item): ItemSymbol | null {
  return itemSymbol({ ...item, at: [0, 0], turn: 0 })
}

/**
 * CNT-42: the blocks an item is raised as in 3D, by its kind's entry in the registry: each inside
 * its footprint, between the floor it stands on (0) and its height. Unless the kind says how,
 * its footprint, solid from the floor to its height. Empty for a kind Grid does not hold.
 * CNT-48: when the kind's blocks are all cut away (a registered kind whose blocks all stand above the item's height), its footprint
 * box, so an item the checks pass is never left out of a picture or a file. CNT-55: every block is
 * lifted by the item's elevation, so the floor is 0 and its underside `itemElevation`.
 */
export function itemSolid(item: Item): ItemBlock[] {
  const definition = itemKindDefinition(item.kind)
  if (definition === undefined) return []
  // CNT-69: a hollow set into the floor is raised below it, whatever its kind.
  const hollow = itemHollow(item)
  if (hollow !== null) return hollowSolid(hollow)
  // CNT-73: a run that turns corners, its kind's blocks in each leg.
  const pens = turnsCorners(item) ? runBoxes(item).map((b) => penOf(boxFrame(b))) : [penOf(frameOf(item))]
  const box = (): ItemBlock[] => (turnsCorners(item) ? itemPieces(item) : [itemFootprint(item)]).map((outline) => ({ outline, bottom: 0, top: item.height }))
  const blocks = (definition.solid === undefined ? box() : pens.flatMap((pen) => definition.solid!(pen, item.height, item)))
    .map((b) => ({ outline: b.outline, bottom: Math.max(0, b.bottom), top: Math.min(item.height, b.top) }))
    .filter((b) => b.top > b.bottom && b.outline.length >= 3)
  const shaped = blocks.length > 0 || !(item.height > 0) ? blocks : box()
  // CNT-62: its stools, each a drum to the share of its height a stool's seat stands at.
  const solid = [...shaped, ...itemStools(item).map((ring) => ({ outline: ring, bottom: 0, top: item.height * STOOL_SHARE }))]
  // CNT-55: lifted by its elevation, so a wall unit hangs where it is hung.
  const lift = itemElevation(item)
  return lift === 0 ? solid : solid.map((b) => ({ outline: b.outline, bottom: b.bottom + lift, top: b.top + lift }))
}

/** CNT-62: the share of a counter's height its stools' seats are drawn at in 3D, Grid's own way of drawing. */
const STOOL_SHARE = 0.7

/**
 * CNT-69: how a hollow set into the floor is drawn in plan: its edge, and over its middle three
 * waves when it holds water, or its diagonals, corner to corner, when it is dry. The waves are
 * Grid's own way of drawing, each half the hollow's shorter side long, turned with it.
 */
function hollowSymbol(item: Item, hollow: Hollow): ItemSymbol {
  const outline = [...hollow.outline]
  if (hollow.water <= 0) {
    const n = outline.length
    const corner = (share: number): Vec2 => outline[Math.floor(n * share) % n]!
    return { rings: [outline], lines: [[corner(0), corner(0.5)], [corner(0.25), corner(0.75)]] }
  }
  const middle = outline.reduce((sum, p) => ({ x: sum.x + p.x / outline.length, y: sum.y + p.y / outline.length }), { x: 0, y: 0 })
  const turn = ((item.turn ?? 0) * Math.PI) / 180
  const across = { x: Math.cos(turn), y: Math.sin(turn) }
  const front = { x: -across.y, y: across.x }
  const half = Math.min(item.size[0], item.size[1]) / 4
  const steps = 8
  const waves = [-0.5, 0, 0.5].map((row) => {
    const line: Vec2[] = []
    for (let i = 0; i <= steps; i++) {
      const a = -half + (2 * half * i) / steps
      const b = row * half + (half / 8) * Math.sin((Math.PI * i) / 2)
      line.push({ x: middle.x + across.x * a + front.x * b, y: middle.y + across.y * a + front.y * b })
    }
    return line
  })
  return { rings: [outline], lines: waves }
}

/**
 * CNT-69: the blocks a hollow set into the floor is raised as, below the floor it is in: its
 * lining's bottom and its sides, `hollowLiningDrawn` thick outside its outline, up to its coping
 * (the floor when flush), and its water from its bottom up, marked `water`.
 */
function hollowSolid(hollow: Hollow): ItemBlock[] {
  const lining = limit('hollowLiningDrawn')
  const outline = hollow.outline
  const n = outline.length
  const bottom = -hollow.depth
  const top = hollow.coping
  const blocks: ItemBlock[] = [{ outline, bottom: bottom - lining, top: bottom }]
  const cross = (a: Vec2, b: Vec2, c: Vec2): number => (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x)
  for (let i = 0; i < n; i++) {
    const before = outline[(i - 1 + n) % n]!
    const a = outline[i]!
    const b = outline[(i + 1) % n]!
    const after = outline[(i + 2) % n]!
    const length = Math.hypot(b.x - a.x, b.y - a.y)
    if (!(length > 0)) continue
    const dir = { x: (b.x - a.x) / length, y: (b.y - a.y) / length }
    // Outside a counter-clockwise outline is to the right of each edge.
    const out = { x: dir.y * lining, y: -dir.x * lining }
    // Each side runs on past a corner that turns outward, so the corners close.
    const from = cross(before, a, b) > 0 ? { x: a.x - dir.x * lining, y: a.y - dir.y * lining } : a
    const to = cross(a, b, after) > 0 ? { x: b.x + dir.x * lining, y: b.y + dir.y * lining } : b
    blocks.push({ outline: [from, { x: from.x + out.x, y: from.y + out.y }, { x: to.x + out.x, y: to.y + out.y }, to], bottom: bottom - lining, top })
  }
  const water = Math.min(hollow.water, hollow.depth + hollow.coping)
  if (water > 0) blocks.push({ outline, bottom, top: bottom + water, water: true })
  return blocks
}

// ── The floor it takes ───────────────────────────────────────────────────────────────────────

/**
 * The floor the fixtures take in each room, by room id, in square metres: the footprints of the
 * fixtures that stand in it, joined (two that overlap take their shared floor once) and cut to
 * the room's floor, less its holes. A room with no fixture is not in the map. CMD-96: `stands`
 * chooses the items that take floor instead (the free floor with the furniture taken off too).
 */
export function itemFloorTaken(
  items: readonly Item[],
  rooms: readonly { readonly room: Room; readonly shape: RoomShape }[],
  stands: (item: Item) => boolean = (item) => takesFloor(item.kind) && !isRaised(item),
): Map<string, number> {
  const byRoom = new Map<string, Item[]>()
  for (const item of items) {
    // CNT-20: furniture can be moved, so it takes no floor. CNT-55: nor does what hangs above the cut.
    // CNT-69: a hollow's floor is off the room's area already (`roomHollowArea`): it takes none twice.
    if (!stands(item) || isHollow(item)) continue
    const room = itemRoom(item, rooms)
    if (room === null) continue
    const list = byRoom.get(room.id)
    if (list) list.push(item)
    else byRoom.set(room.id, [item])
  }
  const taken = new Map<string, number>()
  for (const { room, shape } of rooms) {
    const list = byRoom.get(room.id)
    if (list === undefined || taken.has(room.id)) continue
    const ring = (points: readonly Vec2[]): [number, number][] => points.map((p) => [p.x, p.y])
    const floor = [ring(shape.polygon), ...shape.holes.map(ring)]
    try {
      const covered = union(list.map((item) => [ring(itemFootprint(item))]))
      taken.set(room.id, intersectionArea(floor, covered))
    } catch {
      // The library failed on this room: its fixtures' own areas, which cannot be less.
      taken.set(room.id, list.reduce((sum, item) => sum + item.size[0] * item.size[1], 0))
    }
  }
  return taken
}

// ── Running into a wall ──────────────────────────────────────────────────────────────────────

/**
 * How far two convex shapes reach into each other, in metres, or 0 when they do not overlap: the
 * least overlap along the edge normals of both (separating axes).
 */
export function convexPenetration(a: readonly Vec2[], b: readonly Vec2[]): number {
  let least = Infinity
  for (const shape of [a, b]) {
    for (let i = 0; i < shape.length; i++) {
      const p = shape[i]!
      const q = shape[(i + 1) % shape.length]!
      const ex = q.x - p.x
      const ey = q.y - p.y
      const len = Math.hypot(ex, ey)
      if (len === 0) continue
      const nx = -ey / len
      const ny = ex / len
      let a0 = Infinity
      let a1 = -Infinity
      for (const v of a) {
        const d = v.x * nx + v.y * ny
        if (d < a0) a0 = d
        if (d > a1) a1 = d
      }
      let b0 = Infinity
      let b1 = -Infinity
      for (const v of b) {
        const d = v.x * nx + v.y * ny
        if (d < b0) b0 = d
        if (d > b1) b1 = d
      }
      const overlap = Math.min(a1, b1) - Math.max(a0, b0)
      if (overlap <= 0) return 0
      if (overlap < least) least = overlap
    }
  }
  return least === Infinity ? 0 : least
}

interface Bounds {
  readonly x0: number
  readonly y0: number
  readonly x1: number
  readonly y1: number
}

function boundsOf(points: readonly Vec2[]): Bounds {
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (const p of points) {
    if (p.x < x0) x0 = p.x
    if (p.x > x1) x1 = p.x
    if (p.y < y0) y0 = p.y
    if (p.y > y1) y1 = p.y
  }
  return { x0, y0, x1, y1 }
}

const meet = (a: Bounds, b: Bounds): boolean => a.x0 <= b.x1 && b.x0 <= a.x1 && a.y0 <= b.y1 && b.y0 <= a.y1

/** CNT-62: `wallsRunInto` for an item's convex pieces (`itemPieces`): each wall by the deepest any piece reaches into it. */
function wallsPiecesRunInto(pieces: readonly (readonly Vec2[])[], walls: readonly { readonly wall: Wall; readonly slices: readonly (readonly Vec2[])[]; readonly box: Bounds }[]): { wall: string; depth: number }[] {
  if (pieces.length === 1) return wallsRunInto(pieces[0]!, walls)
  const deepest = new Map<string, number>()
  for (const piece of pieces) for (const { wall, depth } of wallsRunInto(piece, walls)) deepest.set(wall, Math.max(depth, deepest.get(wall) ?? 0))
  return [...deepest].map(([wall, depth]) => ({ wall, depth })).sort((a, b) => b.depth - a.depth)
}

/** The solid walls a footprint reaches into past `itemIntoWall`, each with how far, deepest first. */
export function wallsRunInto(footprint: readonly Vec2[], walls: readonly { readonly wall: Wall; readonly slices: readonly (readonly Vec2[])[]; readonly box: Bounds }[]): { wall: string; depth: number }[] {
  const box = boundsOf(footprint)
  const found: { wall: string; depth: number }[] = []
  for (const { wall, slices, box: wallBox } of walls) {
    if (!meet(box, wallBox)) continue
    let depth = 0
    for (const slice of slices) depth = Math.max(depth, convexPenetration(footprint, slice))
    if (depth > tolerance('itemIntoWall')) found.push({ wall: wall.id, depth })
  }
  return found.sort((a, b) => b.depth - a.depth)
}

/**
 * CNT-21: the floor, in square metres, of a footprint that is neither in the room's floor nor in a
 * solid wall's body: what hangs out through a doorway, a window's opening or an open side. A
 * footprint in a wall is `wallsRunInto`'s to name, not this.
 */
export function footprintOutside(footprint: readonly Vec2[], shape: RoomShape, walls: readonly { readonly slices: readonly (readonly Vec2[])[] }[]): number {
  const own = footprint.reduce((sum, p, i) => {
    const q = footprint[(i + 1) % footprint.length]!
    return sum + (p.x * q.y - q.x * p.y)
  }, 0)
  const size = Math.abs(own) / 2
  try {
    const covered = union([[ringOf(shape.polygon), ...shape.holes.map(ringOf)], ...walls.flatMap((w) => w.slices.map((slice) => [ringOf(slice)]))])
    return Math.max(0, size - intersectionArea([ringOf(footprint)], covered))
  } catch {
    // The library failed on this one: say nothing rather than a wrong figure.
    return 0
  }
}

// ── What is worth a look ─────────────────────────────────────────────────────────────────────

const issue = (id: string, code: string, sentence: Said, severity: Issue['severity']): Issue =>
  withSaid({ entity: 'item', id, code, message: english(sentence), severity }, sentence)

const held = (value: number): boolean => Number.isFinite(value) && Math.abs(value) <= tolerance('largest')

/** The room's height, floor to ceiling: as it states, else its floor's, else its lowest solid wall's. Null when none is known. */
export function roomHeightOf(room: Room | null, index: PlanIndex, floorHeight: number | undefined): number | null {
  if (room?.height !== undefined) return room.height
  if (floorHeight !== undefined) return floorHeight
  if (room === null) return null
  let lowest = Infinity
  for (const id of room.boundary) {
    const wall = index.wallsById.get(id)
    if (wall === undefined || wall.virtual === true || !(wall.height > 0)) continue
    if (wall.height < lowest) lowest = wall.height
  }
  return lowest === Infinity ? null : lowest
}

/**
 * The drawing's checks on the plan's fixtures. Errors (the item is left out of every view, measure
 * and export, and its id goes into `broken`): a number Grid does not accept, a kind this version
 * does not hold, an id another part has, a floor the plan does not have. Warnings: a fixture in
 * no room, one that runs into a wall, one taller than its room. CNT-52: a point (an extinguisher,
 * an exit) is checked for its numbers, kind, id, floor and height only.
 */
export function itemIssues(plan: FloorPlan, index: PlanIndex, broken: Set<string>): Issue[] {
  const items = plan.items ?? []
  if (items.length === 0) return []
  const issues: Issue[] = []

  const otherIds = new Set<string>([...plan.walls.map((w) => w.id), ...plan.rooms.map((r) => r.id), ...plan.openings.map((o) => o.id)])
  const itemIds = new Map<string, number>()
  for (const item of items) itemIds.set(item.id, (itemIds.get(item.id) ?? 0) + 1)
  const floors = planFloors(plan)
  const floorIds = floors.map((f) => f.id)
  const floorHeights = new Map(floors.map((f) => [f.id, f.height] as const))
  const kinds = joined(itemKinds().map(name), 'join.comma')
  const ownLibrary = new Set((plan.library ?? []).map((entry) => entry.name))

  const sound: Item[] = []
  for (const item of items) {
    const noun = itemNounSaid(item)
    const numbers = [item.at[0], item.at[1], item.size[0], item.size[1], item.height, item.turn ?? 0, item.elevation ?? 0]
    if (!numbers.every(held)) {
      issues.push(issue(item.id, 'item/too-large', said('issue.item/too-large', { item: noun, largest: m(tolerance('largest')) }), 'error'))
      broken.add(item.id)
      continue
    }
    if (!(item.size[0] > 0 && item.size[1] > 0 && item.height > 0)) {
      issues.push(issue(item.id, 'item/no-size', said('issue.item/no-size', { item: noun }), 'error'))
      broken.add(item.id)
      continue
    }
    // CNT-62: a curve its depth or its length cannot be bent to.
    const curveFault = itemCurveFault(item)
    if (curveFault !== null) {
      const values = { item: noun, radius: m(item.curve!.radius), depth: m(item.size[1]), length: m(item.size[0]) }
      issues.push(issue(item.id, 'item/bad-curve', said(`issue.item/bad-curve.${curveFault}`, values), 'error'))
      broken.add(item.id)
      continue
    }
    // CNT-69: a hollow whose outline crosses itself or holds no floor.
    if (hollowFault(item) !== null) {
      issues.push(issue(item.id, 'item/hollow-outline', said('issue.item/hollow-outline', { item: noun }), 'error'))
      broken.add(item.id)
      continue
    }
    if (!isItemKind(item.kind)) {
      issues.push(
        issue(
          item.id,
          'item/unknown-kind',
          // CNT-55: with the kind it most likely means, as a misspelt use is said.
          meantKind(item.kind) === null
            ? said('issue.item/unknown-kind', { item: name(item.id), kind: name(item.kind), kinds })
            : said('issue.item/unknown-kind.meant', { item: name(item.id), kind: name(item.kind), meant: name(meantKind(item.kind)!), kinds }),
          'error'
        )
      )
      broken.add(item.id)
      continue
    }
    if ((itemIds.get(item.id) ?? 0) > 1 || otherIds.has(item.id)) {
      issues.push(issue(item.id, 'item/duplicate-id', said('issue.item/duplicate-id', { item: noun }), 'error'))
      broken.add(item.id)
      continue
    }
    const floor = floorOf(item)
    if (!floorIds.includes(floor)) {
      const nearest = nearestFloorId(floor, floorIds)
      issues.push(
        issue(
          item.id,
          'item/unknown-floor',
          nearest === null
            ? said('issue.item/unknown-floor', { item: noun, floor: name(floor) })
            : said('issue.item/unknown-floor.nearest', { item: noun, floor: name(floor), nearest: name(nearest) }),
          'error'
        )
      )
      broken.add(item.id)
      continue
    }
    sound.push(item)
  }
  if (sound.length === 0) return issues

  const rooms = roomShapes(index, broken)
  const wallsByFloor = new Map<string, { wall: Wall; slices: Vec2[][]; box: Bounds }[]>()
  for (const wall of plan.walls) {
    if (wall.virtual === true || broken.has(wall.id)) continue
    try {
      const slices = wallPlanSlices(wall, openingsOf(index, wall.id).filter((o) => !broken.has(o.id)))
      if (slices.length === 0) continue
      const list = wallsByFloor.get(floorOf(wall)) ?? []
      list.push({ wall, slices, box: boundsOf(slices.flat()) })
      wallsByFloor.set(floorOf(wall), list)
    } catch {
      // A wall that cannot be built is reported by its own checks.
    }
  }

  // CNT-52: a point stands where it is put, on a wall or outside, and in no one's way.
  const placed = sound.filter((item) => !isPointKind(item.kind))
  for (const item of sound) {
    const noun = itemNounSaid(item)
    const room = itemRoom(item, rooms)
    const point = isPointKind(item.kind)
    // CNT-62: the serving pass it stands in: it stands across two rooms there, by design.
    const inPass = item.pass !== undefined && standsInPass(item, index)
    if (item.pass !== undefined && !inPass) {
      const opening = index.plan.openings.find((o) => o.id === item.pass)
      const key = opening === undefined ? 'issue.item/pass-astray.unknown' : 'issue.item/pass-astray'
      issues.push(hitIssue(item.id, 'item/pass-astray', said(key, { item: noun, opening: name(item.pass) }), opening === undefined ? [] : [opening.id]))
    }
    // CNT-72: a garden's thing stands in the open, in no room, by design.
    if (!point && !inPass && room === null && !standsOutdoor(item.kind) && rooms.some(({ room: r }) => floorOf(r) === floorOf(item))) {
      const at = pointSaid(metresText(item.at[0]), metresText(item.at[1]))
      issues.push(issue(item.id, 'item/outside-rooms', said('issue.item/outside-rooms', { item: noun, at }), 'warning'))
    }
    const into = point ? [] : wallsPiecesRunInto(itemPieces(item), wallsByFloor.get(floorOf(item)) ?? [])
    if (into.length > 0) {
      const named = joined(
        into.slice(0, 3).map((w) => said('issue.item/into-wall.by', { wall: name(w.wall), depth: m(w.depth) })),
        'join.comma'
      )
      const more = into.length > 3 ? said('issue.item/into-wall.more', { n: into.length - 3 }) : ''
      const key = into.length === 1 ? 'issue.item/into-wall.one' : 'issue.item/into-wall.many'
      issues.push(issue(item.id, 'item/into-wall', said(key, { item: noun, walls: named, more }), 'warning'))
    }
    // CNT-21: the part of its footprint past the room's floor where no wall stands.
    if (!point && !inPass && room !== null) {
      const shape = rooms.find((r) => r.room === room)!.shape
      const outside = footprintOutside(itemFootprint(item), shape, wallsByFloor.get(floorOf(item)) ?? [])
      if (outside > tolerance('itemLeavesRoom')) {
        issues.push(issue(item.id, 'item/leaves-room', said('issue.item/leaves-room', { item: noun, room: name(room.name || room.id), outside: num(outside.toFixed(2)) }), 'warning'))
      }
    }
    // CNT-69: a hollow set into the floor: water over its coping, and a pool or a pit with none.
    if (hollowOverflows(item)) {
      const h = item.hollow!
      const rim = h.depth + (h.coping ?? 0)
      issues.push(issue(item.id, 'item/hollow-overflow', said('issue.item/hollow-overflow', { item: noun, water: m(h.water!), over: m(h.water! - rim), rim: m(rim) }), 'warning'))
    }
    if (!isHollow(item) && (item.kind === 'pool' || item.kind === 'pit')) {
      issues.push(issue(item.id, 'item/hollow-missing', said('issue.item/hollow-missing', { item: noun }), 'warning'))
    }
    const height = roomHeightOf(room, index, floorHeights.get(floorOf(item)))
    // CNT-55: by its top, so a wall unit hung too high is named as one too tall. CNT-69: a hollow's
    // top is its coping.
    const top = isHollow(item) ? (item.hollow!.coping ?? 0) : itemTop(item)
    if (height !== null && top > height + tolerance('itemAboveRoom')) {
      const where =
        room === null
          ? said('issue.item/too-tall.floor', { floor: name(floorOf(item)) })
          : said('issue.item/too-tall.room', { room: name(room.name || room.id) })
      const sentence =
        itemElevation(item) > 0
          ? said('issue.item/too-tall.hung', { item: noun, top: m(top), elevation: m(itemElevation(item)), over: m(top - height), where, room: m(height) })
          : said('issue.item/too-tall', { item: noun, height: m(item.height), over: m(item.height - height), where, room: m(height) })
      issues.push(issue(item.id, 'item/too-tall', sentence, 'warning'))
    }
  }

  // CNT-20: a library name that no entry has; the item is read from what it states itself.
  const known = [...ownLibrary, ...BUILT_IN_NAMES]
  for (const item of sound) {
    if (item.library === undefined || ownLibrary.has(item.library) || builtInItem(item.library) !== undefined) continue
    const meant = likelyId(item.library, known)
    issues.push(
      issue(
        item.id,
        'item/unknown-library',
        meant === null
          ? said('issue.item/unknown-library', { item: itemNounSaid(item), library: name(item.library) })
          : said('issue.item/unknown-library.meant', { item: itemNounSaid(item), library: name(item.library), meant: name(meant) }),
        'warning'
      )
    )
  }

  // CNT-20: items standing in each other, and the clear floor an item keeps in front of it.
  const footprints = placed.map((item) => ({ item, footprint: itemFootprint(item), pieces: itemPieces(item), box: boundsOf(itemFootprint(item)) }))
  // CNT-71: a chair or a stool at its table, desk or counter is one seating set with it.
  const sets = seatingSets(footprints.filter((e) => !isRaised(e.item)))
  for (let i = 0; i < footprints.length; i++) {
    const a = footprints[i]!
    for (let j = 0; j < i; j++) {
      const b = footprints[j]!
      if (floorOf(a.item) !== floorOf(b.item) || !meet(a.box, b.box)) continue
      // CNT-42: a rug lies on the floor, so what stands on it is not standing in it. CNT-55: nor
      // does a sink or a hob set into a worktop, or one item hung wholly above another.
      if (liesUnderfoot(a.item.kind) || liesUnderfoot(b.item.kind)) continue
      if (isInsetKind(a.item.kind) || isInsetKind(b.item.kind) || heightsMeet(a.item, b.item) <= tolerance('itemOverlap')) continue
      // CNT-71: nor a chair tucked under its own table.
      if (sets.hostOf.get(a.item.id) === b.item.id || sets.hostOf.get(b.item.id) === a.item.id) continue
      const depth = itemsPenetration(a.pieces, b.pieces)
      if (depth <= tolerance('itemOverlap')) continue
      issues.push(hitIssue(a.item.id, 'item/overlap', said('issue.item/overlap', { item: itemNounSaid(a.item), other: itemNameSaid(b.item), depth: m(depth) }), [b.item.id]))
    }
  }
  // CNT-47: and behind it and at its sides, each zone said by its own side.
  // CNT-71: a seating set keeps its clear floor past its seats, and its own seats stand in none of it.
  const inZone = (zone: readonly Vec2[], seat: readonly Vec2[]): boolean => itemsPenetration([zone], [seat]) > tolerance('itemOverlap')
  const byId = new Map(footprints.map((e) => [e.item.id, e] as const))
  const zonesOf = (item: Item): ReturnType<typeof itemClearanceZones> => {
    const set = sets.sets.find((s) => s.host === item.id)
    // A counter's own stools (CNT-62) are its set's too.
    const seats = [...(set?.seats ?? []).map((id) => byId.get(id)!.footprint), ...itemStools(item)]
    if (seats.length === 0) return itemClearanceZones(item)
    return setClearanceZones(item, seats, itemClearanceZones, inZone)
  }
  for (const { item } of footprints) {
    for (const { side, zone, clearance } of zonesOf(item)) {
      const zoneBox = boundsOf(zone)
      const walls = wallsRunInto(zone, wallsByFloor.get(floorOf(item)) ?? [])
      // CNT-55: what hangs above the cut, or is set into a worktop, stands in no clear floor.
      const others = footprints.filter((o) => o.item.id !== item.id && !sameSeatingSet(sets, o.item.id, item.id) && !liesUnderfoot(o.item.kind) && !isRaised(o.item) && !isInsetKind(o.item.kind) && floorOf(o.item) === floorOf(item) && meet(zoneBox, o.box) && itemsPenetration([zone], o.pieces) > tolerance('itemOverlap'))
      if (walls.length === 0 && others.length === 0) continue
      const what = joined(
        [...others.map((o) => itemNameSaid(o.item)), ...walls.map((w) => said('issue.item/clearance-blocked.wall', { wall: name(w.wall) }))],
        'join.comma'
      )
      const hits = [...others.map((o) => o.item.id), ...walls.map((w) => w.wall)]
      const key = side === 'front' ? 'issue.item/clearance-blocked' : (`issue.item/clearance-blocked.${side}` as const)
      issues.push(hitIssue(item.id, 'item/clearance-blocked', said(key, { item: itemNounSaid(item), clearance: m(clearance), what }), hits))
    }
  }

  // CNT-20: each kind's own checks (the registry), on the items Grid can draw.
  for (const item of sound) {
    const definition = itemKindDefinition(item.kind)
    if (definition?.check === undefined) continue
    const room = itemRoom(item, rooms)
    for (const found of definition.check(item, { plan, room })) {
      const sentence = found.said ?? said('issue.item/kind-check', { words: found.message })
      issues.push(withSaid({ entity: 'item', id: item.id, code: found.code, message: found.message, severity: found.severity }, sentence))
    }
  }
  return issues
}

/**
 * CNT-62: whether an item stands in the opening it names as its pass (`pass`): the opening is on
 * its floor and its footprint reaches into the opening's hole through the wall.
 */
export function standsInPass(item: Item, index: PlanIndex): boolean {
  const opening = index.plan.openings.find((o) => o.id === item.pass)
  if (opening === undefined) return false
  const wall = index.wallsById.get(opening.wall)
  if (wall === undefined || floorOf(wall) !== floorOf(item)) return false
  try {
    const hole = wallSlicePolygon(wall, opening.offset, opening.offset + opening.width)
    return itemsPenetration(itemPieces(item), [hole]) > tolerance('itemOverlap')
  } catch {
    return false
  }
}

const BUILT_IN_NAMES: readonly string[] = BUILT_IN_ITEMS.map((entry) => entry.name)

/** CNT-55: the kind a word Grid does not hold most likely means (`toliet`, `bidét`), or null. */
export function meantKind(word: string): string | null {
  return likelyId(word, itemKinds())
}

const hitIssue = (id: string, code: string, sentence: Said, hits: readonly string[]): Issue =>
  withSaid({ entity: 'item', id, code, message: english(sentence), severity: 'warning', hits }, sentence)

/**
 * CNT-20: the clear floor an item keeps in front of it (`clearance`): as wide as the item, from
 * its front out by its clearance, counter-clockwise. Empty for an item that keeps none.
 */
export function itemClearanceZone(item: Item): Vec2[] {
  if (!(item.clearance !== undefined && item.clearance > 0)) return []
  const f = frameOf(item)
  const out = 0.5 + item.clearance / f.depth
  return [point(f, -0.5, 0.5), point(f, 0.5, 0.5), point(f, 0.5, out), point(f, -0.5, out)]
}

/** CNT-47: a side of an item that keeps clear floor. */
export type ClearSide = 'front' | 'back' | 'left' | 'right'

/**
 * CNT-47: every zone of clear floor an item keeps: in front of it (`clearance`), as wide as it is;
 * behind it (`clearSides.back`), as wide as it is; at its left and right (`clearSides.left`,
 * `right`), as deep as it is, its left the side its width starts from. Each counter-clockwise;
 * a side that keeps none has no zone.
 */
export function itemClearanceZones(item: Item): { side: ClearSide; zone: Vec2[]; clearance: number }[] {
  const f = frameOf(item)
  const out: { side: ClearSide; zone: Vec2[]; clearance: number }[] = []
  const front = itemClearanceZone(item)
  if (front.length > 0) out.push({ side: 'front', zone: front, clearance: item.clearance! })
  const sides = item.clearSides ?? {}
  if (sides.back !== undefined && sides.back > 0) {
    const v = -0.5 - sides.back / f.depth
    out.push({ side: 'back', zone: [point(f, -0.5, v), point(f, 0.5, v), point(f, 0.5, -0.5), point(f, -0.5, -0.5)], clearance: sides.back })
  }
  if (sides.left !== undefined && sides.left > 0) {
    const u = -0.5 - sides.left / f.width
    out.push({ side: 'left', zone: [point(f, u, -0.5), point(f, -0.5, -0.5), point(f, -0.5, 0.5), point(f, u, 0.5)], clearance: sides.left })
  }
  if (sides.right !== undefined && sides.right > 0) {
    const u = 0.5 + sides.right / f.width
    out.push({ side: 'right', zone: [point(f, 0.5, -0.5), point(f, u, -0.5), point(f, u, 0.5), point(f, 0.5, 0.5)], clearance: sides.right })
  }
  return out
}

/** MOD-5: the pen the item's kind draws with, in shares of its own footprint: how a part drawn from the item's own frame reaches the plan. */
export function itemPen(item: Item): SymbolPen {
  return penOf(frameOf(item))
}
