/**
 * SHT-65 (C35): build-ups a plan states, layer by layer: the schema, the lookups, the check, and a
 * section that draws a part naming one with its own layers.
 *
 * The house: the two-floor house of the test plans, its outside walls 0.3 m, cut north to south at
 * x = 9 (as SHT-62's tests cut it). The build-ups are invented: no figure is any standard's.
 */
import { describe, expect, it } from 'vitest'
import { edit, twoFloorHouse } from '../../test-support/plans'
import { parseFloorPlan, type BuildUp, type FloorPlan } from '../../types/floorplan'
import { buildUpIssues, buildUpTotal, roofBuildUp, slabBuildUp, wallBuildUp } from '../buildUps'
import { planSection, type SectionLine } from '../section'
import { sectionBuildUp } from '../sectionBuildUp'
import { validatePlan } from '../validate'

const ACROSS: SectionLine = { from: { x: 9, y: -3 }, to: { x: 9, y: 11 }, toward: 'left' }

const BRICK_WALL: BuildUp = {
  id: 'ext',
  name: 'Brick and block',
  layers: [
    { material: 'Brick', thickness: 0.1 },
    { material: 'Air', thickness: 0.05, kind: 'cavity' },
    { material: 'Mineral wool', thickness: 0.1, kind: 'insulation' },
    { material: 'Block', thickness: 0.05 },
  ],
}
const GROUND_SLAB: BuildUp = {
  id: 'gs',
  name: 'Ground slab',
  layers: [
    { material: 'Screed', thickness: 0.05, kind: 'screed' },
    { material: 'Polythene', thickness: 0, kind: 'membrane' },
    { material: 'Concrete', thickness: 0.2 },
  ],
}
const FLAT_ROOF: BuildUp = {
  id: 'roof',
  name: 'Warm roof',
  layers: [
    { material: 'Membrane', thickness: 0, kind: 'membrane' },
    { material: 'Board', thickness: 0.15, kind: 'insulation' },
    { material: 'Deck', thickness: 0.1 },
  ],
}

const house = (change: (copy: FloorPlan) => void = () => {}): FloorPlan =>
  edit(twoFloorHouse(), (copy) => {
    for (const w of copy.walls) if (w.kind === 'exterior') w.thickness = 0.3
    copy.buildUps = [BRICK_WALL, GROUND_SLAB, FLAT_ROOF]
    change(copy)
  })

const codes = (plan: FloorPlan): string[] => buildUpIssues(plan).map((i) => `${i.code} ${i.id}`)

describe('a build-up in the plan file', () => {
  it('reads named build-ups and the parts that name them', () => {
    const plan = parseFloorPlan({
      version: '1',
      floors: [{ id: 'g', name: 'Ground', slabBuildUp: 'gs', roofBuildUp: 'roof' }],
      walls: [{ id: 'w', start: [0, 0], end: [4, 0], thickness: 0.3, height: 2.7, buildUp: 'ext', floor: 'g' }],
      types: { walls: [{ id: 't', name: 'Outside', buildUp: 'ext' }] },
      buildUps: [BRICK_WALL, GROUND_SLAB, FLAT_ROOF],
    })
    expect(plan.buildUps).toHaveLength(3)
    expect(plan.walls[0]!.buildUp).toBe('ext')
    expect(plan.floors![0]!.slabBuildUp).toBe('gs')
    expect(plan.types!.walls![0]!.buildUp).toBe('ext')
  })

  it('refuses a layer with no thickness that is not a membrane', () => {
    expect(() => parseFloorPlan({ version: '1', buildUps: [{ id: 'x', name: 'X', layers: [{ material: 'Brick', thickness: 0 }] }] })).toThrow(/only a membrane may be 0 thick/)
    expect(() => parseFloorPlan({ version: '1', buildUps: [{ id: 'x', name: 'X', layers: [] }] })).toThrow()
  })

  it('reads a plan with none exactly as before', () => {
    const plan = parseFloorPlan({ version: '1', walls: [{ id: 'w', start: [0, 0], end: [4, 0] }] })
    expect('buildUps' in plan).toBe(false)
    expect(buildUpIssues(plan)).toEqual([])
  })
})

describe('the build-up a part takes', () => {
  it('is the wall\'s own, else its wall type\'s; a slab\'s and a roof\'s their floor\'s', () => {
    const plan = house((copy) => {
      copy.types = { walls: [{ id: 't', name: 'Outside', buildUp: 'ext' }] }
      copy.walls.find((w) => w.id === 's2')!.buildUp = 'ext'
      copy.walls.find((w) => w.id === 'n1')!.wallType = 't'
      copy.floors![0]!.slabBuildUp = 'gs'
      copy.floors![1]!.roofBuildUp = 'roof'
    })
    expect(wallBuildUp(plan, plan.walls.find((w) => w.id === 's2')!)?.id).toBe('ext')
    expect(wallBuildUp(plan, plan.walls.find((w) => w.id === 'n1')!)?.id).toBe('ext')
    expect(wallBuildUp(plan, plan.walls.find((w) => w.id === 'kb2')!)).toBeNull()
    expect(slabBuildUp(plan, 'ground')?.id).toBe('gs')
    expect(roofBuildUp(plan, 'first')?.id).toBe('roof')
    expect(roofBuildUp(plan, 'ground')).toBeNull()
    expect(buildUpTotal(BRICK_WALL)).toBeCloseTo(0.3, 9)
  })
})

describe("the check on a plan's build-ups", () => {
  it('says nothing when every part is as thick as its build-up', () => {
    const plan = house((copy) => {
      copy.walls.find((w) => w.id === 's2')!.buildUp = 'ext'
      copy.floors![0]!.slabBuildUp = 'gs'
      copy.floors![0]!.slab = 0.25
      copy.floors![1]!.roofBuildUp = 'roof'
    })
    expect(codes(plan)).toEqual([])
  })

  it('says when a wall or a slab is not as thick as its build-up, and when a floor states no slab thickness', () => {
    const plan = house((copy) => {
      copy.walls.find((w) => w.id === 's2')!.thickness = 0.35
      copy.walls.find((w) => w.id === 's2')!.buildUp = 'ext'
      copy.floors![0]!.slabBuildUp = 'gs'
      copy.floors![0]!.slab = 0.3
      copy.floors![1]!.slabBuildUp = 'ext'
    })
    expect(codes(plan)).toEqual(['plan/build-up-thickness s2', 'plan/build-up-thickness ground', 'plan/build-up-thickness first'])
    const [wall, slab, unstated] = buildUpIssues(plan)
    expect(wall!.message).toBe('Wall "s2" is 0.350 m thick, but its build-up "ext" adds up to 0.300 m; its layers are drawn as shares of the wall')
    expect(slab!.message).toMatch(/^The slab of floor "ground" is 0.300 m thick/)
    expect(unstated!.message).toMatch(/^Floor "first" states no slab thickness, so its slab is drawn 0.250 m thick, but its build-up "ext" adds up to 0.300 m/)
  })

  it('says when a part names a build-up the plan does not hold, with the one most likely meant, and when one is listed twice', () => {
    const plan = house((copy) => {
      copy.walls.find((w) => w.id === 's2')!.buildUp = 'exx'
      copy.floors![1]!.roofBuildUp = 'nope'
      copy.buildUps = [...copy.buildUps!, { ...GROUND_SLAB }]
    })
    expect(codes(plan)).toEqual(['plan/build-up-duplicate-id gs', 'plan/build-up-unknown s2', 'plan/build-up-unknown first'])
    expect(buildUpIssues(plan)[1]!.message).toContain('"ext" is the build-up most likely meant')
  })

  it('is part of the drawing\'s check', () => {
    const plan = house((copy) => {
      copy.walls.find((w) => w.id === 's2')!.buildUp = 'nope'
    })
    expect(validatePlan(plan).issues.some((i) => i.code === 'plan/build-up-unknown' && i.id === 's2')).toBe(true)
  })
})

describe('a section of parts that name their build-ups', () => {
  const plan = house((copy) => {
    copy.walls.find((w) => w.id === 's2')!.buildUp = 'ext'
    copy.floors![0]!.slabBuildUp = 'gs'
    copy.floors![0]!.slab = 0.25
    copy.floors![1]!.roofBuildUp = 'roof'
  })
  const built = sectionBuildUp(plan, planSection(plan, ACROSS))
  const of = (part: string, id: string) => built.layers.filter((l) => l.part === part && l.id === id)

  it('draws a wall with its own layers, each its share of the wall, with its material', () => {
    const layers = of('wall', 's2')
    expect(layers.map((l) => l.kind)).toEqual(['solid', 'cavity', 'insulation', 'solid'])
    expect(layers.map((l) => l.material)).toEqual(['Brick', 'Air', 'Mineral wool', 'Block'])
    expect(layers.map((l) => l.thickness)).toEqual([0.1, 0.05, 0.1, 0.05])
    expect(layers.every((l) => l.buildUp === 'ext')).toBe(true)
  })

  it("draws the ground slab and the roof from theirs, a membrane as a line, and leaves the others Grid's typical take", () => {
    const slab = of('slab', 'ground')
    expect(slab.map((l) => l.material)).toEqual(['Screed', 'Concrete'])
    expect(slab[0]!.thickness).toBeCloseTo(0.05, 3)
    expect(built.membranes.filter((m) => m.part === 'slab' && m.id === 'ground')).toHaveLength(1)
    expect(of('roof', 'first').map((l) => l.material)).toEqual(['Board', 'Deck'])
    // The north wall names none: Grid's cavity wall, with no material.
    expect(of('wall', 'n1').every((l) => l.material === undefined && l.buildUp === undefined)).toBe(true)
    const note = built.notes.find((n) => n.kind === 'build-up')!
    expect(note.ids).not.toContain('s2')
    expect(note.ids).not.toContain('ground')
    expect(note.ids).toContain('n1')
    expect(note.words).toMatch(/that name no build-up are Grid's typical build-up/)
  })

  it('lists no typical build-up when every part layered names its own', () => {
    const all = house((copy) => {
      for (const w of copy.walls) if (w.kind === 'exterior') w.buildUp = 'ext'
      for (const f of copy.floors!) f.slabBuildUp = 'gs'
      copy.floors![1]!.roofBuildUp = 'roof'
    })
    const notes = sectionBuildUp(all, planSection(all, ACROSS)).notes
    expect(notes.some((n) => n.kind === 'build-up')).toBe(false)
  })
})
