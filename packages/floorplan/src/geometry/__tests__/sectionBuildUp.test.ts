/**
 * SHT-62: the build-ups and foundations a section draws beside its cut: layers in the walls, slabs
 * and roofs by their kind, footings and ground beams under the walls on the ground, ceiling voids
 * under rooms stated lower than their storey, and a flat roof's falls.
 *
 * The house: the two-floor house of the test plans (a 10 × 8 flat below, a landing and a study
 * above, no roof stated, so a flat one is taken), its outside walls 0.3 m, cut north to south at
 * x = 9 through the kitchen and the bathroom below and the study above, looking west.
 */
import { describe, expect, it } from 'vitest'
import { edit, twoFloorHouse } from '../../test-support/plans'
import { parseFloorPlan, type FloorPlan } from '../../types/floorplan'
import { planSection, type SectionLine } from '../section'
import { BUILD_UPS, sectionBuildUp, type SectionLayer } from '../sectionBuildUp'
import { cutOutline, piecesAsRings, ringOf } from '../polygons'
import { signedArea, type Vec2 } from '../vec2'
import { limit } from '../tolerances'

const ACROSS: SectionLine = { from: { x: 9, y: -3 }, to: { x: 9, y: 11 }, toward: 'left' }

const house = (change: (copy: FloorPlan) => void = () => {}): FloorPlan =>
  edit(twoFloorHouse(), (copy) => {
    for (const w of copy.walls) if (w.kind === 'exterior') w.thickness = 0.3
    change(copy)
  })

const xs = (ring: readonly Vec2[]): [number, number] => [Math.min(...ring.map((p) => p.x)), Math.max(...ring.map((p) => p.x))]
const ys = (ring: readonly Vec2[]): [number, number] => [Math.min(...ring.map((p) => p.y)), Math.max(...ring.map((p) => p.y))]
const kinds = (layers: readonly SectionLayer[]): string[] => layers.map((l) => l.kind)

/** Whether `inner` lies inside `outer`, to a hair: nothing of it is left once `outer` is taken away. */
function within(inner: readonly Vec2[], outer: readonly Vec2[]): boolean {
  const left = cutOutline('difference', [ringOf(inner)], [[ringOf(outer)]])
  if (left === null) return false
  return piecesAsRings(left).every((p) => Math.abs(signedArea(p.outline)) < 1e-6)
}

describe('the build-ups of the two-floor house cut across', () => {
  const plan = house()
  const section = planSection(plan, ACROSS)
  const built = sectionBuildUp(plan, section)
  const of = (part: string, id: string) => built.layers.filter((l) => l.part === part && l.id === id)

  it('draws an outside wall 0.3 m thick as a cavity wall, its outer leaf on its outside', () => {
    const wall = section.parts.find((p) => p.id === 's2')!
    expect(wall.outside).not.toBeNull()
    const layers = of('wall', 's2')
    expect(kinds(layers)).toEqual(['solid', 'cavity', 'insulation', 'solid'])
    const [x0, x1] = xs(wall.rings[0]!)
    const outer = layers[0]!
    // Looking west along x = 9 from y = -3, the south wall's outside is at the left of the picture.
    expect(wall.outside).toBe('left')
    expect(xs(outer.ring)[0]).toBeCloseTo(x0, 6)
    expect(xs(layers[3]!.ring)[1]).toBeCloseTo(x1, 6)
    expect(outer.thickness).toBeCloseTo(0.3 * 0.35, 3)
    // The north wall's outside is at the right: its outer leaf there.
    const north = of('wall', 'n1')
    expect(xs(north[0]!.ring)[1]).toBeCloseTo(xs(section.parts.find((p) => p.id === 'n1')!.rings[0]!)[1], 6)
  })

  it('draws a thinner outside wall with its insulation outside', () => {
    const thin = house((copy) => {
      for (const w of copy.walls) if (w.kind === 'exterior') w.thickness = 0.2
    })
    const layers = sectionBuildUp(thin, planSection(thin, ACROSS)).layers.filter((l) => l.id === 's2')
    expect(kinds(layers)).toEqual(['insulation', 'solid'])
    expect(limit('buildUpCavityWall')).toBe(0.25)
  })

  it('leaves an inside wall one solid', () => {
    expect(of('wall', 'kb2')).toEqual([])
  })

  it('draws the slab on the ground as screed, insulation, a membrane and the slab, and an upper floor as screed on its slab', () => {
    const ground = of('slab', 'ground')
    expect(kinds(ground).slice(0, 3)).toEqual(['screed', 'insulation', 'solid'])
    expect(built.membranes.some((m) => m.part === 'slab' && m.id === 'ground')).toBe(true)
    const first = of('slab', 'first')
    expect(kinds(first).slice(0, 2)).toEqual(['screed', 'solid'])
    expect(built.membranes.some((m) => m.part === 'slab' && m.id === 'first')).toBe(false)
    // The screed is the top of the slab.
    const slabRing = section.parts.find((p) => p.kind === 'slab' && p.id === 'first')!.rings[0]!
    expect(ys(first[0]!.ring)[1]).toBeCloseTo(ys(slabRing)[1], 6)
  })

  it('keeps every layer inside its own part, and together the layers fill it', () => {
    for (const layer of built.layers) {
      const part = section.parts.find((p) => p.kind === layer.part && p.id === layer.id)!
      expect(part.rings.some((ring) => within(layer.ring, ring)), `${layer.part} ${layer.id} ${layer.kind}`).toBe(true)
    }
    const wall = section.parts.find((p) => p.id === 's2')!
    const area = (rings: readonly (readonly Vec2[])[]) => rings.reduce((s, r) => s + Math.abs(signedArea(r)), 0)
    expect(area(of('wall', 's2').map((l) => l.ring))).toBeCloseTo(area(wall.rings), 4)
  })

  it('every build-up shares out the whole of its part', () => {
    for (const [name, steps] of Object.entries(BUILD_UPS)) {
      const total = steps.reduce((sum, s) => sum + ('share' in s ? s.share : 0), 0)
      expect(total, name).toBeCloseTo(1, 9)
    }
  })

  it('draws the flat roof taken over the first floor with its layers and its falls, rising to the middle of the cut', () => {
    expect(kinds(of('roof', 'first'))).toEqual(['insulation', 'solid'])
    expect(built.falls).toHaveLength(1)
    const fall = built.falls[0]!
    expect(fall.floor).toBe('first')
    const roof = section.parts.find((p) => p.kind === 'roof')!.rings[0]!
    const [x0, x1] = xs(roof)
    const top = ys(roof)[1]
    expect(fall.top[0]).toEqual({ x: x0, y: top })
    expect(fall.top[2]).toEqual({ x: x1, y: top })
    expect(fall.top[1]!.x).toBeCloseTo((x0 + x1) / 2, 6)
    expect(fall.top[1]!.y - top).toBeCloseTo(((x1 - x0) / 2) * limit('roofFall'), 6)
    // Its waterproofing goes over the falls: the roof's own top membrane is not drawn.
    expect(built.membranes.filter((m) => m.part === 'roof')).toHaveLength(1)
  })

  it('puts strip footings below the ground under the outside walls, and a ground beam under an inside wall', () => {
    const strips = built.footings.filter((f) => f.kind === 'strip')
    expect(strips.map((f) => f.id).sort()).toEqual(['n1', 's2'])
    for (const f of strips) {
      expect(f.bottom).toBeCloseTo(section.ground.level - limit('footingDepth'), 6)
      const wall = section.parts.find((p) => p.id === f.id)!.rings[0]!
      // Wider than the wall by its projection each side, and up to the slab's underside.
      expect(xs(f.ring)[0]).toBeCloseTo(xs(wall)[0] - limit('footingProjection'), 6)
      expect(xs(f.ring)[1]).toBeCloseTo(xs(wall)[1] + limit('footingProjection'), 6)
      expect(ys(f.ring)[1]).toBeCloseTo(-0.25, 6)
    }
    const beams = built.footings.filter((f) => f.kind === 'beam')
    expect(beams.map((f) => f.id)).toEqual(['kb2'])
    expect(beams[0]!.bottom).toBeCloseTo(-0.25 - limit('groundBeamDepth'), 6)
    // Nothing under the upper floor's walls.
    expect(built.footings.some((f) => f.floor === 'first')).toBe(false)
  })

  it('stands a partition on the slab, with no beam', () => {
    const plan = house((copy) => {
      copy.walls.find((w) => w.id === 'kb2')!.kind = 'partition'
    })
    expect(sectionBuildUp(plan, planSection(plan, ACROSS)).footings.some((f) => f.id === 'kb2')).toBe(false)
  })

  it('draws no ceiling void under a room up to its slab, and one under a room stated lower than its storey', () => {
    expect(built.ceilings).toEqual([])
    const plan = house((copy) => {
      copy.rooms.find((r) => r.id === 'kitchen')!.height = 2.4
    })
    const ceilings = sectionBuildUp(plan, planSection(plan, ACROSS)).ceilings
    expect(ceilings).toHaveLength(1)
    expect(ceilings[0]).toMatchObject({ room: 'kitchen', floor: 'ground', level: 2.4, over: 2.7 })
  })

  it('says what it took, by key', () => {
    expect(built.notes.map((n) => n.kind)).toEqual(['build-up', 'footing', 'fall'])
    expect(built.notes[1]!.words).toContain('Strip footings are drawn 0.80 m below the ground')
    expect(built.notes[1]!.words).toContain('ground beams 0.45 m under the slab')
    expect(built.notes[2]!.words).toContain('1 in 80')
    expect(built.notes[2]!.said?.key).toBe('drawing.section.taken.falls')
  })

  it('gives a frozen plan the same record twice', () => {
    const frozen = Object.freeze(house())
    const s = planSection(frozen, ACROSS)
    expect(sectionBuildUp(frozen, s)).toBe(sectionBuildUp(frozen, s))
  })

  it('draws nothing for a line that misses the building', () => {
    const miss = planSection(plan, { from: { x: 20, y: -3 }, to: { x: 20, y: 11 }, toward: 'left' })
    expect(sectionBuildUp(plan, miss)).toMatchObject({ layers: [], footings: [], falls: [], notes: [] })
  })
})

describe('a sloped roof and a plinth', () => {
  const wall = (id: string, start: number[], end: number[]) => ({ id, start, end, thickness: 0.3, kind: 'exterior', height: 2.4 })
  const box = (extra: Record<string, unknown> = {}): FloorPlan =>
    parseFloorPlan({
      floors: [{ id: 'ground', name: 'Loft', level: 0, roof: { shape: 'gable', eaves: 2.4, ridge: 4.4, ridgeRuns: 'east-west' } }],
      walls: [wall('s', [0, 0], [8, 0]), wall('e', [8, 0], [8, 6]), wall('n', [8, 6], [0, 6]), wall('w', [0, 6], [0, 0])],
      rooms: [{ id: 'r', name: 'Loft room', boundary: ['s', 'e', 'n', 'w'], use: 'bedroom' }],
      openings: [],
      ...extra
    })
  const line: SectionLine = { from: { x: 4, y: -2 }, to: { x: 4, y: 8 }, toward: 'left' }

  it('lays a sloped roof\'s layers along its slope, the covering on top, with no falls', () => {
    const plan = box()
    const section = planSection(plan, line)
    const built = sectionBuildUp(plan, section)
    const roof = built.layers.filter((l) => l.part === 'roof')
    expect(roof.length).toBeGreaterThan(0)
    expect(roof.slice(0, 3).map((l) => l.kind)).toEqual(['covering', 'insulation', 'solid'])
    // Along the slope: the covering's top is higher at one side than the other.
    const covering = roof[0]!.ring
    const left = covering.filter((p) => p.x === Math.min(...covering.map((q) => q.x))).map((p) => p.y)
    const right = covering.filter((p) => p.x === Math.max(...covering.map((q) => q.x))).map((p) => p.y)
    expect(Math.abs(Math.max(...left) - Math.max(...right))).toBeGreaterThan(0.5)
    expect(built.falls).toEqual([])
  })

  it('puts a strip footing under the plinth of a floor raised on one, and none under its walls', () => {
    const plan = box({ site: { ground: -0.6 } })
    const section = planSection(plan, line)
    expect(section.parts.some((p) => p.kind === 'plinth')).toBe(true)
    const built = sectionBuildUp(plan, section)
    expect(built.footings.length).toBeGreaterThan(0)
    expect(built.footings.every((f) => f.under === 'plinth' && f.kind === 'strip')).toBe(true)
    for (const f of built.footings) expect(f.bottom).toBeCloseTo(-0.6 - limit('footingDepth'), 6)
  })
})
