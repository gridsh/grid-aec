/**
 * SHT-62: the build-ups and foundations of a section, read beside it (`sectionBuildUp`).
 *
 * A section (`planSection`) cuts each wall, slab and roof as one solid. This works out, from the
 * same cut parts, what a drawn section shows inside and under them, never changing the section:
 *
 * - layers inside each cut wall, slab and roof, by the part's kind (`BUILD_UPS`), each a share of
 *   the part's own thickness, so a layer never changes a part's size: an outside wall at least
 *   `buildUpCavityWall` thick as a cavity wall, its outer leaf on the side the section says is
 *   outside (MSG-13), a thinner one with its insulation outside; a separating wall as two leaves
 *   and a cavity; a slab on the ground as screed, insulation, a membrane and the slab, an upper
 *   floor's as screed on its slab; a flat roof as its deck, a vapour line, insulation and its
 *   waterproofing; a sloped roof as its structure, insulation, a membrane and its covering, each
 *   layer along its slope. An inside wall and a partition are one solid;
 * - footings under the walls of a floor standing on the ground (a base slab, LVL-4): a strip
 *   footing, a stem down from the slab's underside onto a pad `footingDepth` below the ground
 *   beside it, under each outside and separating wall, and under the plinth of a floor raised on
 *   one (VEW-16); a ground beam `groundBeamDepth` under the slab under each inside wall. A
 *   partition stands on the slab;
 * - ceiling voids: a room whose stated height (ARE-10) is at least `ceilingVoidLeast` under its
 *   storey's has its ceiling there and the void over it up to the slab or roof;
 * - roof falls: on each flat roof cut, tapered insulation falling at `roofFall` from the middle of
 *   the cut to its edges, under the waterproofing.
 *
 * The plan states no footing or fall: they are Grid's typical take, said in `notes`. A ceiling void
 * is the room's own stated height. SHT-65 (C35): a wall, slab or roof that names a build-up the plan
 * holds (`buildUps.ts`) is layered from it instead, each layer its thickness's share of the
 * build-up's total, so the layers still fill the part as cut, and carries its material; only the
 * parts that name none are listed as Grid's typical take. Pure, total and never throws.
 */

import type { FloorPlan } from './plan'
import type { PlanSection, SectionPart } from './section'
import { sectionGroundAt } from './section'
import { planInState } from './phases'
import { floorElevations } from './elevations'
import { planEnvelope } from './envelope'
import { KEPT_DRAWN, keptIn } from './kept'
import { cutOutline, piecesAsRings, ringOf } from './polygons'
import { limit, tolerance } from './tolerances'
import { metresText } from './rounding'
import type { Vec2 } from './vec2'
import { signedArea } from './vec2'
import { english, joined, name, num, said, withSentence, type Said } from '../messages/say'
import type { BuildUp } from '../types/floorplan'
import { roofBuildUp, slabBuildUp, wallBuildUp } from './buildUps'

/** What a layer is made of, as the drawing paints it. `solid` is left as the cut is drawn. */
export type BuildUpLayerKind = 'solid' | 'cavity' | 'insulation' | 'screed' | 'covering'

/** The kinds of part that carry a build-up. */
export type BuildUpPartKind = 'wall' | 'slab' | 'roof'

/** One layer of a cut part: a ring counter-clockwise, `x` across, `y` up, inside the part's ring. */
export interface SectionLayer {
  readonly part: BuildUpPartKind
  readonly id: string
  readonly floor: string
  readonly kind: BuildUpLayerKind
  readonly ring: readonly Vec2[]
  /** How thick it is across its part, in metres: across a wall, square to a slab or roof's faces as cut. */
  readonly thickness: number
  /** SHT-65: the build-up it is a layer of, by id, when the plan states one for its part. */
  readonly buildUp?: string
  /** SHT-65: its material, as the build-up names it. */
  readonly material?: string
}

/** A membrane between two layers, or on top of a roof: a line across its part. */
export interface SectionMembrane {
  readonly part: BuildUpPartKind
  readonly id: string
  readonly floor: string
  readonly line: readonly [Vec2, Vec2]
}

/** A footing or ground beam under a wall, or under a plinth: its outline, counter-clockwise. */
export interface SectionFooting {
  readonly kind: 'strip' | 'beam'
  /** What it carries: `wall` by the wall's id, `plinth` by its floor's. */
  readonly under: 'wall' | 'plinth'
  readonly id: string
  readonly floor: string
  readonly ring: readonly Vec2[]
  /** Its lowest level, in metres from the datum. */
  readonly bottom: number
}

/** A room's ceiling under the slab or roof over it, and the void between. */
export interface SectionCeiling {
  readonly room: string
  readonly floor: string
  readonly from: number
  readonly to: number
  /** The ceiling: the room's floor level plus its stated height. */
  readonly level: number
  /** The underside of what is over the storey. */
  readonly over: number
}

/** A flat roof's falls along the cut: the tapered insulation's outline, and its top's points. */
export interface SectionFall {
  readonly floor: string
  readonly id: string
  readonly ring: readonly Vec2[]
  /** Its top, from one edge of the cut to the other, through its highest point. */
  readonly top: readonly Vec2[]
  /** Rise over run. */
  readonly fall: number
}

export type BuildUpNoteKind = 'build-up' | 'footing' | 'fall'

/** What the drawing takes that the plan does not state, in a sentence. */
export interface BuildUpNote {
  readonly kind: BuildUpNoteKind
  /** The parts it is about: wall ids for footings, floor ids for falls, part ids for build-ups. */
  readonly ids: readonly string[]
  readonly words: string
  /** MSG-11: the sentence by key. Not enumerable. */
  readonly said?: Said
}

export interface SectionBuildUp {
  readonly layers: readonly SectionLayer[]
  readonly membranes: readonly SectionMembrane[]
  readonly footings: readonly SectionFooting[]
  readonly ceilings: readonly SectionCeiling[]
  readonly falls: readonly SectionFall[]
  readonly notes: readonly BuildUpNote[]
}

/** One step of a build-up: a layer and its share of the part's thickness, or a membrane between two. */
type Step = { readonly kind: BuildUpLayerKind; readonly share: number; readonly material?: string } | { readonly kind: 'membrane' }

/**
 * SHT-65: a stated build-up as steps, each layer's share its thickness over the total; a membrane,
 * or a layer with no thickness, a line. Null when it has no thickness at all.
 */
export function buildUpSteps(buildUp: Pick<BuildUp, 'layers'>): Step[] | null {
  const total = buildUp.layers.reduce((sum, layer) => sum + layer.thickness, 0)
  if (!(total > 0)) return null
  return buildUp.layers.map((layer): Step => (layer.kind === 'membrane' || !(layer.thickness > 0) ? { kind: 'membrane' } : { kind: layer.kind ?? 'solid', share: layer.thickness / total, material: layer.material }))
}

/** A part's steps: its stated build-up's, else Grid's typical ones, with the build-up's id when stated. */
function stepsOf(stated: BuildUp | null, typical: readonly Step[]): { steps: readonly Step[]; buildUp: string | null } {
  const own = stated === null ? null : buildUpSteps(stated)
  return own === null ? { steps: typical, buildUp: null } : { steps: own, buildUp: stated!.id }
}

/**
 * Grid's typical build-ups, each from the outside face of a wall, or the top of a slab or roof,
 * inward. Each layer is a share of the part's own thickness; the shares of a build-up add to 1.
 */
export const BUILD_UPS = {
  cavityWall: [{ kind: 'solid', share: 0.35 }, { kind: 'cavity', share: 0.15 }, { kind: 'insulation', share: 0.2 }, { kind: 'solid', share: 0.3 }],
  insulatedWall: [{ kind: 'insulation', share: 0.35 }, { kind: 'solid', share: 0.65 }],
  separatingWall: [{ kind: 'solid', share: 0.4 }, { kind: 'cavity', share: 0.2 }, { kind: 'solid', share: 0.4 }],
  groundSlab: [{ kind: 'screed', share: 0.25 }, { kind: 'insulation', share: 0.25 }, { kind: 'membrane' }, { kind: 'solid', share: 0.5 }],
  upperSlab: [{ kind: 'screed', share: 0.25 }, { kind: 'solid', share: 0.75 }],
  flatRoof: [{ kind: 'membrane' }, { kind: 'insulation', share: 0.45 }, { kind: 'membrane' }, { kind: 'solid', share: 0.55 }],
  slopedRoof: [{ kind: 'covering', share: 0.2 }, { kind: 'membrane' }, { kind: 'insulation', share: 0.5 }, { kind: 'solid', share: 0.3 }]
} as const satisfies Record<string, readonly Step[]>

export type BuildUpName = keyof typeof BUILD_UPS

const EMPTY: SectionBuildUp = { layers: [], membranes: [], footings: [], ceilings: [], falls: [], notes: [] }

/**
 * The build-ups, footings, ceiling voids and falls of `section`, cut from `stated` along its line.
 * See the module's header. Kept with a frozen plan, as the section is.
 */
export function sectionBuildUp(stated: FloorPlan, section: PlanSection): SectionBuildUp {
  const { from, to, toward } = section.line
  const key = `buildUp\u0000${from.x}\u0000${from.y}\u0000${to.x}\u0000${to.y}\u0000${toward}`
  return keptIn(KEPT_DRAWN, stated, key, () => workOutBuildUp(stated, section))
}

const xsOf = (ring: readonly Vec2[]): number[] => ring.map((p) => p.x)
const ysOf = (ring: readonly Vec2[]): number[] => ring.map((p) => p.y)

/** The two sides of a band cut across a slab or roof: its four corners by side, or null when it is not such a band. */
function bandSides(ring: readonly Vec2[]): { left: { x: number; low: number; high: number }; right: { x: number; low: number; high: number } } | null {
  if (ring.length !== 4) return null
  const near = tolerance('shellGrid')
  const sorted = [...ring].sort((a, b) => a.x - b.x)
  const [a, b, c, d] = sorted as [Vec2, Vec2, Vec2, Vec2]
  if (Math.abs(a.x - b.x) > near || Math.abs(c.x - d.x) > near || !(c.x - b.x > near)) return null
  const left = { x: (a.x + b.x) / 2, low: Math.min(a.y, b.y), high: Math.max(a.y, b.y) }
  const right = { x: (c.x + d.x) / 2, low: Math.min(c.y, d.y), high: Math.max(c.y, d.y) }
  if (!(left.high - left.low > near) || !(right.high - right.low > near)) return null
  return { left, right }
}

function workOutBuildUp(stated: FloorPlan, section: PlanSection): SectionBuildUp {
  if (section.parts.length === 0) return EMPTY
  const plan = planInState(stated, 'after')
  const elevations = floorElevations(plan)
  const envelope = planEnvelope(plan, { elevations })
  const none = tolerance('noLength')
  const level = tolerance('sameFloorLevel')
  const steps = Math.round(1 / tolerance('shellGrid'))
  const snap = (v: number): number => Math.round(v * steps) / steps
  const wallsById = new Map(plan.walls.map((w) => [w.id, w]))
  const slabOf = (floor: string) => envelope.floors.find((f) => f.floor === floor)?.slab ?? null

  const layers: SectionLayer[] = []
  const membranes: SectionMembrane[] = []
  const layered = new Set<string>()
  // SHT-65: the parts layered from a build-up the plan states.
  const own = new Set<string>()
  /** What a layer carries of a stated build-up. */
  const statedOf = (buildUp: string | null, step: Step): { buildUp?: string; material?: string } =>
    buildUp === null ? {} : { buildUp, ...('material' in step && step.material !== undefined ? { material: step.material } : {}) }

  /** A slab's or roof's band, layered top down along its two sides. */
  const layerBand = (part: SectionPart & { kind: BuildUpPartKind }, ring: readonly Vec2[], { steps: build, buildUp }: { steps: readonly Step[]; buildUp: string | null }, skipTopMembrane = false): void => {
    const sides = bandSides(ring)
    if (sides === null) return
    const { left, right } = sides
    // Each boundary at a share from the top, on each side.
    const at = (share: number): [Vec2, Vec2] => [
      { x: snap(left.x), y: snap(left.high - share * (left.high - left.low)) },
      { x: snap(right.x), y: snap(right.high - share * (right.high - right.low)) }
    ]
    const thick = Math.max(left.high - left.low, right.high - right.low)
    let share = 0
    for (const step of build) {
      if (step.kind === 'membrane') {
        if (!(skipTopMembrane && share === 0)) membranes.push({ part: part.kind, id: part.id, floor: part.floor, line: at(share) })
        continue
      }
      const [tl, tr] = at(share)
      const [bl, br] = at(share + step.share)
      layers.push({ part: part.kind, id: part.id, floor: part.floor, kind: step.kind, ring: [bl, br, tr, tl], thickness: snap(step.share * thick), ...statedOf(buildUp, step) })
      share += step.share
    }
    ;(buildUp === null ? layered : own).add(`${part.kind}\u0000${part.id}`)
  }

  /** A wall's ring, layered across from its outside face (`outsideLeft`: the face at its least x). */
  const layerWall = (part: SectionPart, ring: readonly Vec2[], { steps: build, buildUp }: { steps: readonly Step[]; buildUp: string | null }, outsideLeft: boolean): void => {
    const xs = xsOf(ring)
    const ys = ysOf(ring)
    const [x0, x1] = [Math.min(...xs), Math.max(...xs)]
    const [y0, y1] = [Math.min(...ys) - 1, Math.max(...ys) + 1]
    const width = x1 - x0
    if (!(width > none)) return
    let share = 0
    for (const step of build) {
      if (step.kind === 'membrane') continue
      const a = outsideLeft ? x0 + share * width : x1 - (share + step.share) * width
      const b = outsideLeft ? x0 + (share + step.share) * width : x1 - share * width
      share += step.share
      const strip = [{ x: a, y: y0 }, { x: b, y: y0 }, { x: b, y: y1 }, { x: a, y: y1 }]
      const cut = cutOutline('intersection', [ringOf(ring)], [[ringOf(strip)]])
      if (cut === null) continue
      for (const piece of piecesAsRings(cut)) {
        if (piece.holes.length > 0 || !(Math.abs(signedArea(piece.outline)) > 0)) continue
        layers.push({ part: 'wall', id: part.id, floor: part.floor, kind: step.kind, ring: piece.outline.map((p) => ({ x: snap(p.x), y: snap(p.y) })), thickness: snap(step.share * width), ...statedOf(buildUp, step) })
      }
    }
    ;(buildUp === null ? layered : own).add(`wall\u0000${part.id}`)
  }

  // The walls: by their kind, and the side the section says is outside.
  for (const part of section.parts) {
    if (part.kind !== 'wall' || part.glazed === true) continue
    const wall = wallsById.get(part.id)
    if (wall === undefined) continue
    const outsideKnown = part.outside === 'left' || part.outside === 'right'
    const kind = wall.kind ?? (outsideKnown ? 'exterior' : 'interior')
    // SHT-65: a wall of any kind that states its build-up is layered from it, from its outside face.
    const stated = wallBuildUp(plan, wall)
    if (stated !== null && buildUpSteps(stated) !== null) {
      for (const ring of part.rings) layerWall(part, ring, stepsOf(stated, []), part.outside !== 'right')
    } else if (kind === 'separating') {
      for (const ring of part.rings) layerWall(part, ring, stepsOf(null, BUILD_UPS.separatingWall), true)
    } else if (kind === 'exterior' || outsideKnown) {
      const build = wall.thickness >= limit('buildUpCavityWall') - none ? BUILD_UPS.cavityWall : BUILD_UPS.insulatedWall
      for (const ring of part.rings) layerWall(part, ring, stepsOf(null, build), part.outside !== 'right')
    }
  }

  // The slabs, top down: on the ground, or an upper floor's. A step's rib (taller than wide) is left solid.
  for (const part of section.parts) {
    if (part.kind !== 'slab') continue
    const slab = slabOf(part.floor)
    if (slab === null) continue
    const build = stepsOf(slabBuildUp(plan, part.floor), slab.kind === 'base' ? BUILD_UPS.groundSlab : BUILD_UPS.upperSlab)
    for (const ring of part.rings) {
      const xs = xsOf(ring)
      const ys = ysOf(ring)
      if (Math.max(...xs) - Math.min(...xs) <= Math.max(...ys) - Math.min(...ys)) continue
      layerBand(part as SectionPart & { kind: 'slab' }, ring, build)
    }
  }

  // The roofs: a flat band as a flat roof, with its falls; a band along a slope as a sloped roof.
  const falls: SectionFall[] = []
  const fall = limit('roofFall')
  for (const part of section.parts) {
    if (part.kind !== 'roof') continue
    for (const ring of part.rings) {
      const sides = bandSides(ring)
      if (sides === null) continue
      const flat = Math.abs(sides.left.high - sides.right.high) <= level && Math.abs(sides.left.low - sides.right.low) <= level
      const ownRoof = part.id === part.floor
      // A flat roof's waterproofing goes over its falls, so its top membrane is drawn there.
      const withFalls = flat && ownRoof
      // SHT-65: the roof over its floor takes the floor's roof build-up; a canopy or other roof part, Grid's.
      layerBand(part as SectionPart & { kind: 'roof' }, ring, stepsOf(ownRoof ? roofBuildUp(plan, part.floor) : null, flat ? BUILD_UPS.flatRoof : BUILD_UPS.slopedRoof), withFalls)
      if (!withFalls) continue
      const { left, right } = sides
      const mid = (left.x + right.x) / 2
      const rise = ((right.x - left.x) / 2) * fall
      const y = left.high
      const top = [{ x: snap(left.x), y: snap(y) }, { x: snap(mid), y: y + rise }, { x: snap(right.x), y: snap(y) }]
      falls.push({ floor: part.floor, id: part.id, ring: [top[0]!, top[2]!, top[1]!], top, fall })
    }
  }

  // The footings: under the walls of a floor on the ground, and under a plinth.
  const footings: SectionFooting[] = []
  const projection = limit('footingProjection')
  const padThick = limit('footingThickness')
  const depth = limit('footingDepth')
  const beamDepth = limit('groundBeamDepth')
  const beamProjection = limit('groundBeamProjection')
  const groundAt = (x: number): number => sectionGroundAt(section.ground, x)
  const plinthFloors = new Set(section.parts.filter((p) => p.kind === 'plinth').map((p) => p.floor))
  /** The x-stretches a part's rings stand on at their foot, joined where they touch. */
  const spansOf = (rings: readonly (readonly Vec2[])[], foot: (ring: readonly Vec2[]) => boolean): { from: number; to: number; low: number }[] => {
    const raw = rings.filter(foot).map((ring) => ({ from: Math.min(...xsOf(ring)), to: Math.max(...xsOf(ring)), low: Math.min(...ysOf(ring)) }))
    raw.sort((a, b) => a.from - b.from)
    const out: { from: number; to: number; low: number }[] = []
    for (const s of raw) {
      const last = out[out.length - 1]
      if (last !== undefined && s.from <= last.to + none) out[out.length - 1] = { from: last.from, to: Math.max(last.to, s.to), low: Math.min(last.low, s.low) }
      else out.push({ ...s })
    }
    return out
  }
  /** A strip footing under a stretch whose foot is `top`: a stem down onto its pad. */
  const strip = (from: number, to: number, top: number): { ring: Vec2[]; bottom: number } => {
    const ground = groundAt((from + to) / 2)
    const bottom = Math.min(ground - depth, top - padThick)
    const padTop = bottom + padThick
    const [l, r] = [from - projection, to + projection]
    const ring =
      top - padTop > none
        ? [{ x: l, y: bottom }, { x: r, y: bottom }, { x: r, y: padTop }, { x: to, y: padTop }, { x: to, y: top }, { x: from, y: top }, { x: from, y: padTop }, { x: l, y: padTop }]
        : [{ x: l, y: bottom }, { x: r, y: bottom }, { x: r, y: top }, { x: l, y: top }]
    return { ring: ring.map((p) => ({ x: snap(p.x), y: snap(p.y) })), bottom: snap(bottom) }
  }
  for (const part of section.parts) {
    if (part.kind === 'plinth') {
      for (const span of spansOf(part.rings, () => true)) {
        const { ring, bottom } = strip(span.from, span.to, span.low)
        footings.push({ kind: 'strip', under: 'plinth', id: part.id, floor: part.floor, ring, bottom })
      }
      continue
    }
    if (part.kind !== 'wall') continue
    const slab = slabOf(part.floor)
    const storey = elevations.floors.get(part.floor)
    if (slab === null || slab.kind !== 'base' || storey === undefined) continue
    const wall = wallsById.get(part.id)
    if (wall === undefined) continue
    const outsideKnown = part.outside === 'left' || part.outside === 'right'
    const kind = wall.kind ?? (outsideKnown ? 'exterior' : 'interior')
    if (kind === 'partition') continue
    const heavy = kind === 'exterior' || kind === 'separating' || outsideKnown
    // A wall of a floor raised on a plinth stands on the plinth; its inside walls on the slab.
    if (plinthFloors.has(part.floor)) continue
    const underside = slab.top - Math.max(0, slab.thickness)
    const spans = spansOf(part.rings, (ring) => Math.min(...ysOf(ring)) <= storey.floorLevel + level)
    for (const span of spans) {
      const top = Math.min(span.low, underside)
      if (heavy) {
        const { ring, bottom } = strip(span.from, span.to, top)
        footings.push({ kind: 'strip', under: 'wall', id: part.id, floor: part.floor, ring, bottom })
      } else {
        const [l, r, b] = [span.from - beamProjection, span.to + beamProjection, top - beamDepth]
        const ring = [{ x: l, y: b }, { x: r, y: b }, { x: r, y: top }, { x: l, y: top }].map((p) => ({ x: snap(p.x), y: snap(p.y) }))
        footings.push({ kind: 'beam', under: 'wall', id: part.id, floor: part.floor, ring, bottom: snap(b) })
      }
    }
  }

  // The ceiling voids: a room stated lower than its storey. A room that states its own ceiling has
  // it drawn with its boards and void by the section (SHT-54), so it is left out here.
  const ceilings: SectionCeiling[] = []
  const least = tolerance('ceilingVoidLeast')
  const statedCeilings = new Set((section.ceilings ?? []).map((c) => `${c.floor}/${c.room}`))
  for (const room of section.rooms) {
    if (statedCeilings.has(`${room.floor}/${room.room}`)) continue
    if (!room.heightStated || room.open === true || room.through !== undefined || room.slab !== undefined || room.headroom !== undefined) continue
    const storey = elevations.floors.get(room.floor)
    if (storey === undefined) continue
    const over = storey.floorLevel + storey.clearHeight
    const ceiling = room.floorLevel + room.height
    if (!(over - ceiling >= least - none)) continue
    ceilings.push({ room: room.room, floor: room.floor, from: room.from, to: room.to, level: snap(ceiling), over: snap(over) })
  }

  // What was taken, by key.
  const notes: BuildUpNote[] = []
  const note = (kind: BuildUpNoteKind, ids: readonly string[], sentence: Said): void => {
    notes.push(withSentence({ kind, ids, words: english(sentence) }, sentence))
  }
  const layeredIds = [...new Set([...layered].map((k) => k.split('\u0000')[1]!))]
  // SHT-65: with any part layered from its own build-up, only the others are Grid's typical take, by id.
  if (layers.some((layer) => layer.buildUp === undefined)) {
    note('build-up', layeredIds, own.size === 0 ? said('drawing.section.taken.buildUp') : said('drawing.section.taken.buildUp.others', { ids: joined(layeredIds.map(name), 'join.comma') }))
  }
  if (footings.length > 0) {
    const ids = [...new Set(footings.map((f) => f.id))]
    const beams = footings.some((f) => f.kind === 'beam')
    const strips = footings.some((f) => f.kind === 'strip')
    const values = { depth: num(metresText(depth)), beam: num(metresText(beamDepth)) }
    note('footing', ids, said(strips && beams ? 'drawing.section.taken.footings.both' : strips ? 'drawing.section.taken.footings.strip' : 'drawing.section.taken.footings.beam', values))
  }
  if (falls.length > 0) note('fall', [...new Set(falls.map((f) => f.floor))], said('drawing.section.taken.falls', { run: Math.round(1 / fall) }))
  return { layers, membranes, footings, ceilings, falls, notes }
}
