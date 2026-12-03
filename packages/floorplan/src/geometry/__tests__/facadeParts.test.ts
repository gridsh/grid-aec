/**
 * SHT-63: the parts of a facade, a cottage's chimneys and dormer and a shopfront's fascia, sign
 * band, pilaster, stall riser and louvre, in the schema, the check, the 3D scene and files, the
 * elevations and the sections.
 */
import { describe, expect, it } from 'vitest'
import { FloorPlanSchema, parseFloorPlan, type FloorPlan } from '../../types/floorplan'
import { blockSolid, cutSolid, floorFacadeParts } from '../facadeParts'
import { buildScene } from '../scene3d'
import { toObj } from '../export/obj'
import { planFacade } from '../facade'
import { planSection } from '../section'
import { validatePlan } from '../validate'

type Raw = Record<string, unknown>

const wall = (id: string, start: number[], end: number[], height: number): Raw => ({ id, start, end, thickness: 0.3, kind: 'exterior', height })

/** An 8 by 6 box on its walls' centre lines, its outline to the walls' outer faces 8.3 by 6.3. */
function box(floor: Raw, height = 2.7): FloorPlan {
  return parseFloorPlan({
    floors: [{ id: 'ground', name: 'Ground', level: 0, ...floor }],
    walls: [wall('s', [0, 0], [8, 0], height), wall('e', [8, 0], [8, 6], height), wall('n', [8, 6], [0, 6], height), wall('w', [0, 6], [0, 0], height)],
    rooms: [{ id: 'r', name: 'Room', boundary: ['s', 'e', 'n', 'w'], use: 'living' }],
    openings: []
  })
}

/**
 * A cottage: a gable roof at 45 degrees, its ridge east-west over y = 3 (underside 5.7), a chimney
 * on the ridge, one on the north slope and a box dormer on the south slope.
 */
const cottage = (extra: Raw[] = []): FloorPlan =>
  box({
    roof: { shape: 'gable', pitch: 45, eaves: 2.7, ridgeRuns: 'east-west', dormers: [{ id: 'dormer', shape: 'box', at: [4, 0.5], width: 1.6, height: 4 }] },
    facadeParts: [
      { id: 'stack', kind: 'chimney', at: [6, 3], width: 0.6, depth: 0.6, height: 6.5 },
      { id: 'back-stack', kind: 'chimney', at: [2, 4.5], width: 0.6, depth: 0.6, height: 6.5 },
      ...extra
    ]
  })

/** A shopfront: walls 3.6 m high, the south side with its fascia, pilaster, stall riser and louvre, a sign band on the east. */
const shop = (extra: Raw[] = []): FloorPlan =>
  box(
    {
      facadeParts: [
        { id: 'fascia', kind: 'fascia', side: 'south', depth: 0.15, base: 2.8, height: 3.3 },
        { id: 'pier', kind: 'pilaster', side: 'south', at: [0.4, 0], width: 0.4, depth: 0.1, height: 2.8 },
        { id: 'riser', kind: 'stall-riser', side: 'south', at: [4, 0], width: 4, depth: 0.05, height: 0.6 },
        { id: 'vent', kind: 'louvre', side: 'south', at: [7, 0], width: 1, depth: 0.05, base: 1, height: 2, blades: 5 },
        { id: 'sign', kind: 'sign-band', side: 'east', depth: 0.1, base: 2.4, height: 2.8 },
        ...extra
      ]
    },
    3.6
  )

const facesOf = (plan: FloorPlan, side: 'north' | 'east' | 'south' | 'west', id: string) => planFacade(plan, side).faces.filter((f) => f.part === id)

describe('the schema of a facade part (SHT-63)', () => {
  it('reads every kind, and refuses a part that leaves out what it needs', () => {
    expect(shop().floors![0]!.facadeParts!.map((p) => p.kind)).toEqual(['fascia', 'pilaster', 'stall-riser', 'louvre', 'sign-band'])
    const refused = (part: Raw): string => {
      const read = FloorPlanSchema.safeParse({ floors: [{ id: 'g', name: 'G', level: 0, facadeParts: [part] }], walls: [], rooms: [], openings: [] })
      return read.success ? '' : read.error.issues.map((i) => `${i.path.join('.')} ${i.message}`).join('; ')
    }
    expect(refused({ id: 'c', kind: 'chimney', width: 0.6, depth: 0.6, height: 7 })).toMatch(/at is needed on a chimney/)
    expect(refused({ id: 'c', kind: 'chimney', side: 'north', at: [1, 1], width: 0.6, depth: 0.6, height: 7 })).toMatch(/side belongs to a part on a side/)
    expect(refused({ id: 'f', kind: 'fascia', side: 'south', depth: 0.1, height: 3 })).toMatch(/base is needed/)
    expect(refused({ id: 'p', kind: 'pilaster', depth: 0.1, height: 3 })).toMatch(/side is needed/)
    expect(refused({ id: 'p', kind: 'pilaster', side: 'south', depth: 0.1, base: 3, height: 2 })).toMatch(/height must be higher than the base/)
    expect(refused({ id: 'p', kind: 'pilaster', side: 'south', depth: 0.1, height: 2, blades: 3 })).toMatch(/blades belongs to a louvre/)
  })
})

describe('where a facade part stands (SHT-63)', () => {
  it('stands a part on a side out from the walls\' outside face, the whole side unless its width says', () => {
    const { places, problems } = floorFacadeParts(shop(), 'ground')
    expect(problems).toEqual([])
    const fascia = places.find((p) => p.id === 'fascia')!
    expect(fascia.onRoof).toBe(false)
    const [block] = fascia.blocks
    expect([block!.bottom, block!.top]).toEqual([2.8, 3.3])
    const xs = block!.outline.map((p) => p.x)
    const ys = block!.outline.map((p) => p.y)
    expect([Math.min(...xs), Math.max(...xs)]).toEqual([expect.closeTo(-0.15, 6), expect.closeTo(8.15, 6)])
    expect([Math.min(...ys), Math.max(...ys)]).toEqual([expect.closeTo(-0.3, 6), expect.closeTo(-0.15, 6)])
    const pier = places.find((p) => p.id === 'pier')!.blocks[0]!
    expect(pier.bottom).toBe(0)
    expect(Math.max(...pier.outline.map((p) => p.x)) - Math.min(...pier.outline.map((p) => p.x))).toBeCloseTo(0.4, 6)
  })

  it('spreads a louvre\'s blades evenly up its height', () => {
    const vent = floorFacadeParts(shop(), 'ground').places.find((p) => p.id === 'vent')!
    expect(vent.blocks).toHaveLength(5)
    expect(vent.blocks.map((b) => (b.bottom + b.top) / 2)).toEqual([1.1, 1.3, 1.5, 1.7, 1.9].map((z) => expect.closeTo(z, 6)))
    expect(vent.solids).toHaveLength(5)
    // Unstated, one blade every louvreBladeSpacing.
    const plain = floorFacadeParts(shop([{ id: 'grille', kind: 'louvre', side: 'north', depth: 0.05, base: 0.3, height: 0.9 }]), 'ground').places.find((p) => p.id === 'grille')!
    expect(plain.blocks).toHaveLength(4)
  })

  it('stands a chimney up through the roof, from the roof\'s underside where it stands', () => {
    const { places, problems } = floorFacadeParts(cottage(), 'ground')
    expect(problems).toEqual([])
    const stack = places.find((p) => p.id === 'stack')!
    expect(stack.onRoof).toBe(true)
    // On the ridge its lowest underside is 0.3 m down either slope: 5.7 - 0.3.
    expect(stack.blocks[0]!.bottom).toBeCloseTo(5.4, 6)
    expect(stack.blocks[0]!.top).toBe(6.5)
    expect(places.find((p) => p.id === 'back-stack')!.blocks[0]!.bottom).toBeCloseTo(2.7 + 1.2, 6)
  })

  it('makes a dormer the solid between the roof\'s slope and its own roof', () => {
    const dormer = floorFacadeParts(cottage(), 'ground').places.find((p) => p.id === 'dormer')!
    expect(dormer.kind).toBe('dormer')
    expect(dormer.blocks).toEqual([])
    const points = dormer.solids[0]!.flat()
    // Its front stands on the slope at y = 0.5 (underside 3.2, top 3.45); its roof's top is 4 + 0.25.
    expect(Math.min(...points.map((p) => p.z))).toBeCloseTo(3.45, 6)
    expect(Math.max(...points.map((p) => p.z))).toBeCloseTo(4.25, 6)
    expect(Math.min(...points.map((p) => p.y))).toBeCloseTo(0.5, 6)
    // Every point lies on or over the slope's top.
    for (const p of points) expect(p.z).toBeGreaterThanOrEqual(2.7 + p.y + 0.25 - 1e-6)
  })

  it('cuts a convex solid closed', () => {
    const cube = blockSolid({ outline: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }], bottom: 0, top: 1 })
    const half = cutSolid(cube, { n: { x: 0, y: 0, z: -1 }, c: 0.5 })!
    expect(half).toHaveLength(6)
    expect(Math.max(...half.flat().map((p) => p.z))).toBeCloseTo(0.5, 9)
    expect(cutSolid(cube, { n: { x: 0, y: 0, z: 1 }, c: -2 })).toBeNull()
  })
})

describe('the check (SHT-63)', () => {
  it('leaves out a part with no outside wall on its side, and a chimney no higher than the roof', () => {
    const plan = cottage([
      { id: 'lost', kind: 'pilaster', side: 'north', at: [30, 6], width: 0.4, depth: 0.1, height: 2 },
      { id: 'stub', kind: 'chimney', at: [4, 2], width: 0.5, depth: 0.5, height: 4 }
    ])
    const issues = validatePlan(plan).issues.filter((i) => i.code === 'floor/facade-part-misplaced')
    expect(issues.map((i) => [i.code, i.id, i.message])).toEqual([
      ['floor/facade-part-misplaced', 'ground', 'The pilaster "lost" on floor "Ground" finds no outside wall on the north side, within its width, to stand on: it is left out'],
      ['floor/facade-part-misplaced', 'ground', 'The chimney "stub" on floor "Ground" has its top no higher than its foot, which is the roof where it stands: it is left out']
    ])
    expect(floorFacadeParts(plan, 'ground').places.map((p) => p.id)).toEqual(['stack', 'back-stack', 'dormer'])
    expect(validatePlan(shop()).issues.filter((i) => i.code === 'floor/facade-part-misplaced')).toEqual([])
  })
})

describe('the parts in 3D (SHT-63)', () => {
  it('gives the scene each part\'s solids, and the OBJ file writes them', () => {
    const scene = buildScene(cottage())
    expect(scene.facadeParts!.map((p) => [p.id, p.kind, p.onRoof])).toEqual([
      ['stack', 'chimney', true],
      ['back-stack', 'chimney', true],
      ['dormer', 'dormer', true]
    ])
    const obj = toObj(scene)
    for (const id of ['stack', 'back-stack', 'dormer']) expect(obj).toContain(`o facade_${id}`)
    expect(buildScene(box({})).facadeParts).toBeUndefined()
  })
})

describe('the parts in elevation (SHT-63)', () => {
  it('draws the chimney on the ridge from where it comes out of the near slope', () => {
    const [face] = facesOf(cottage(), 'south', 'stack')
    expect(face!.kind).toBe('part')
    expect(face!.partKind).toBe('chimney')
    // The near slope's top at its front (y = 2.7): 5.4 + 0.25.
    expect(face!.bottom).toBeCloseTo(5.65, 2)
    expect(face!.top).toBeCloseTo(6.5, 6)
    expect(face!.u1 - face!.u0).toBeCloseTo(0.6, 2)
  })

  it('shows of a chimney behind the ridge only what stands over it', () => {
    const [face] = facesOf(cottage(), 'south', 'back-stack')
    expect(face!.bottom).toBeCloseTo(5.95, 2)
    // Seen from the north, it stands on the near slope.
    const [north] = facesOf(cottage(), 'north', 'back-stack')
    expect(north!.bottom).toBeCloseTo(2.7 + 1.2 + 0.25, 2)
  })

  it('draws the dormer\'s front on the slope, after the roof\'s plane it stands on', () => {
    const facade = planFacade(cottage(), 'south')
    const [face] = facade.faces.filter((f) => f.part === 'dormer')
    expect([face!.bottom, face!.top]).toEqual([expect.closeTo(3.45, 2), expect.closeTo(4.25, 2)])
    expect(face!.u1 - face!.u0).toBeCloseTo(1.6, 2)
    const at = facade.faces.indexOf(face!)
    const planes = facade.faces.map((f, i) => (f.kind === 'roof-plane' ? i : -1)).filter((i) => i >= 0)
    expect(planes.length).toBeGreaterThan(0)
    expect(at).toBeGreaterThan(Math.max(...planes))
    expect(facade.parts).toEqual(['stack', 'back-stack', 'dormer'])
  })

  it('draws a shopfront\'s parts over its wall, the wall keeping its place and its weight', () => {
    const plain = planFacade(box({}, 3.6), 'south')
    const facade = planFacade(shop(), 'south')
    const wallOf = (f: typeof facade) => f.faces.find((face) => face.kind === 'wall')!
    expect(wallOf(facade).tier).toBe(wallOf(plain).tier)
    expect(facade.walls).toEqual(plain.walls)
    const fascia = facade.faces.filter((f) => f.part === 'fascia')
    expect(fascia.map((f) => [f.bottom, f.top])).toEqual([[2.8, 3.3]])
    expect(fascia[0]!.u1 - fascia[0]!.u0).toBeCloseTo(8.3, 2)
    expect(facade.faces.filter((f) => f.part === 'vent')).toHaveLength(5)
    expect(facade.faces.filter((f) => f.part === 'riser').map((f) => [f.bottom, f.top])).toEqual([[0, 0.6]])
    expect(facade.parts).toEqual(['fascia', 'pier', 'riser', 'vent', 'sign'])
    // The sign band on the east side shows from the east, and as a sliver from the south.
    expect(facesOf(shop(), 'east', 'sign')).toHaveLength(1)
  })
})

describe('the parts in section (SHT-63)', () => {
  it('cuts the parts the line crosses and sees the others beyond', () => {
    const section = planSection(shop(), { from: { x: 4, y: -3 }, to: { x: 4, y: 8 }, toward: 'right' })
    const cut = section.parts.filter((p) => p.kind === 'facade').map((p) => p.id)
    expect(cut).toEqual(['fascia', 'riser'])
    const riser = section.parts.find((p) => p.id === 'riser')!
    const ys = riser.rings.flat().map((p) => p.y)
    expect([Math.min(...ys), Math.max(...ys)]).toEqual([0, 0.6])
    expect(section.beyond.some((f) => f.kind === 'facade' && f.id === 'vent')).toBe(true)
  })
})
