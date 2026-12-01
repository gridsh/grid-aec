/**
 * SHT-44: what a section cuts round the building and under it, as the plan states it (C23).
 *
 * - **The neighbours** (`context`) the line crosses, each cut as a mass from its `base` below the
 *   ground (unstated, the ground; for a shape on an upper floor, that floor's level) up to its
 *   height. A shape with no height is listed and not cut. A stated `footing` is drawn dashed under
 *   the mass, down to its depth below the ground; one no deeper than the base is listed only.
 * - **The underpinning** under a wall the line cuts (`underpinning`): a part of its own, as wide as
 *   the wall's cut, from the wall's foot (its floor's level) down by the depth stated.
 * - **The party walls** the line cuts (`partyWall`, CNT-60: the walls the 3D views draw as a cut):
 *   drawn as shared, a line up the middle of each cut, the line it is shared on.
 *
 * `facadePartyWalls` says which walls a facade shows are party walls and whether every one is, so
 * an elevation of a side that is wholly party wall says so.
 *
 * Everything here is the plan's own figures: nothing is taken, so nothing joins the section's
 * `assumed`. Pure, never throws: a part that cannot be placed on the line is left out.
 */
import type { FloorPlan } from './plan'
import type { Facade } from './facade'
import { levelText, type PlanSection, type SectionLevel, type SectionPart } from './section'
import { partyWall } from './scene3d'
import { metresText } from './rounding'
import type { Vec2 } from './vec2'
import { english, joined, name, num, said, withSentence, type Said, type Value } from '../messages/say'

/** A neighbour the line crosses, cut as a mass, with its footing when it states one deeper than its base. */
export interface SectionNeighbour {
  readonly id: string
  /** The person's word for it, else its id. */
  readonly name: string
  readonly from: number
  readonly to: number
  /** Its base: the ground (or its floor's level) less its stated `base`. */
  readonly bottom: number
  readonly top: number
  /** The mass, counter-clockwise. */
  readonly ring: readonly Vec2[]
  /** Its footing, drawn dashed: from its base down to its depth below the ground. */
  readonly footing: { readonly level: number; readonly ring: readonly Vec2[] } | null
}

/** Underpinning under a wall the line cuts: a part of its own. */
export interface SectionUnderpinning {
  readonly wall: string
  readonly floor: string
  /** The wall's foot, and the underpinning's underside. */
  readonly top: number
  readonly bottom: number
  readonly ring: readonly Vec2[]
}

/** A party wall the line cuts: the line it is shared on, up the middle of its cut. */
export interface SectionShared {
  readonly wall: string
  readonly floor: string
  readonly x: number
  readonly bottom: number
  readonly top: number
}

export type SectionContextNoteKind = 'neighbour' | 'footing' | 'underpinning' | 'party'

/** A sentence for the list under the section. */
export interface SectionContextNote {
  readonly kind: SectionContextNoteKind
  readonly ids: readonly string[]
  readonly words: string
  /** MSG-11: the same sentence by key and values. Not enumerable. */
  readonly said?: Said
}

export interface SectionContext {
  readonly neighbours: readonly SectionNeighbour[]
  readonly underpinning: readonly SectionUnderpinning[]
  readonly shared: readonly SectionShared[]
  readonly notes: readonly SectionContextNote[]
}

/** What `sectionContext` reads of the section being worked out. */
export interface SectionContextInput {
  readonly parts: readonly SectionPart[]
  readonly levels: readonly Pick<SectionLevel, 'floor' | 'level'>[]
  /** Where the line runs inside a ring of the plan, as stretches across the section. */
  readonly cross: (rings: readonly (readonly Vec2[])[]) => [number, number][]
  readonly groundAt: (x: number) => number
  readonly snap: (v: number) => number
}

const level = (value: number): Value => num(levelText(value))
const depth = (value: number): Value => num(metresText(value))

/** The neighbours, underpinning and party walls of a section; null when it cuts none and the plan states none of them. */
export function sectionContext(plan: FloorPlan, input: SectionContextInput): SectionContext | null {
  const { snap } = input
  const notes: SectionContextNote[] = []
  const note = (kind: SectionContextNoteKind, ids: readonly string[], sentence: Said): void => {
    notes.push(withSentence({ kind, ids, words: english(sentence) }, sentence))
  }
  const rect = (x0: number, x1: number, y0: number, y1: number): Vec2[] => [
    { x: snap(x0), y: snap(y0) },
    { x: snap(x1), y: snap(y0) },
    { x: snap(x1), y: snap(y1) },
    { x: snap(x0), y: snap(y1) },
  ]
  const levelOf = new Map(input.levels.map((l) => [l.floor, l.level]))

  // The neighbours the line crosses.
  const neighbours: SectionNeighbour[] = []
  for (const shape of plan.context ?? []) {
    const ring = shape.points.map(([x, y]) => ({ x, y }))
    const stretches = input.cross([ring])
    if (stretches.length === 0) continue
    const called = name(shape.name ?? shape.id)
    if (shape.height === undefined) {
      note('neighbour', [shape.id], said('drawing.section.context.noHeight', { name: called }))
      continue
    }
    // As the 3D view stands it (CNT-60): on the floor it names where that floor stands over the ground.
    const onFloor = shape.floor === undefined ? undefined : levelOf.get(shape.floor)
    const sunk = shape.base ?? 0
    let first: { bottom: number; top: number } | null = null
    for (const [from, to] of stretches) {
      const ground = input.groundAt((from + to) / 2)
      const standing = onFloor !== undefined && onFloor > ground ? onFloor : ground
      const bottom = standing - sunk
      const top = standing + shape.height
      const footingLevel = shape.footing !== undefined && shape.footing > sunk ? ground - shape.footing : null
      neighbours.push({
        id: shape.id,
        name: shape.name ?? shape.id,
        from: snap(from),
        to: snap(to),
        bottom: snap(bottom),
        top: snap(top),
        ring: rect(from, to, bottom, top),
        footing: footingLevel === null ? null : { level: snap(footingLevel), ring: rect(from, to, footingLevel, bottom) },
      })
      first ??= { bottom: snap(bottom), top: snap(top) }
    }
    if (first === null) continue
    note('neighbour', [shape.id], said('drawing.section.context.cut', { name: called, bottom: level(first.bottom), top: level(first.top) }))
    const drawnFooting = neighbours.find((n) => n.id === shape.id && n.footing !== null)?.footing ?? null
    if (shape.footing !== undefined && drawnFooting !== null) note('footing', [shape.id], said('drawing.section.context.footing', { name: called, depth: depth(shape.footing), level: level(drawnFooting.level) }))
    else if (shape.footing !== undefined) note('footing', [shape.id], said('drawing.section.context.shallow', { name: called, depth: depth(shape.footing) }))
    else note('footing', [shape.id], said('drawing.section.context.noFooting', { name: called, level: level(first.bottom) }))
  }

  // The walls cut: their underpinning, and the party walls among them.
  const walls = new Map(plan.walls.map((w) => [w.id, w]))
  const underpinning: SectionUnderpinning[] = []
  const shared: SectionShared[] = []
  for (const part of input.parts) {
    if (part.kind !== 'wall' || part.rings.length === 0) continue
    const wall = walls.get(part.id)
    if (wall === undefined) continue
    const points = part.rings.flat()
    const xs = points.map((p) => p.x)
    const ys = points.map((p) => p.y)
    const [x0, x1] = [Math.min(...xs), Math.max(...xs)]
    if (wall.underpinning !== undefined) {
      const foot = levelOf.get(part.floor) ?? Math.min(...ys)
      const bottom = foot - wall.underpinning
      underpinning.push({ wall: wall.id, floor: part.floor, top: snap(foot), bottom: snap(bottom), ring: rect(x0, x1, bottom, foot) })
      note('underpinning', [wall.id], said('drawing.section.context.underpinning', { id: name(wall.id), depth: depth(wall.underpinning), level: level(snap(bottom)) }))
    }
    if (partyWall(wall)) shared.push({ wall: wall.id, floor: part.floor, x: snap((x0 + x1) / 2), bottom: snap(Math.min(...ys)), top: snap(Math.max(...ys)) })
  }
  if (shared.length > 0) {
    const ids = [...new Set(shared.map((s) => s.wall))]
    const list = joined(ids.map(name), 'join.comma')
    note('party', ids, ids.length === 1 ? said('drawing.section.context.party.one', { ids: list }) : said('drawing.section.context.party.many', { count: ids.length, ids: list }))
  }
  if (neighbours.length === 0 && underpinning.length === 0 && shared.length === 0 && notes.length === 0) return null
  return { neighbours, underpinning, shared, notes }
}

/** Every point a section's context draws, for its bounds. */
export function sectionContextPoints(context: SectionContext | null): Vec2[] {
  if (context === null) return []
  return [
    ...context.neighbours.flatMap((n) => [...n.ring, ...(n.footing?.ring ?? [])]),
    ...context.underpinning.flatMap((u) => u.ring),
  ]
}

/** The neighbours a section cuts, its underpinning and party walls, in one line each for an agent; none when it has none. */
export function sectionContextLines(section: Pick<PlanSection, 'context'>): string[] {
  const notes = section.context?.notes ?? []
  return notes.length === 0 ? [] : [english(said('drawing.section.context.heading')), ...notes.map((n) => `  ${n.words}`)]
}

/** The party walls a facade shows; `whole` when every wall it shows is one. */
export interface FacadePartyWalls {
  readonly walls: readonly string[]
  readonly whole: boolean
  readonly words: string
  readonly said?: Said
}

/** Which walls a facade shows are party walls, in a sentence; null when it shows none. */
export function facadePartyWalls(plan: FloorPlan, facade: Pick<Facade, 'walls'>): FacadePartyWalls | null {
  const seen = new Set(facade.walls)
  const shown = plan.walls.filter((w) => seen.has(w.id))
  const party = shown.filter((w) => partyWall(w)).map((w) => w.id)
  if (party.length === 0) return null
  const whole = party.length === shown.length
  const sentence = said(whole ? 'drawing.facade.party.whole' : 'drawing.facade.party.some', { ids: joined(party.map(name), 'join.comma', 'join.and') })
  return withSentence({ walls: party, whole, words: english(sentence) }, sentence)
}
