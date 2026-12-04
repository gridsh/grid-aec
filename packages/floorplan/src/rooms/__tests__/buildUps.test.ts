/**
 * WRT-120: a plan's build-ups written in rooms text, one line each, and given back by the
 * read-back, so a plan written from its own read-back keeps them.
 */
import { describe, expect, it } from 'vitest'
import { compileRoomsText, readRoomsText, stampFor } from '../index'
import { buildUpOfLine, keptBuildUps } from '../buildUps'
import { parseFloorPlan, safeParseFloorPlan, statedWall, type FloorPlan } from '../../types/floorplan'

function written(text: string): FloorPlan {
  const result = compileRoomsText(text)
  expect(result.problems).toEqual([])
  return parseFloorPlan(result.plan)
}

function refused(text: string): string {
  const result = compileRoomsText(text)
  expect(result.plan).toBeNull()
  return result.problems.map((p) => p.message).join('\n')
}

/** The build-ups and every reference to one, as a plan holds them. */
function buildUpsOf(plan: FloorPlan): unknown {
  return {
    buildUps: plan.buildUps,
    walls: plan.walls.filter((w) => w.buildUp !== undefined).map((w) => [w.id, w.buildUp]),
    floors: (plan.floors ?? []).map((f) => [f.id, f.slabBuildUp, f.roofBuildUp]),
  }
}

const HOUSE = [
  'walls outside 0.3 inside 0.1 height 2.6',
  'floor ground "Ground" slab 0.3',
  'room living "Living" living 5 x 4 at 0,0',
  'room bed "Bedroom" bedroom 3 x 4 east of living',
  'wall living south id s-wall',
  'door d1 between living and bed, centred, 0.9 wide',
]

const CAVITY = 'buildup cavity "Cavity wall" walls s-wall layers "Facing brick" 0.1, cavity 50mm cavity, "Mineral wool" 0.05 insulation, block 0.1'

describe('a build-up line', () => {
  it('reads the layers in order, each with its thickness in its unit and its kind when stated', () => {
    expect(buildUpOfLine(CAVITY, 1)).toEqual({
      buildUp: {
        id: 'cavity',
        name: 'Cavity wall',
        layers: [
          { material: 'Facing brick', thickness: 0.1 },
          { material: 'cavity', thickness: 0.05, kind: 'cavity' },
          { material: 'Mineral wool', thickness: 0.05, kind: 'insulation' },
          { material: 'block', thickness: 0.1 },
        ],
      },
      walls: ['s-wall'],
      slabs: [],
      roofs: [],
    })
  })

  it('names a build-up with no name by its id, and takes a membrane 0 thick', () => {
    expect(buildUpOfLine('buildup dpm layers polythene 0 membrane, screed 0.065 screed').buildUp).toEqual({
      id: 'dpm',
      name: 'dpm',
      layers: [
        { material: 'polythene', thickness: 0, kind: 'membrane' },
        { material: 'screed', thickness: 0.065, kind: 'screed' },
      ],
    })
  })

  it('sets the build-up on the walls, slabs and roofs it names, and lists it in the plan', () => {
    const plan = written([...HOUSE, CAVITY, 'buildup slab "Ground slab" slabs ground layers screed 0.05 screed, concrete 0.25', 'buildup warm "Warm roof" roofs ground layers membrane 0 membrane, "PIR board" 0.12 insulation, deck 0.018'].join('\n'))
    expect(plan.buildUps!.map((b) => b.id)).toEqual(['cavity', 'slab', 'warm'])
    expect(plan.walls.filter((w) => w.buildUp !== undefined).map((w) => [w.id, w.buildUp])).toEqual([['s-wall', 'cavity']])
    expect(plan.floors!.map((f) => [f.id, f.slabBuildUp, f.roofBuildUp])).toEqual([['ground', 'slab', 'warm']])
  })

  it('refuses a line with no layers, a layer it cannot read, and a solid layer 0 thick', () => {
    expect(refused([...HOUSE, 'buildup cavity walls s-wall'].join('\n'))).toMatch(/Line 7: write buildup <id>/)
    expect(refused([...HOUSE, 'buildup cavity layers brick'].join('\n'))).toMatch(/Line 7: 'brick' is no layer: <material> <thickness> \[<kind>\]/)
    // Two layers with no comma between them are refused, not read as one material.
    expect(refused([...HOUSE, 'buildup cavity layers brick 0.1 block 0.1'].join('\n'))).toMatch(/'brick 0.1 block 0.1' is no layer/)
    expect(refused([...HOUSE, 'buildup cavity layers brick 0'].join('\n'))).toMatch(/Line 7: build-up 'cavity' would not be read: .*only a membrane may be 0 thick/)
  })

  it('refuses a wall or floor the plan does not have, a part two lines name and a build-up written twice', () => {
    expect(refused([...HOUSE, 'buildup cavity walls s-wal layers brick 0.3'].join('\n'))).toMatch(/Line 7: build-up 'cavity' names wall 's-wal', which the plan does not have; 's-wall' is the nearest it has/)
    expect(refused([...HOUSE, 'buildup cavity slabs first layers brick 0.3'].join('\n'))).toMatch(/names slab 'first', which the plan does not have/)
    expect(refused([...HOUSE, 'buildup a walls s-wall layers brick 0.3', 'buildup b walls s-wall layers block 0.3'].join('\n'))).toMatch(/Line 8: wall 's-wall' is named by build-up 'b' and by 'a'/)
    expect(refused([...HOUSE, 'buildup a layers brick 0.3', 'buildup a layers block 0.3'].join('\n'))).toMatch(/Line 8: build-up 'a' is written on line 7 too/)
  })
})

describe('the read-back', () => {
  const text = [...HOUSE, CAVITY, 'buildup slab "Ground slab" slabs ground roofs ground layers screed 0.05 screed, "C30 concrete" 0.25 solid', 'buildup spare "Spare" layers "Board 12.5" 0.0125'].join('\n')

  it('writes each build-up as its line, its materials and name in quotes', () => {
    const reading = readRoomsText(written(text))
    expect(reading.text).toContain('buildup cavity "Cavity wall" walls s-wall layers "Facing brick" 0.1, "cavity" 0.05 cavity, "Mineral wool" 0.05 insulation, "block" 0.1')
    expect(reading.text).toContain('buildup slab "Ground slab" slabs ground roofs ground layers "screed" 0.05 screed, "C30 concrete" 0.25 solid')
    expect(reading.text).toContain('buildup spare "Spare" layers "Board 12.5" 0.0125')
    expect(reading.notHeld).not.toContain('buildUps')
  })

  it('gives back the same build-ups on the same parts when its worked-out text is written again', () => {
    const plan = written(text)
    // A plan not written from rooms text is read back worked out.
    const reading = readRoomsText({ ...plan, written: undefined })
    expect(reading.kept).toBe(false)
    expect(reading.text).toContain('buildup cavity')
    expect(buildUpsOf(written(reading.text))).toEqual(buildUpsOf(plan))
  })

  it('adds the build-ups a tool gave after the text was written to the text kept', () => {
    const base = `${HOUSE.join('\n')}\n`
    const compiled = parseFloorPlan(compileRoomsText(base).plan)
    const file = {
      ...compiled,
      walls: compiled.walls.map(statedWall).map((w) => (w.id === 's-wall' ? { ...w, buildUp: 'cavity' } : w)),
      floors: compiled.floors!.map((f) => ({ ...f, slabBuildUp: 'slab' })),
      written: stampFor(compiled, base),
      buildUps: [
        { id: 'cavity', name: 'Cavity wall', layers: [{ material: 'Brick', thickness: 0.1 }, { material: 'Block', thickness: 0.2 }] },
        { id: 'slab', name: 'Slab', layers: [{ material: 'Concrete', thickness: 0.3 }] },
      ],
    }
    const plan = parseFloorPlan(JSON.parse(JSON.stringify(file)))
    const reading = readRoomsText(plan)
    expect(reading.kept).toBe(true)
    expect(reading.text.startsWith(base.split('\n')[0]!) || reading.text.includes(HOUSE[2]!)).toBe(true)
    expect(reading.text).toContain('buildup cavity "Cavity wall" walls s-wall layers "Brick" 0.1, "Block" 0.2')
    expect(reading.text).toContain('buildup slab "Slab" slabs ground layers "Concrete" 0.3')
    expect(buildUpsOf(safeParseFloorPlan(compileRoomsText(reading.text).plan)!)).toEqual(buildUpsOf(plan))
  })
})

describe('a text with no build-up line written over a file with build-ups', () => {
  it('keeps each wall and floor naming its build-up by id, and leaves a text that writes some as it is', () => {
    const before = written([...HOUSE, CAVITY, 'buildup slab slabs ground layers concrete 0.3'].join('\n'))
    const again = written(HOUSE.join('\n'))
    const kept = keptBuildUps(before, again)
    expect(kept.walls.find((w) => w.id === 's-wall')!.buildUp).toBe('cavity')
    expect(kept.floors![0]!.slabBuildUp).toBe('slab')
    const own = written([...HOUSE, 'buildup other walls s-wall layers block 0.3'].join('\n'))
    expect(keptBuildUps(before, own)).toBe(own)
  })
})
