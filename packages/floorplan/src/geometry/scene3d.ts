/**
 * Data for raising the plan into volume.
 *
 * Like `floorplan.ts`, this module does NOT import Three: it returns numbers.
 * Three lives in the consumer. That keeps the geometry testable without a
 * browser, and lets a glTF exporter reuse it tomorrow without dragging the
 * whole renderer along.
 *
 * The technique: every wall is described by its ELEVATION — the rectangle you
 * would see head-on, with doors and windows as holes. The consumer extrudes it
 * by the thickness and places it in space. No boolean operations needed: the
 * opening is a hole in the outline, and Three triangulates it on extrusion.
 */

import { planInState } from './phases'
import type { FloorPlan, Opening, PlanIndex, Room, Wall } from './plan'
import { indexPlan, openingsOf } from './plan'
import type { Vec2 } from './vec2'
import { signedArea } from './vec2'
import { tolerance } from './tolerances'
import type { WallEnds } from './wall'
import { SQUARE_ENDS, wallPolygon, openingChord, openingSpan, wallAxis, wallLength, wallParts, wallPath, wallPointAt, wallSegments } from './wall'
import { curveStationsBetween, wallCurve } from './arc'
import { cross, dot, fromTuple, normalize, sub } from './vec2'
import { wallJoints } from './joints'
import type { WallExposure } from './exposure'
import { planWallSides } from './exposure'
import { outdoorIds } from './outdoor'
import { tryRoomShape } from './room'
import { roomZones } from './zones'
import { roomFloorOffset } from './steps'
import { planRakes, rakeBlocks, roomFloorAt } from './rake'
import { wallExposure } from './exposure'
import { wallRevision } from './revision'
import { carriedWall } from './carriedWall'
import type { Bounds } from './floorplan'
import { computeBounds } from './floorplan'
import type { Issue } from './validate'
import { brokenOnFloor, validatePlan } from './validate'
import type { StairLayout } from './stairs'
import { planStairs } from './stairs'
import { flightWaist } from './stairSection'
import { floorElevations } from './elevations'
import { floorOf, planFloors, planForFloor, wholePlan } from './floors'
import { wholeWall } from './through'
import { columnFootprint, columnPart, columnRise, soundColumns } from './columns'
import { sceneParking, type SceneBay, type SceneRamp } from './parkingSolids'
import { isItemKind, itemRoom, itemSolid, roomShapes, type ItemBlock } from './items'
import { itemPlace, type ItemPlace } from './itemPlace'
import { itemLight, type ItemLight } from './lightKinds'
import { floorEnvelope, roofFacetsOver, type FloorEnvelope, type FloorRoof } from './envelope'
import { roofOverhang } from './facade'
import { overhangSides } from './roofParts'
import { outdoorKind, outdoorRoofed } from './outdoor'
import type { Item, OutdoorKind } from '../types/floorplan'
import { floorRoofShape, planeAt, wallTopProfile, type RoofPlane, type RooflightPlace, type WallTopPoint } from './roofs'
import { cutOutline, multiArea, piecesAsRings, polygonArea, ringOf } from './polygons'
import type { MultiPolygon } from 'polygon-clipping'
import type { OpeningKind } from '../types/floorplan'
import type { OpeningBox, OpeningPartKind } from './openingParts'
import { openingParts } from './openingParts'
import type { OpeningSetAt } from './openingSet'
import { planOpeningSetAt } from './openingSet'
import { openingAxis, openingsCutting, runGuests, type AxisPoint } from './openingRun'
import { statedKind } from './openingKinds'
import { openingGlazed, wallGlazed, wallTypeOf } from './partTypes'
import { massingBlock } from './massingScene'
import { followsRoof, headAlong, openingShape, underHead } from './roofOpenings'
import { glazingSolid, roofGlazing } from './roofGlass'
import { floorVaults, roofLessVaults, type VaultKind, type VaultMesh } from './vaults'
import { sceneFacadeParts, type FacadePartKind, type PartSolid } from './facadeParts'
import { isGuardWall } from './guards'
import { sceneGuards, type SceneGuard } from './guardScene'
import { sceneGlassWalls, type SceneGlassWall } from './glassScene'
import { beamFitting, deckFitting, kitchenFitting, rooflightFitting, type SceneFitting } from './fittings3d'
import { planBeams, type PlanBeam } from './beams'
import { porchWalls, withPorchPosts } from './porchPosts'

/** A point in model space: XY is the plan, Z is height. */
export interface Vec3 {
  readonly x: number
  readonly y: number
  readonly z: number
}

/**
 * The wall seen head-on, in local coordinates:
 *   u = distance along the wall from `start`
 *   v = height above the floor
 *
 * The outline winds counter-clockwise and the holes wind clockwise. That
 * inversion is not a detail: if the holes wind the same way as the outline,
 * they do not open. It is the classic mistake with this technique, which is
 * why a test compares the signs of the areas.
 */
export interface WallElevation {
  readonly wallId: string
  readonly outline: readonly Vec2[]
  readonly holes: readonly (readonly Vec2[])[]
  /** Extrusion depth. */
  readonly thickness: number
  readonly length: number
  readonly height: number
  /**
   * How far each face reaches past the ends of the axis where the wall meets others (SHT-2):
   * the outline is the wall's elevation on its axis, and each face's ends move by these to
   * the joint (`alongFace`). Zero at an end cut square.
   */
  readonly ends: WallEnds
}

/**
 * Where a point of the elevation at `u` lies along the wall on one of its faces, once the
 * corners are joined: a point at either end of the wall moves with that face's end. `left` is
 * the face the wall's normal points at, the one at `−across`.
 */
export function alongFace(elevation: WallElevation, u: number, face: 'left' | 'right'): number {
  if (u <= 0) return u - elevation.ends.start[face]
  if (u >= elevation.length) return u + elevation.ends.end[face]
  return u
}

/**
 * How the elevation is planted in space.
 *
 * The three vectors are orthonormal and form the wall's basis: the consumer
 * uses them to build the matrix that takes local coordinates (u, v, thickness)
 * into the world. They are in MODEL coordinates (Z up); converting to Three's
 * convention (Y up) is the consumer's job.
 */
export interface WallBasis {
  /** The wall's `start` point, at floor level. */
  readonly origin: Vec3
  /** Where u grows. */
  readonly along: Vec3
  /** Where v grows. Always (0, 0, 1). */
  readonly up: Vec3
  /**
   * Where the thickness grows. The extrusion is centered on the axis, so the
   * side is geometrically irrelevant — what matters is that
   * `along × up = across`, i.e. that the basis is right-handed. Using the
   * normal from `wallFaces()` here would mirror the basis and leave the
   * extrusion with its normals inside out (the wall would look black).
   */
  readonly across: Vec3
}

export interface SceneWall {
  readonly id: string
  readonly elevation: WallElevation
  readonly basis: WallBasis
  /** Derived from the geometry: how many rooms it borders. */
  readonly exposure: WallExposure
  /**
   * Changes only when this wall's shape does. The consumer keeps its built
   * mesh while the revision holds, instead of retriangulating an extrusion and
   * re-uploading it on every write to the plan file.
   */
  readonly revision: string
  /**
   * CNT-18: a curved wall, raised as straight pieces that follow its curve: each a flat prism
   * of its own, mitred to the next, solid between openings and a lintel or a sill over each.
   * A consumer raises these and not `elevation`, which is then the wall unrolled along its
   * curve (its holes where its openings are, for measuring). Absent for a straight wall.
   */
  readonly pieces?: readonly SceneWallPiece[]
  /** VEW-78: the wall's type is glass (`wallGlazed`): a curtain wall or a glazed partition. */
  readonly glazed?: true
  /**
   * CNT-60: a party wall (C23: `separating`, or a neighbour stated beyond it): the building goes on
   * past it, so it is drawn as a cut (`partyWall`).
   */
  readonly cut?: true
  /**
   * set on a wall whose outside face is part of the ring of outside walls: where that face's
   * texture starts, going round the building once (`wallFaceUs`). Absent on any other wall.
   */
  readonly setOut?: WallSetOut
}

/**
 * a wall of the building's outside ring. `outer` is the face that looks out; `u0` is the
 * texture coordinate, in metres, at the start of that face, counting from the first wall of the ring.
 */
export interface WallSetOut {
  readonly outer: 'left' | 'right'
  readonly u0: number
}

/** CNT-60: whether a wall is drawn as a cut: a separating wall, or one with a neighbour stated beyond it. */
export function partyWall(wall: Pick<Wall, 'kind' | 'beyond'>): boolean {
  return wall.kind === 'separating' || wall.beyond === 'neighbour'
}

/** One straight piece of a curved wall in 3D (CNT-18): a rectangle on its own basis, no holes. */
export interface SceneWallPiece {
  readonly elevation: WallElevation
  readonly basis: WallBasis
  /** how far along the wall's curve the piece starts, in metres of arc: the texture's u runs on from it. */
  readonly from?: number
}

/**
 * The slab under one room — the floor surface it stands on.
 *
 * Named "slab", not "floor", because a floor plan's `floor` is a storey (C5).
 * One SceneSlab per room; a storey's worth of them is what a 3D scene draws.
 */
export interface SceneSlab {
  readonly roomId: string
  readonly name: string
  /** Polygon on the model's XY plane, at z = 0. */
  readonly polygon: readonly Vec2[]
  /** The room's holes (ARE-6), clockwise: the floor is open there. Empty for a room with none. */
  readonly holes: readonly (readonly Vec2[])[]
  /**
   * How far the room's floor stands above its storey's floor level, in metres (LVL-7), when it
   * states an offset other than 0; absent, it stands on the storey's floor. The slab's top is at
   * this height, and a raised room's slab is solid down to the storey's floor, so a stage reads
   * as a platform.
   */
  readonly offset?: number
  /** CNT-7 (C26): on an outdoor space only, its kind and whether a roof covers it (lab EL-18). */
  readonly outdoor?: { readonly kind: OutdoorKind; readonly roofed: boolean }
  /**
   * LVL-27: the floor as laid, piece by piece, when it is not the whole room: the room less where
   * its storey's slab is open (a stair, a stair room or a lift shaft below, a ramp, a void). None
   * for a void, which has no floor, or for a room the opening covers wholly. Absent, the floor is
   * the whole of `polygon` less its `holes`, which stay the room's own shape either way.
   */
  readonly pieces?: readonly ScenePiece[]
}

/**
 * A dividing line (a virtual wall): no substance to raise, so the scene draws it on the
 * floor, between the slabs of the rooms either side, which meet on it.
 */
export interface SceneDivider {
  readonly wallId: string
  /** The wall's axis on the model's XY plane, at z = 0. */
  readonly from: Vec2
  readonly to: Vec2
  /** CNT-18: a curved dividing line's axis by its stations, from `from` to `to`; absent when straight. */
  readonly path?: readonly Vec2[]
}

/** One block of a stair: a tread or a landing, solid from the stair's foot to its top (LVL-3). */
export interface SceneStairBlock {
  /** On the model's XY plane, counter-clockwise. */
  readonly outline: readonly Vec2[]
  /** Heights above the storey's floor level, in metres. */
  readonly bottom: number
  readonly top: number
}

/**
 * A stair the plan states, in the scene of the floor it rises from (LVL-3): one block per tread
 * and per landing, each standing on the floor at the stair's foot and as high as the riser it
 * tops. The last riser rises onto the floor above, which is that storey's own slab.
 */
export interface SceneStair {
  readonly id: string
  readonly name: string
  readonly blocks: readonly SceneStairBlock[]
}

/** A laid-out stair as blocks, with heights from `floorLevel`, the level of the storey it rises from. */
export function stairBlocks(stair: StairLayout, floorLevel: number): SceneStair {
  const base = stair.lower.level - floorLevel
  const blocks: SceneStairBlock[] = []
  for (const flight of stair.flights) {
    for (let k = 0; k + 1 < flight.riserLines.length; k++) {
      const [a, b] = flight.riserLines[k]!
      const [c, d] = flight.riserLines[k + 1]!
      // Left to right across the flight, looking up it: counter-clockwise is right, up, left, down.
      const top = base + (flight.risersBelow + k + 1) * stair.riserHeight
      // LVL-35: a ladder's rung is a bar at its height, an escalator's step stands on its truss.
      // LVL-54: a stair-lift's treads are a stair's; an inclined lift's pieces stand on its track.
      const bottom = stair.kind === 'stair' || stair.kind === 'stair-lift' ? base : Math.max(base, top - flightWaist(stair))
      blocks.push({ outline: [b, d, c, a], bottom, top })
    }
  }
  for (const landing of stair.landings) {
    blocks.push({ outline: landing.outline, bottom: base, top: base + landing.risersBelow * stair.riserHeight })
  }
  return { id: stair.id, name: stair.name, blocks }
}

/** A piece of a flat solid on the plan: its outline counter-clockwise, its holes clockwise. */
export interface ScenePiece {
  readonly outline: readonly Vec2[]
  readonly holes: readonly (readonly Vec2[])[]
  /**
   * LVL-6: a piece of a sloped roof is not level: its bottom and its top are raised, over each
   * point, by this plane's height there (`z0 + gx·x + gy·y`), so the piece lies on the roof's
   * slope, as thick as the solid. Absent on a level piece.
   */
  readonly rise?: RoofPlane
}

/**
 * A flat solid of the building's shell (LVL-4): pieces on the plan, solid between two heights,
 * in metres above the storey's floor level.
 */
export interface SceneSolid {
  readonly pieces: readonly ScenePiece[]
  readonly bottom: number
  readonly top: number
}

/**
 * What closes a storey (LVL-4): the slab it stands on, from its outline, open over its stairs,
 * lifts and voids (`envelope.ts`), and the roof over every part of it with nothing above, with its
 * parapet. Heights are the storey's own, so the slab lies under z = 0 and fills the space between
 * this storey and the one below it when the two are stacked.
 */
export interface SceneShell {
  readonly floor: string
  /** The slab, then a piece lower down under each room whose floor is set below the storey's. */
  readonly slab: readonly SceneSolid[]
  readonly roof: SceneSolid | null
  readonly parapet: SceneSolid | null
  /**
   * LVL-27: where the slab is open (over a stair, a stair room or a lift shaft below, a ramp or a
   * void), its openings joined, so the room floors laid on it are open there too. Absent when the
   * slab has no opening.
   */
  readonly open?: MultiPolygon
  /**
   * LVL-47: the domes, barrel vaults and towers on the roof (`vaults.ts`), each a closed solid of
   * triangles in the storey's heights; the roof is open under each dome and vault. Absent when the
   * roof has none.
   */
  readonly vaults?: readonly SceneVault[]
  /**
   * the stretches of the slab's, the roof's and the parapet's sides that lie flush with an
   * outside wall's face (`shellStrips`). Each is drawn in the wall's material, so the wall runs
   * unbroken from the ground to the roof, and is left out of the solid's own sides. Absent when no
   * side is flush with a wall.
   */
  readonly strips?: readonly SceneStrip[]
  /** stretches of those sides that lie close to an outside wall's face but not flush with it. They keep their colour. */
  readonly stripsLeft?: readonly SceneStripLeft[]
  /** MOD-5: the rooflights in the roof, each on its plane; the roof is open under each. Absent when it has none. */
  readonly rooflights?: readonly RooflightPlace[]
}

/** Which solid of a shell a strip or a gap belongs to. */
export type ShellPart = 'slab' | 'roof' | 'parapet'

/**
 * one stretch of a shell solid's side that lies on an outside wall's face: from `a` to `b`
 * on the plan, in the wall's material. `solid` is the place of the solid in its part (`slab` holds
 * several). Heights and `u` are at `a` then at `b`; `u` is the wall's texture coordinate there, so
 * a pattern runs on from the wall into the strip.
 */
export interface SceneStrip {
  readonly part: ShellPart
  readonly solid: number
  readonly wall: string
  readonly a: Vec2
  readonly b: Vec2
  readonly bottom: readonly [number, number]
  readonly top: readonly [number, number]
  readonly u: readonly [number, number]
  /** The wall is glass: the strip is the spandrel behind it, in the frame's colour. */
  readonly glazed?: true
}

/** a stretch of a shell solid's side that is near an outside wall's face, but not flush with it. */
export interface SceneStripLeft {
  readonly part: ShellPart
  readonly wall: string
  readonly a: Vec2
  readonly b: Vec2
}

/** LVL-47: a dome, a barrel vault or a tower on a roof, as one closed solid of triangles. */
export interface SceneVault {
  readonly id: string
  readonly kind: VaultKind
  readonly mesh: VaultMesh
}

const scenePieces = (pieces: MultiPolygon): ScenePiece[] => piecesAsRings(pieces)

/**
 * The shell of the storey `plan` is, or of the only floor of a plan that is no slice (LVL-4). Null
 * for a plan of several floors that is no slice: its floors would all stand at z = 0 (C5), and a
 * slab or a roof can only be placed on one.
 */
export function sceneShell(plan: FloorPlan): SceneShell | null {
  const { whole, floor } = wholePlan(plan)
  const floors = planFloors(whole)
  const id = floor ?? (floors.length === 1 ? floors[0]!.id : null)
  if (id === null) return null
  const elevations = floorElevations(whole)
  const envelope = floorEnvelope(whole, id, elevations)
  if (envelope === null) return null
  const base = elevations.floors.get(id)?.floorLevel ?? 0
  const slab: SceneSolid[] = []
  const openings = envelope.slab?.openings ?? []
  const open = openings.length === 0 ? null : cutOutline('union', openings[0]!.pieces, openings.slice(1).map((o) => o.pieces))
  if (envelope.slab !== null) {
    const { thickness } = envelope.slab
    if (envelope.slab.pieces.length > 0 && thickness > 0) slab.push({ pieces: scenePieces(envelope.slab.pieces), bottom: -thickness, top: 0 })
    for (const sunk of envelope.slab.sunken) {
      if (thickness > 0) slab.push({ pieces: scenePieces(sunk.pieces), bottom: sunk.offset - thickness, top: sunk.offset })
    }
  }
  // LVL-47: the roof open under its domes and vaults, which stand on it as solids of their own.
  const vaulted = floorVaults(whole, id)
  const roof = envelope.roof === null ? null : roofLessVaults(withEaves(whole, id, envelope), vaulted.openings)
  const vaults = roof === null ? [] : vaulted.solids.map((solid): SceneVault => ({ id: solid.id, kind: solid.kind, mesh: solid.mesh }))
  const roofSolid: SceneSolid | null = roof === null ? null : roofSolidOf(roof, base)
  const parapet: SceneSolid | null =
    roof?.parapet == null || roofSolid === null
      ? null
      : { pieces: scenePieces(roof.parapet.pieces), bottom: roofSolid.top, top: roofSolid.top + roof.parapet.height }
  return {
    floor: id, slab, roof: roofSolid, parapet,
    ...(open !== null && open.length > 0 && { open }),
    ...(vaults.length > 0 && { vaults }),
    ...(roof !== null && roof.rooflights.length > 0 && { rooflights: roof.rooflights })
  }
}

/**
 * MOD-5: a pitched roof that states no overhang reaches past its outside walls by the projection
 * the facade draws (`facadeRoofProjection`, `roofOverhang`), so the model, the elevations drawn
 * from it and the stills agree: its pieces take the new edge and each plane runs on down its
 * slope to it. A roof that states an overhang has it in its pieces already, and a flat roof ends
 * at its walls. Only this scene reads it: the roof's areas stay what the envelope worked out.
 */
function withEaves(whole: FloorPlan, floor: string, envelope: FloorEnvelope): FloorRoof {
  const roof = envelope.roof!
  const outline = envelope.outline
  const shape = roof.shape === null || outline === null ? null : floorRoofShape(whole, floor)
  if (shape === null || outline === null || shape.planes.length === 0 || overhangSides(shape.roof) !== null) return roof
  const flat = roof.flat
  const sloped = flat === undefined ? roof.pieces : (cutOutline('difference', roof.pieces, [flat.pieces]) ?? roof.pieces)
  const expanded = roofOverhang(sloped, outline)
  if (expanded === sloped) return roof
  const projected = roofFacetsOver(shape, expanded, roof.rooflights)
  // The canopies and the flat rest of a roof over part of the floor stay where they were.
  const kept = roof.facets.filter((f) => f.part !== undefined || (flat !== undefined && multiArea(cutOutline('intersection', f.pieces, [flat.pieces]) ?? []) > f.area / 2))
  const pieces = flat === undefined ? expanded : (cutOutline('union', expanded, [flat.pieces]) ?? roof.pieces)
  return { ...roof, pieces, facets: [...projected, ...kept] }
}

/** CNT-14: one box of a door or window (its frame, a leaf or its glass) on the plan, solid between two heights above the storey's floor. */
export interface SceneOpeningPart {
  readonly part: OpeningPartKind
  /** On the model's XY plane, counter-clockwise. */
  readonly outline: readonly Vec2[]
  readonly bottom: number
  readonly top: number
}

/**
 * CNT-14: a door or window in 3D, its frame, leaves and glass (`openingParts`), its leaves closed
 * and hung from the face of the wall the door opens toward. A doorless opening has none.
 */
export interface SceneOpening {
  readonly id: string
  readonly wallId: string
  readonly type: 'door' | 'window'
  /** Its kind as the plan states it, or null (a door then is one swinging leaf). */
  readonly kind: OpeningKind | null
  readonly parts: readonly SceneOpeningPart[]
  /**
   * VEW-78: a door whose type is glazed (`openingGlazed`): its leaves are glass in their frame.
   * Absent for a door that is not and for every window, whose glass is its `glass` parts.
   */
  readonly glazed?: true
  /**
   * MOD-5: a window whose top follows the roof, drawn exactly in 3D: its glass the shape of its hole
   * drawn in by the frame's face, its frame a mitred piece along each edge of it (`roofGlazing`).
   * It stands where `parts` (the strips the drawings read) stand: the 3D view and the files drawn
   * from it use these in their place. Heights are above the storey's floor.
   */
  readonly shaped?: readonly SceneShapedPart[]
}

/** MOD-5: one convex piece of a window's exact glazing: its frame or its glass. */
export interface SceneShapedPart {
  readonly part: 'frame' | 'glass'
  readonly solid: PartSolid
}

/**
 * CNT-14: a door's or window's boxes on the plan, from its wall's terms (`openingParts`). VEW-77:
 * `walls` are the walls about it, for an opening that runs on past its wall's end along a smooth
 * run (`openingRun.ts`).
 */
export function sceneOpening(opening: Opening, wall: Wall, walls: readonly Wall[] = [wall], top: readonly WallTopPoint[] | null = null, setAt: OpeningSetAt | null = null): SceneOpening | null {
  if (opening.type === 'opening') return null
  // VEW-119: a door or window set in its wall stands where its set puts it (`openingSet.ts`).
  // WRT-109: a window whose top follows the roof, its frame and glass cut to its head.
  const boxes = openingParts(opening, wall, setAt)
  const parts = followsRoof(opening) ? underHead(boxes, opening, headAlong(opening, wall, top)) : boxes
  if (parts.length === 0) return null
  const span = openingSpan(opening)
  const axis = openingAxis(walls, opening, wall)
  // VEW-77: a window on a curve, or across a joint, follows it facet by facet, each box on the
  // chord between two of the axis's points, so its frame and glass stay inside the wall's faces.
  if (opening.type === 'window' && axis !== null && axis.bends) {
    return { id: opening.id, wallId: wall.id, type: opening.type, kind: statedKind(opening.type, opening.kind), parts: parts.flatMap((p) => facetBoxes(p, axis.points)) }
  }
  // CNT-18: a door's leaves are rigid, so in a curved wall (or across a joint) its parts stand
  // square to the straight chord between its edges, their places along the curve drawn in to it.
  const curved = wall.arc !== undefined || (axis?.bends ?? false)
  const line = !curved ? wallAxis(wall) : axis?.bends === true ? axis.chord : openingChord(wall, span.from, span.to)
  const from = !curved ? 0 : span.from
  const along = !curved ? 1 : line.length / (span.to - span.from)
  const point = (at: number, across: number): Vec2 => ({
    x: line.start.x + line.dir.x * (at - from) * along + line.normal.x * across,
    y: line.start.y + line.dir.y * (at - from) * along + line.normal.y * across
  })
  // MOD-5: a window that follows the roof, in a straight wall, has its exact glazing besides the strips.
  const shaped =
    followsRoof(opening) && !curved
      ? roofGlazing(opening, wall, headAlong(opening, wall, top), setAt).map((piece) => ({
          part: piece.part,
          solid: glazingSolid(piece, (u, across, z) => ({ x: line.start.x + line.dir.x * u + line.normal.x * across, y: line.start.y + line.dir.y * u + line.normal.y * across, z }))
        }))
      : []
  return {
    id: opening.id,
    wallId: wall.id,
    type: opening.type,
    kind: statedKind(opening.type, opening.kind),
    ...(shaped.length > 0 && { shaped }),
    parts: parts.map((p) => ({
      part: p.part,
      // The normal is the axis turned counter-clockwise, so this order winds counter-clockwise.
      outline: [point(p.along[0], p.across[0]), point(p.along[1], p.across[0]), point(p.along[1], p.across[1]), point(p.along[0], p.across[1])],
      bottom: p.up[0],
      top: p.up[1]
    }))
  }
}

/**
 * VEW-77: one box of an opening split along its axis's points: a box on each chord between two
 * points that its `along` covers, the chord's normal the axis's side of its own wall's left face.
 */
function facetBoxes(p: OpeningBox, points: readonly AxisPoint[]): SceneOpeningPart[] {
  const out: SceneOpeningPart[] = []
  const none = tolerance('noLength')
  for (let k = 0; k + 1 < points.length; k++) {
    const a = points[k]!
    const b = points[k + 1]!
    const t0 = Math.max(p.along[0], a.at)
    const t1 = Math.min(p.along[1], b.at)
    if (t1 - t0 <= none || b.at - a.at <= none) continue
    const dir = normalize(sub(b.point, a.point))
    const normal = { x: -dir.y, y: dir.x }
    const on = (t: number, across: number): Vec2 => {
      const share = (t - a.at) / (b.at - a.at)
      return {
        x: a.point.x + (b.point.x - a.point.x) * share + normal.x * across,
        y: a.point.y + (b.point.y - a.point.y) * share + normal.y * across
      }
    }
    out.push({ part: p.part, outline: [on(t0, p.across[0]), on(t1, p.across[0]), on(t1, p.across[1]), on(t0, p.across[1])], bottom: p.up[0], top: p.up[1] })
  }
  return out
}

/**
 * The roof as a solid of the storey: level pieces at its underside, or (LVL-6) each plane's pieces
 * raised onto that plane, as thick as the roof.
 */
function roofSolidOf(roof: FloorRoof, base: number): SceneSolid {
  const sloped = roof.facets.some((f) => f.plane.gx !== 0 || f.plane.gy !== 0)
  if (!sloped) {
    const bottom = roof.bottom - base
    // LVL-26: a flat roof stepped up over a room that rises past the storey: each piece over such a
    // room is raised by how far that room's top is above the storey's.
    if (roof.facets.length > 1) {
      const pieces = roof.facets.flatMap((facet) => {
        const up = facet.plane.z0 - bottom
        return scenePieces(facet.pieces).map((piece) => (Math.abs(up) <= tolerance('sameFloorLevel') ? piece : { ...piece, rise: { z0: up, gx: 0, gy: 0 } }))
      })
      return { pieces, bottom, top: bottom + roof.thickness }
    }
    const pieces = roof.facets.length === 1 ? roof.facets[0]!.pieces : roof.pieces
    return { pieces: scenePieces(pieces), bottom, top: bottom + roof.thickness }
  }
  const pieces = roof.facets.flatMap((facet) => scenePieces(facet.pieces).map((piece) => ({ ...piece, rise: facet.plane })))
  return { pieces, bottom: 0, top: roof.thickness }
}

/**
 * CNT-16: a column, raised once, whole, from its own floor's z = 0 to its top (`columnRise`): its
 * footprint, counter-clockwise, solid from `bottom` to `top`.
 */
export interface SceneColumn {
  readonly id: string
  readonly shape: 'square' | 'round'
  readonly outline: readonly Vec2[]
  readonly bottom: number
  readonly top: number
}

/**
 * CNT-42: a fixture or a piece of furniture, raised on the floor of the room it stands in as the
 * plain blocks its kind gives (`itemSolid`, the kinds registry): each block's outline,
 * counter-clockwise, solid from `bottom` to `top`, in metres above its storey's z = 0.
 */
export interface SceneItem {
  readonly id: string
  readonly kind: string
  readonly blocks: readonly ItemBlock[]
  /** CNT-70: the light a light item gives (`itemLight`), its point lifted as its blocks are; none for any other kind. */
  readonly light?: ItemLight
  /** MOD-4: where the plan stands it, so a file can write it once in its own frame and place it. The blocks are where it stands. */
  readonly place?: ItemPlace
  /**
   * MOD-5: the item is drawn as itself, from its fitting (`Scene3D.fittings`, id `deck:<id>` or `run:<id>`), by the
   * views and the files that draw fittings; `blocks` stay what they were for every reader that draws blocks.
   */
  readonly detailed?: true
}

/**
 * LVL-43: a raked room's rows, as blocks standing on its floor, each as high as its row: drawn as
 * a stair's treads are.
 */
export interface SceneRake {
  readonly roomId: string
  readonly name: string
  readonly blocks: readonly SceneStairBlock[]
}

/**
 * SHT-63: a part of the facade on this floor (a chimney, a dormer, a fascia, a sign band, a
 * pilaster, a stall riser or a louvre's blades), as convex solids, heights above its storey's
 * z = 0. `onRoof` on a chimney and a dormer, which stand on or through the roof.
 */
export interface SceneFacadePart {
  readonly id: string
  readonly kind: FacadePartKind
  readonly onRoof: boolean
  readonly solids: readonly PartSolid[]
}

export interface Scene3D {
  readonly walls: readonly SceneWall[]
  /** CNT-14: the frames, leaves and glass of the doors and windows the walls hold. */
  readonly openings: readonly SceneOpening[]
  readonly slabs: readonly SceneSlab[]
  readonly dividers: readonly SceneDivider[]
  /** The stairs that rise from this floor (LVL-3); empty when the plan states none. */
  readonly stairs: readonly SceneStair[]
  /** CNT-16: the columns raised from this floor, each once, whole; `buildScene` always gives the list, empty when the plan states none. */
  readonly columns?: readonly SceneColumn[]
  /** LVL-43: each raked room's rows, as blocks on its floor; `buildScene` always gives the list, empty when no room is raked. */
  readonly rakes?: readonly SceneRake[]
  /** CNT-42: the items standing on this floor, each by its kind's blocks; `buildScene` always gives the list, empty when the plan states none. */
  readonly items?: readonly SceneItem[]
  /** VEW-101: the ramps that rise from this floor, each its sloping slab (`parkingSolids.ts`); given only when the plan states ramps. */
  readonly ramps?: readonly SceneRamp[]
  /** VEW-101: the parking bays on this floor, each the ring of its painted lines; given only when the plan states bays. */
  readonly bays?: readonly SceneBay[]
  /** The slab under this floor and the roof over its parts with nothing above (LVL-4), or null. */
  readonly shell: SceneShell | null
  /** SHT-63: the parts of its facade and its roof's dormers; `buildScene` gives the list only when there are some. */
  readonly facadeParts?: readonly SceneFacadePart[]
  /**
   * ARE-92: a massing floor (C17, an outline and no walls) as one solid block from its floor to
   * its ceiling (`massingBlock`); absent on any other floor.
   */
  readonly massing?: SceneSolid
  /**
   * MOD-3: the guards of this floor, each drawn as what it is (`sceneGuards`): the railings the plan
   * states, which are no walls here, and the guards Grid takes along open edges over a drop;
   * given only when there are some.
   */
  readonly guards?: readonly SceneGuard[]
  /**
   * MOD-3: the glass walls of this floor as panes and members (`sceneGlassWalls`); given only when
   * there are some. Their walls stay in `walls` for their elevations, and are not drawn solid.
   */
  readonly glassWalls?: readonly SceneGlassWall[]
  /**
   * MOD-5: the parts the plan states, drawn as themselves (`fittings3d.ts`): decks, kitchen runs, rooflights and downstand beams.
   * Given only when there are some; the views and the files that draw them read them, the drawings and the IFC never do.
   */
  readonly fittings?: readonly SceneFitting[]
  /** Plan envelope, for framing the camera. */
  readonly bounds: Bounds
  /** Height of the tallest wall. */
  readonly height: number
  readonly issues: readonly Issue[]
}

/**
 * The opening rectangle in local coordinates, winding clockwise.
 *
 * The order of the points is deliberate: up the left edge, across the top and
 * down the right. That yields a negative area, opposite to the outline's.
 */
function holeFrom(opening: Opening): Vec2[] {
  const span = openingSpan(opening)
  const top = opening.sill + opening.height
  return [
    { x: span.from, y: opening.sill },
    { x: span.from, y: top },
    { x: span.to, y: top },
    { x: span.to, y: opening.sill }
  ]
}

/**
 * The wall elevation, with its holes.
 *
 * Returns `null` for a virtual wall: there is no substance to raise.
 */
export function wallElevation(
  wall: Wall,
  openings: readonly Opening[] = [],
  ends: WallEnds = SQUARE_ENDS,
  top: readonly WallTopPoint[] | null = null
): WallElevation | null {
  if (wall.virtual) return null

  const length = wallLength(wall)

  // Counter-clockwise, starting at the foot of `start`. LVL-6: a wall the roof cuts has the top the
  // roof leaves it (`wallTopProfile`), walked back from the far end.
  const outline: Vec2[] =
    top === null
      ? [
          { x: 0, y: 0 },
          { x: length, y: 0 },
          { x: length, y: wall.height },
          { x: 0, y: wall.height }
        ]
      : [{ x: 0, y: 0 }, { x: length, y: 0 }, ...[...top].reverse().map((p) => ({ x: p.u, y: p.z }))]
  const height = top === null ? wall.height : Math.max(...top.map((p) => p.z))

  return {
    wallId: wall.id,
    outline,
    // WRT-109: a window whose top follows the roof is cut to its shape under the wall's top.
    holes: openings.map((o) => (followsRoof(o) ? openingShape(o, headAlong(o, wall, top)) : holeFrom(o))),
    thickness: wall.thickness,
    length,
    height,
    ends
  }
}

/** The wall's orthonormal basis, in model coordinates. A curved wall's is its first piece's (CNT-18). */
export function wallBasis(wall: Wall): WallBasis {
  if (wall.arc !== undefined) {
    const first = wallSegments(wall)[0]!
    return basisOf(first.start, first.end)
  }
  const axis = wallAxis(wall)
  return {
    origin: { x: axis.start.x, y: axis.start.y, z: 0 },
    along: { x: axis.dir.x, y: axis.dir.y, z: 0 },
    up: { x: 0, y: 0, z: 1 },
    across: { x: -axis.normal.x, y: -axis.normal.y, z: 0 }
  }
}

function basisOf(from: Vec2, to: Vec2): WallBasis {
  const dir = normalize(sub(to, from))
  return {
    origin: { x: from.x, y: from.y, z: 0 },
    along: { x: dir.x, y: dir.y, z: 0 },
    up: { x: 0, y: 0, z: 1 },
    across: { x: dir.y, y: -dir.x, z: 0 }
  }
}

/**
 * A curved wall's straight pieces in 3D (CNT-18). Each run of `wallParts` is followed by chords
 * at the curve's stations: a solid run, and (VEW-77) an opening's lintel and sill too, so the
 * wall over and under a wide window bows with the rest of it. Where two chords meet, both are mitred on the line that halves the turn,
 * so their faces meet edge to edge; at an end of the wall, the joint's reach is taken along the
 * end chord.
 */
export function curvedWallPieces(wall: Wall, openings: readonly Opening[] = [], ends: WallEnds = SQUARE_ENDS, perCircle?: number): SceneWallPiece[] {
  const curve = wallCurve(wall)
  if (curve === null || wall.virtual) return []
  const parts = wallParts(wall, openings)
  // Every chord, by where it runs along the curve; a lintel and its sill share theirs.
  const runs: { from: number; to: number; zFrom: number; zTo: number }[] = []
  for (const part of parts) {
    const stations = curveStationsBetween(curve, part.from, part.to, perCircle)
    for (let k = 0; k + 1 < stations.length; k++) runs.push({ from: stations[k]!, to: stations[k + 1]!, zFrom: part.zFrom, zTo: part.zTo })
  }
  const breaks = [...new Set(runs.flatMap((run) => [run.from, run.to]))].sort((a, b) => a - b)
  const point = (s: number): Vec2 => wallPointAt(wall, s)
  const none = tolerance('noLength')
  const chordAt = (from: number): Vec2 | null => {
    const i = breaks.findIndex((b) => Math.abs(b - from) <= none)
    if (i < 0) return null
    const next = breaks[i + 1] ?? (curve.closed ? breaks[1] : undefined)
    if (next === undefined) return null
    const to = next < from ? next + curve.length : next
    return normalize(sub(point(to), point(from)))
  }
  const chordTo = (to: number): Vec2 | null => {
    const i = breaks.findIndex((b) => Math.abs(b - to) <= none)
    if (i < 0) return null
    const prev = i > 0 ? breaks[i - 1] : curve.closed ? breaks[breaks.length - 2] : undefined
    if (prev === undefined) return null
    return normalize(sub(point(to), point(prev > to ? prev - curve.length : prev)))
  }
  const half = wall.thickness / 2
  const mitre = (a: Vec2 | null, b: Vec2 | null): { left: number; right: number } => {
    if (a === null || b === null) return { left: 0, right: 0 }
    const reach = half * Math.tan(Math.atan2(cross(a, b), dot(a, b)) / 2)
    return { left: -reach, right: reach }
  }
  const total = curve.length
  return runs.flatMap((run) => {
    const a = point(run.from)
    const b = point(run.to)
    const length = Math.hypot(b.x - a.x, b.y - a.y)
    if (length <= none || run.zTo - run.zFrom <= none) return []
    const dir = normalize(sub(b, a))
    const atStart = !curve.closed && run.from <= none
    const atEnd = !curve.closed && run.to >= total - none
    const pieceEnds: WallEnds = {
      start: atStart ? ends.start : mitre(chordTo(run.from), dir),
      end: atEnd ? ends.end : mitre(dir, chordAt(run.to))
    }
    const elevation: WallElevation = {
      wallId: wall.id,
      outline: [
        { x: 0, y: run.zFrom },
        { x: length, y: run.zFrom },
        { x: length, y: run.zTo },
        { x: 0, y: run.zTo }
      ],
      holes: [],
      thickness: wall.thickness,
      length,
      height: run.zTo - run.zFrom,
      ends: pieceEnds
    }
    return [{ elevation, basis: basisOf(a, b), from: run.from }]
  })
}

/** A room's slab polygon, with its holes. The same ones the plan view draws. */
export function roomSlab(room: Room, index: PlanIndex): SceneSlab | null {
  const shape = tryRoomShape(room, index)
  if (!shape) return null
  const offset = roomFloorOffset(room)
  const kind = outdoorKind(room)
  return {
    roomId: room.id,
    name: room.name,
    polygon: shape.polygon,
    holes: shape.holes,
    ...(offset !== 0 && { offset }),
    ...(kind === null ? {} : { outdoor: { kind, roofed: outdoorRoofed(room) === true } })
  }
}

/**
 * LVL-27: a room's floor where its storey's slab is open: none for a void (LVL-4), and for any
 * other room the room less the opening, when the opening reaches into it; else the slab as it is.
 */
function openFloor(slab: SceneSlab, isVoid: boolean, open: MultiPolygon | undefined): SceneSlab {
  if (isVoid) return { ...slab, pieces: [] }
  if (open === undefined) return slab
  const whole: MultiPolygon = [[ringOf(slab.polygon), ...slab.holes.map(ringOf)]]
  const over = cutOutline('intersection', whole, [open])
  if (over === null || !(multiArea(over) > tolerance('noArea'))) return slab
  const left = cutOutline('difference', whole, [open]) ?? []
  return { ...slab, pieces: scenePieces(left.filter((polygon) => polygonArea(polygon) > tolerance('noArea'))) }
}

/**
 * Elevation area with the holes taken out.
 *
 * It exists for the tests: multiplied by the thickness it gives the wall
 * volume, and that equality catches any arithmetic slip in the elevation.
 */
export function elevationArea(elevation: WallElevation): number {
  const solid = Math.abs(signedArea(elevation.outline))
  const holes = elevation.holes.reduce((sum, hole) => sum + Math.abs(signedArea(hole)), 0)
  return solid - holes
}

/**
 * Builds the whole scene.
 *
 * Mirrors `buildFloorPlan()`: it leans on the same validation and skips what
 * cannot be built instead of failing.
 */
export interface SceneOptions {
  /** The shell, when the caller has worked it out already (`sceneShell`). */
  readonly shell?: SceneShell | null
  /**
   * VEW-73: the straight pieces a whole circle of curved wall is raised with, for a 3D file asked
   * to be lighter or finer (`ARC_SEGMENTS_RANGE`); left out, as many as the plan is traced with.
   */
  readonly arcSegments?: number
  /** ARE-92: the massing block, when the caller has worked it out already (`massingBlock`). */
  readonly massing?: SceneSolid | null
  /** MOD-5: each roofed outdoor space stands on posts instead of walls (`withPorchPosts`), as the 3D views and the files that draw it ask. */
  readonly porch?: boolean
}

/**
 * SHT-61: the wall a dividing line carries (`carriedWall`), as a scene wall from its foot to its
 * top, curved pieces and all; null when it carries none.
 */
function carriedSceneWall(plan: FloorPlan, line: Wall, index: PlanIndex, arcSegments?: number): SceneWall | null {
  const carried = carriedWall(plan, line)
  const elevation = carried === null ? null : wallElevation(carried.wall)
  if (carried === null || elevation === null) return null
  const lift = (e: WallElevation): WallElevation => ({ ...e, outline: e.outline.map((p) => (p.y <= 0 ? { x: p.x, y: carried.from } : p)) })
  return {
    id: line.id,
    elevation: lift(elevation),
    basis: wallBasis(carried.wall),
    exposure: wallExposure(index, line.id),
    revision: `${wallRevision(carried.wall)}^${carried.from}`,
    ...(carried.wall.arc !== undefined && { pieces: curvedWallPieces(carried.wall, [], SQUARE_ENDS, arcSegments).map((piece) => ({ ...piece, elevation: lift(piece.elevation) })) })
  }
}

// Where each wall's textures start: where each wall's textures start, and which sides of the shell are flush with them.

type Face = 'left' | 'right'
const FACES: readonly Face[] = ['right', 'left']

/** How far a face reaches along its wall: from `lo` to `hi`, in metres along the wall's axis. */
const faceExtent = (e: WallElevation, face: Face): readonly [number, number] => [-e.ends.start[face], e.length + e.ends.end[face]]

/** One straight run of a wall: the wall itself, or a piece of its curve. */
interface FaceSource {
  readonly elevation: WallElevation
  readonly basis: WallBasis
  readonly from?: number
}

const sourcesOf = (wall: Pick<SceneWall, 'elevation' | 'basis' | 'pieces'>): readonly FaceSource[] => wall.pieces ?? [{ elevation: wall.elevation, basis: wall.basis, from: 0 }]

/** Pieces of one curve that start at one place (a lintel, a sill and the runs between) share a key, to the millimetre. */
const stationKey = (source: FaceSource): number => Math.round((source.from ?? 0) * 1000)

/** Where each source's face starts, counted along the wall's whole face, and the face's whole length. */
function faceLayout(sources: readonly FaceSource[]): { readonly start: readonly Record<Face, number>[]; readonly total: Record<Face, number> } {
  const keys = [...new Set(sources.map(stationKey))].sort((a, b) => a - b)
  const at = new Map<number, Record<Face, number>>()
  const run: Record<Face, number> = { left: 0, right: 0 }
  for (const key of keys) {
    at.set(key, { ...run })
    const source = sources.find((s) => stationKey(s) === key)!
    for (const face of FACES) {
      const [lo, hi] = faceExtent(source.elevation, face)
      run[face] += hi - lo
    }
  }
  return { start: sources.map((s) => at.get(stationKey(s))!), total: run }
}

/** a face's texture coordinate along it: `u = a + dir * s`, `s` metres along the wall's axis. */
export interface FaceU {
  readonly a: number
  readonly dir: 1 | -1
}

export interface WallFaceU {
  readonly right: FaceU
  readonly left: FaceU
}

/**
 * along each face of a wall (one entry for each straight piece of a curved wall, in the
 * order of `pieces`), the texture's u in metres, running to the right as the face is seen from the
 * side it faces. The right face (the one `across` points at) starts at the wall's start, the left
 * face at the wall's far end; a curved wall's u runs on from piece to piece, so it is the length
 * along the face. The outside face of a wall in the building's ring (`setOut`) starts where the
 * ring's previous wall ended.
 */
export function wallFaceUs(wall: Pick<SceneWall, 'elevation' | 'basis' | 'pieces' | 'setOut'>): readonly WallFaceU[] {
  const sources = sourcesOf(wall)
  const layout = faceLayout(sources)
  return sources.map((source, k) => {
    const make = (face: Face): FaceU => {
      const [lo] = faceExtent(source.elevation, face)
      const u0 = wall.setOut?.outer === face ? wall.setOut.u0 : 0
      const before = layout.start[k]![face]
      return face === 'right' ? { a: u0 + before - lo, dir: 1 } : { a: u0 + layout.total[face] - before + lo, dir: -1 }
    }
    return { right: make('right'), left: make('left') }
  })
}

/** A point on a face of one run of a wall, `s` metres along its axis, in the plan. */
function facePoint(source: FaceSource, face: Face, s: number): Vec2 {
  const half = (source.elevation.thickness / 2) * (face === 'right' ? 1 : -1)
  const { origin, along, across } = source.basis
  return { x: origin.x + along.x * s + across.x * half, y: origin.y + along.y * s + across.y * half }
}

interface SideStretch {
  readonly from: number
  readonly to: number
  readonly left: readonly string[]
  readonly right: readonly string[]
}

/** The side of a wall that looks out, from the rooms on its two sides; null where neither does or both do equally. */
function outerSide(wallId: string, sides: ReadonlyMap<string, { readonly stretches: readonly SideStretch[] }>, outdoor: ReadonlySet<string>): Face | null {
  let left = 0
  let right = 0
  for (const stretch of sides.get(wallId)?.stretches ?? []) {
    const inLeft = stretch.left.some((id) => !outdoor.has(id))
    const inRight = stretch.right.some((id) => !outdoor.has(id))
    if (inLeft && !inRight) right += stretch.to - stretch.from
    if (inRight && !inLeft) left += stretch.to - stretch.from
  }
  return left === right ? null : left > right ? 'left' : 'right'
}

/** How far apart two walls' faces may end and still be one run round the building: a butt joint's reach. */

/**
 * where the outside face of each outside wall starts, going round the building once with the
 * outside on the right (counter-clockwise), each wall starting where the one before ended. A closed
 * ring starts at its corner farthest from the default camera, the back, so the part of a brick it
 * does not close on falls there; an open run starts at its first wall.
 */
function ringStarts(walls: readonly SceneWall[], outers: ReadonlyMap<string, Face>): ReadonlyMap<string, WallSetOut> {
  interface Run {
    readonly id: string
    readonly outer: Face
    readonly start: Vec2
    readonly end: Vec2
    readonly length: number
  }
  const runs: Run[] = []
  for (const wall of walls) {
    const outer = outers.get(wall.id)
    if (outer === undefined) continue
    const sources = sourcesOf(wall)
    const keys = sources.map(stationKey)
    const first = sources[keys.indexOf(Math.min(...keys))]!
    const last = sources[keys.indexOf(Math.max(...keys))]!
    const [firstLo] = faceExtent(first.elevation, outer)
    const [, lastHi] = faceExtent(last.elevation, outer)
    const [begin, finish] = [facePoint(first, outer, firstLo), facePoint(last, outer, lastHi)]
    runs.push({ id: wall.id, outer, start: outer === 'right' ? begin : finish, end: outer === 'right' ? finish : begin, length: faceLayout(sources).total[outer] })
  }
  const gap = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.y - b.y)
  const pairs: { from: number; to: number; gap: number }[] = []
  for (const [i, a] of runs.entries()) {
    for (const [j, b] of runs.entries()) {
      if (i !== j && gap(a.end, b.start) <= tolerance('ringReach')) pairs.push({ from: i, to: j, gap: gap(a.end, b.start) })
    }
  }
  pairs.sort((x, y) => x.gap - y.gap || x.from - y.from || x.to - y.to)
  const next = new Map<number, number>()
  const hasPrev = new Set<number>()
  for (const pair of pairs) {
    if (next.has(pair.from) || hasPrev.has(pair.to)) continue
    next.set(pair.from, pair.to)
    hasPrev.add(pair.to)
  }
  const out = new Map<string, WallSetOut>()
  const seen = new Set<number>()
  const walk = (first: number): void => {
    let offset = 0
    for (let at: number | undefined = first; at !== undefined && !seen.has(at); at = next.get(at)) {
      seen.add(at)
      const run = runs[at]!
      out.set(run.id, { outer: run.outer, u0: offset })
      offset += run.length
    }
  }
  for (const [i] of runs.entries()) if (!hasPrev.has(i)) walk(i)
  // What is left is closed rings: each starts at its corner farthest from the camera, which looks from the south-east.
  for (;;) {
    let best: number | null = null
    for (const [i, run] of runs.entries()) {
      if (seen.has(i)) continue
      if (best === null || run.start.y - run.start.x > runs[best]!.start.y - runs[best]!.start.x) best = i
    }
    if (best === null) break
    walk(best)
  }
  return out
}


interface FaceSegment {
  readonly wall: string
  readonly glazed: boolean
  readonly a: Vec2
  readonly b: Vec2
  /** The direction the face looks. */
  readonly n: Vec2
  readonly u: readonly [number, number]
}

/** The outside faces of the ring's walls, each straight run of them once. */
function outerSegments(walls: readonly SceneWall[], skip: ReadonlySet<string>): FaceSegment[] {
  const out: FaceSegment[] = []
  for (const wall of walls) {
    const outer = wall.setOut?.outer
    if (outer === undefined || wall.cut === true || skip.has(wall.id)) continue
    const faces = wallFaceUs(wall)
    const taken = new Set<number>()
    for (const [k, source] of sourcesOf(wall).entries()) {
      if (taken.has(stationKey(source))) continue
      taken.add(stationKey(source))
      const [lo, hi] = faceExtent(source.elevation, outer)
      const sign = outer === 'right' ? 1 : -1
      const { a: base, dir } = faces[k]![outer]
      out.push({
        wall: wall.id,
        glazed: wall.glazed === true,
        a: facePoint(source, outer, lo),
        b: facePoint(source, outer, hi),
        n: { x: source.basis.across.x * sign, y: source.basis.across.y * sign },
        u: [base + dir * lo, base + dir * hi]
      })
    }
  }
  return out
}

/**
 * for every edge of the slab's, the roof's and the parapet's outlines that runs within 20 mm
 * of an outside wall's face, the stretch of it the wall's face covers, so that stretch of the side
 * is drawn in the wall's material. Stretches near a face (within 150 mm) but not flush with it are
 * returned apart: they keep their colour. A wall whose type keeps its slabs exposed has no face here.
 */
export function shellStrips(shell: SceneShell, walls: readonly SceneWall[], exposed: ReadonlySet<string> = new Set()): { readonly strips: readonly SceneStrip[]; readonly left: readonly SceneStripLeft[] } {
  const segments = outerSegments(walls, exposed)
  const strips: SceneStrip[] = []
  const left: SceneStripLeft[] = []
  if (segments.length === 0) return { strips, left }
  const reach = tolerance('stripReach')
  const near = tolerance('stripNear')
  const parts: readonly (readonly [ShellPart, readonly SceneSolid[]])[] = [
    ['slab', shell.slab],
    ['roof', shell.roof === null ? [] : [shell.roof]],
    ['parapet', shell.parapet === null ? [] : [shell.parapet]]
  ]
  for (const [part, solids] of parts) {
    for (const [solidIndex, solid] of solids.entries()) {
      if (!(solid.top > solid.bottom)) continue
      for (const piece of solid.pieces) {
        const lift = (p: Vec2): number => (piece.rise === undefined ? 0 : planeAt(piece.rise, p))
        for (const ring of [piece.outline, ...piece.holes]) {
          for (let i = 0; i < ring.length; i++) {
            const p = ring[i]!
            const q = ring[(i + 1) % ring.length]!
            const length = Math.hypot(q.x - p.x, q.y - p.y)
            if (!(length > 0)) continue
            const d = { x: (q.x - p.x) / length, y: (q.y - p.y) / length }
            // The outside of a solid lies on the right of its outline's edges.
            const n = { x: d.y, y: -d.x }
            const at = (t: number): Vec2 => ({ x: p.x + d.x * t, y: p.y + d.y * t })
            const covered: { lo: number; hi: number; segment: FaceSegment }[] = []
            for (const segment of segments) {
              if (n.x * segment.n.x + n.y * segment.n.y < tolerance('stripAlign')) continue
              const ta = (segment.a.x - p.x) * d.x + (segment.a.y - p.y) * d.y
              const tb = (segment.b.x - p.x) * d.x + (segment.b.y - p.y) * d.y
              const lo = Math.max(0, Math.min(ta, tb))
              const hi = Math.min(length, Math.max(ta, tb))
              if (!(hi - lo > tolerance('stripLeast'))) continue
              const offset = (t: number): number => Math.abs((at(t).x - segment.a.x) * segment.n.x + (at(t).y - segment.a.y) * segment.n.y)
              const worst = Math.max(offset(lo), offset(hi))
              if (worst <= reach) covered.push({ lo, hi, segment })
              else if (worst <= near) left.push({ part, wall: segment.wall, a: at(lo), b: at(hi) })
            }
            covered.sort((x, y) => x.lo - y.lo || x.hi - y.hi)
            let cursor = 0
            for (const { lo, hi, segment } of covered) {
              const from = Math.max(lo, cursor)
              cursor = Math.max(cursor, hi)
              if (!(hi - from > tolerance('stripLeast'))) continue
              const [a, b] = [at(from), at(hi)]
              const span = Math.hypot(segment.b.x - segment.a.x, segment.b.y - segment.a.y)
              const uAt = (pt: Vec2): number => {
                const t = ((pt.x - segment.a.x) * (segment.b.x - segment.a.x) + (pt.y - segment.a.y) * (segment.b.y - segment.a.y)) / (span * span)
                return segment.u[0] + Math.min(1, Math.max(0, t)) * (segment.u[1] - segment.u[0])
              }
              strips.push({
                part,
                solid: solidIndex,
                wall: segment.wall,
                a,
                b,
                bottom: [solid.bottom + lift(a), solid.bottom + lift(b)],
                top: [solid.top + lift(a), solid.top + lift(b)],
                u: [uAt(a), uAt(b)],
                ...(segment.glazed && { glazed: true as const })
              })
            }
          }
        }
      }
    }
  }
  return { strips, left }
}

/** The shell with its strips: the sides flush with an outside wall's face, kept apart to be drawn in the wall's material. */
function withStrips(shell: SceneShell, walls: readonly SceneWall[], exposed: ReadonlySet<string>): SceneShell {
  const { strips, left } = shellStrips(shell, walls, exposed)
  return strips.length === 0 && left.length === 0 ? shell : { ...shell, ...(strips.length > 0 && { strips }), ...(left.length > 0 && { stripsLeft: left }) }
}

/** MOD-5: the height of the ceiling over an item's room floor, which a run's cornice hangs from; 0 for an item that has none to hang from. */
function ceilingOver(plan: FloorPlan, item: Item, room: Room | null): number {
  if (item.run?.cornice === undefined) return 0
  if (room !== null && room.height !== undefined && room.height > 0) return room.height
  // A room under a pitched roof with no height of its own has its ceiling at the tops of its walls, not up in the roof.
  const walls = room === null ? [] : room.boundary.flatMap((id) => plan.walls.filter((w) => w.id === id && w.virtual !== true).map((w) => w.height))
  if (walls.length > 0) return Math.min(...walls) - (room === null ? 0 : roomFloorOffset(room))
  const { whole } = wholePlan(plan)
  const clear = floorElevations(whole).floors.get(floorOf(item))?.clearHeight
  return clear === undefined ? 0 : clear - (room === null ? 0 : roomFloorOffset(room))
}

/**
 * MOD-5: the beams of a whole plan and its floors' levels, laid out once for it: every floor's slice
 * of one plan shares the same whole, so a building of N storeys lays its beams out once, not N times.
 */
const BEAMS = new WeakMap<FloorPlan, { beams: readonly PlanBeam[]; levels: ReadonlyMap<string, number> }>()
function beamsOf(whole: FloorPlan): { beams: readonly PlanBeam[]; levels: ReadonlyMap<string, number> } {
  let own = BEAMS.get(whole)
  if (own === undefined) {
    const levels = new Map<string, number>()
    for (const [id, storey] of floorElevations(whole).floors) levels.set(id, storey.floorLevel)
    own = { beams: planBeams(whole), levels }
    BEAMS.set(whole, own)
  }
  return own
}

/**
 * MOD-5: the plan with each roofed outdoor space on posts. A floor's slice is cut again from the
 * whole plan so it still leads back to it (a stair reads its other floor from there); a plan with
 * no such space is returned as it is, and reads nothing more.
 */
function onPorchPosts(plan: FloorPlan): FloorPlan {
  if (porchWalls(plan).size === 0) return plan
  const { whole, floor } = wholePlan(plan)
  return floor === null ? withPorchPosts(plan) : planForFloor(withPorchPosts(whole), floor)
}

export function buildScene(stated: FloorPlan, options: SceneOptions = {}): Scene3D {
  // CNT-10: the model is the building as it will be after the work.
  const plan = planInState(options.porch === true ? onPorchPosts(stated) : stated, 'after')
  const index = indexPlan(plan)
  const { issues, broken } = validatePlan(plan, index)

  const walls: SceneWall[] = []
  const openings: SceneOpening[] = []
  const dividers: SceneDivider[] = []
  const extent: Vec2[] = []
  let height = 0
  // The corners, joined as the drawing joins them (SHT-2).
  const sound = plan.walls.filter((wall) => !broken.has(wall.id))
  const joints = wallJoints(sound, plan)
  // VEW-77: the openings that run on from one wall of a smooth run onto the next.
  const guests = runGuests(sound, plan.openings.filter((o) => !broken.has(o.id)))

  for (const wall of plan.walls) {
    if (broken.has(wall.id)) continue

    const path = wallPath(wall)
    extent.push(...path)
    if (wall.virtual) {
      const [from, to] = [fromTuple(wall.start), fromTuple(wall.end)]
      dividers.push({ wallId: wall.id, from, to, ...(wall.arc !== undefined && { path }) })
      // SHT-61: the wall it carries above it, raised from its foot.
      const carried = carriedSceneWall(plan, wall, index, options.arcSegments)
      if (carried !== null) {
        walls.push(carried)
        if (carried.elevation.height > height) height = carried.elevation.height
      }
      continue
    }

    // LVL-5 (C19): a wall through floors is raised once, whole, from its own floor, with its
    // openings as stated; on the floors above it is there already.
    const whole = wholeWall(wall, openingsCutting(openingsOf(index, wall.id).filter((o) => !broken.has(o.id)), guests, wall.id))
    if (whole === null) continue
    const usable = whole.openings
    const ends = joints.get(wall.id)
    const top = whole.wall === wall ? wallTopProfile(plan, wall) : null
    const elevation = wallElevation(whole.wall, usable, ends, top)
    if (!elevation) continue

    // MOD-3: a railing is no wall: it is drawn as its guard (`sceneGuards`), and the gate in it is its own.
    if (!isGuardWall(wall)) {
      walls.push({
        id: wall.id,
        elevation,
        basis: wallBasis(wall),
        exposure: wallExposure(index, wall.id),
        revision: wallRevision(whole.wall, usable, ends, top),
        ...(wall.arc !== undefined && { pieces: curvedWallPieces(whole.wall, usable, ends, options.arcSegments) }),
        ...(wallGlazed(plan, wall) && { glazed: true as const }),
        ...(partyWall(wall) && { cut: true as const })
      })
    }
    if (elevation.height > height) height = elevation.height
    for (const opening of usable) {
      // A copy cut from another wall's opening is drawn there, once.
      if (opening.wall !== wall.id) continue
      const parts = sceneOpening(opening, wall, sound, top, planOpeningSetAt(plan, opening, wall))
      if (parts !== null) openings.push(parts.type === 'door' && openingGlazed(plan, opening) ? { ...parts, glazed: true } : parts)
    }
  }

  // The bounds stay the walls' axes and the rooms, as before: the shell reaches out to the walls'
  // faces, which the bounds do not frame either.
  // the outside walls' faces, going round the building, and the shell's sides flush with them.
  const sides = planWallSides(index)
  const outdoor = outdoorIds(plan)
  const outers = new Map<string, Face>()
  for (const wall of walls) {
    if (wall.exposure !== 'exterior' || wall.cut === true) continue
    const outer = outerSide(wall.id, sides, outdoor)
    if (outer !== null) outers.set(wall.id, outer)
  }
  const ring = ringStarts(walls, outers)
  const ringed = walls.map((wall) => (ring.has(wall.id) ? { ...wall, setOut: ring.get(wall.id)! } : wall))
  walls.length = 0
  walls.push(...ringed)
  const baseShell = options.shell !== undefined ? options.shell : sceneShell(plan)
  // A wall type that keeps its slabs exposed keeps the slab's colour (`exposedSlabs`).
  const exposed = new Set(plan.walls.filter((wall) => (wallTypeOf(plan, wall) as { readonly exposedSlabs?: unknown } | null)?.exposedSlabs === true).map((wall) => wall.id))
  const shell = baseShell === null ? null : withStrips(baseShell, walls, exposed)

  const slabs: SceneSlab[] = []
  // A zone's floor is its room's (CNT-8): one slab, the room's.
  const zones = roomZones(index)
  for (const room of plan.rooms) {
    if (broken.has(room.id) || zones.zoneOf.has(room.id)) continue
    const slab = roomSlab(room, index)
    if (!slab) continue
    slabs.push(openFloor(slab, room.void === true, shell?.open))
    extent.push(...slab.polygon)
  }

  // The stairs that rise from this floor, read from the plan it was cut from (LVL-3). A plan that
  // is no slice draws every stair, each rising from its lower floor's z = 0, as its walls do (C5).
  const stairs: SceneStair[] = []
  if ((plan.stairs ?? []).length > 0) {
    const { whole, floor } = wholePlan(plan)
    const levels = floorElevations(whole).floors
    for (const stair of planStairs(plan, floor === null ? () => broken : brokenOnFloor).stairs) {
      if (floor !== null && stair.lower.floor !== floor) continue
      const scene = stairBlocks(stair, levels.get(stair.lower.floor)?.floorLevel ?? 0)
      stairs.push(scene)
      for (const block of scene.blocks) extent.push(...block.outline)
    }
  }

  // LVL-43: each raked room's rows, standing on its floor.
  const rakes: SceneRake[] = []
  const raked = planRakes(plan, index, broken)
  for (const room of plan.rooms) {
    const rake = raked.get(room.id)
    if (rake === undefined || zones.zoneOf.has(room.id)) continue
    const blocks = rakeBlocks(rake, roomFloorOffset(room))
    if (blocks.length > 0) rakes.push({ roomId: room.id, name: room.name, blocks })
  }

  // CNT-16: each column standing here, raised once from its own floor; on a floor above, where a
  // column through floors has been raised already, nothing.
  const columns: SceneColumn[] = []
  if ((plan.columns ?? []).length > 0) {
    const { whole } = wholePlan(plan)
    for (const column of soundColumns(plan)) {
      const part = columnPart(column)
      if (part !== null && !part.base) continue
      const top = columnRise(whole, part?.whole ?? column)
      if (!(top > 0)) continue
      columns.push({ id: column.id, shape: column.shape, outline: columnFootprint(column), bottom: 0, top })
    }
  }

  // CNT-42: each item Grid can draw, raised from the floor of the room it stands in.
  const items: SceneItem[] = []
  const fittings: SceneFitting[] = []
  const placed = (plan.items ?? []).filter((item) => !broken.has(item.id) && isItemKind(item.kind))
  if (placed.length > 0) {
    const rooms = roomShapes(index, broken)
    for (const item of placed) {
      const room = itemRoom(item, rooms)
      // LVL-43: on a raked floor, from the row it stands on.
      const lift = room === null ? 0 : roomFloorAt(room, { x: item.at[0], y: item.at[1] }, raked)
      const blocks = itemSolid(item).map((b) => ({ ...b, bottom: b.bottom + lift, top: b.top + lift }))
      const light = itemLight(item)
      const lit = light === null ? {} : { light: { ...light, at: { ...light.at, z: light.at.z + lift } } }
      // MOD-5: a deck and a kitchen run are drawn as themselves, from their own parts, where parts are drawn.
      const fitting = blocks.length === 0 ? null : item.kind === 'deck' ? deckFitting(item, lift) : item.kind === 'kitchen-run' ? kitchenFitting(item, lift, ceilingOver(plan, item, room)) : null
      if (fitting !== null) fittings.push(fitting)
      if (blocks.length > 0) items.push({ id: item.id, kind: item.kind, blocks, ...lit, place: itemPlace(item, lift), ...(fitting === null ? {} : { detailed: true as const }) })
    }
  }
  // MOD-5: each rooflight on the roof it is in, and each downstand beam under the slab or roof it hangs from.
  for (const place of shell?.rooflights ?? []) {
    const fitting = shell?.roof == null ? null : rooflightFitting(place, shell.roof.top - shell.roof.bottom)
    if (fitting !== null) fittings.push(fitting)
  }
  if ((plan.grids ?? []).some((grid) => grid.x.beam !== undefined || grid.y.beam !== undefined)) {
    const { whole, floor } = wholePlan(plan)
    const { beams, levels } = beamsOf(whole)
    // A floor's slice draws that floor's beams; a whole plan draws each beam at its own floor's level.
    const stands = new Map<string, Vec2[][]>()
    for (const beam of beams) {
      const level = levels.get(beam.floor)
      if (level === undefined || (floor !== null && beam.floor !== floor)) continue
      // Where a wall stands the beam stops at its face: the footprints of the walls of the beam's floor, corners as drawn.
      let footprints = stands.get(beam.floor)
      if (footprints === undefined) {
        const own = new Set(plan.walls.filter((w) => floorOf(w) === beam.floor).map((w) => w.id))
        const byId = new Map(plan.walls.map((w) => [w.id, w] as const))
        footprints = walls.filter((w) => own.has(w.id)).map((w) => wallPolygon(byId.get(w.id)!, w.elevation.ends))
        stands.set(beam.floor, footprints)
      }
      const fitting = beamFitting(beam, level, footprints)
      if (fitting !== null) fittings.push(fitting)
    }
  }

  // CNT-14: the doors and windows in the plan's order, as the exports list every other part.
  const order = new Map(plan.openings.map((o, i) => [o.id, i] as const))
  openings.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0))

  // VEW-101: the ramps that rise from this floor and its parking bays.
  const parking = (plan.ramps ?? []).length > 0 || (plan.bays ?? []).length > 0 ? sceneParking(plan) : null
  for (const ramp of parking?.ramps ?? []) for (const piece of ramp.solid.pieces) extent.push(...piece.outline)

  const massing = options.massing !== undefined ? options.massing : massingBlock(stated)
  // SHT-63: the facade's parts and the roof's dormers.
  const facadeParts: SceneFacadePart[] = sceneFacadeParts(plan).map((p) => ({ id: p.id, kind: p.kind, onRoof: p.onRoof, solids: p.solids }))

  // MOD-3: the guards, a guard up a stair raking with its treads, and the glass walls as panes and members.
  const guards = sceneGuards(plan, { stairs })
  const glassWalls = sceneGlassWalls(plan, walls)

  return {
    walls, openings, slabs, dividers, stairs, rakes, columns, items, shell, ...(facadeParts.length === 0 ? {} : { facadeParts }), ...(massing === null ? {} : { massing }), bounds: computeBounds(extent), height, issues,
    ...(parking === null ? {} : { ramps: parking.ramps, bays: parking.bays }),
    ...(guards.length === 0 ? {} : { guards }),
    ...(glassWalls.length === 0 ? {} : { glassWalls }),
    ...(fittings.length === 0 ? {} : { fittings })
  }
}
