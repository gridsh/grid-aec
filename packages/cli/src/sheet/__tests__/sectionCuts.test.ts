/**
 * SHT-71 (C49): the sections are cut where the plan's `sections` say; with none, Grid chooses one
 * along each wing, one across the stair, at least two, none on a wall, and gives them in the
 * plan's own form.
 */
import { describe, expect, it } from 'vitest'
import { buildFloorPlan, planFloors, planForFloor, planSection, validatePlan } from '@ongrid/floorplan/geometry'
import { compileRoomsText } from '@ongrid/floorplan/rooms'
import { FloorPlanSchema, parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { chosenSectionLines, sectionCutOf, sheetSectionLines, wingsOf } from '../sideDrawings'
import { sheetPages } from '../pages'
import { planSectionsAnswer } from '../../mcp/sectionSetAnswer'

/** An L-shaped house: a 12 x 5 m south wing, a wing up its east end to 11 m, and a stair in it. */
function lHouse(): FloorPlan {
  const result = compileRoomsText([
    'walls outside 0.3 inside 0.1 height 2.7',
    'floor ground "Ground floor" level 0',
    'room living "Living room" living 8 x 5 at 0,0',
    'room kitchen "Kitchen" kitchen 4 x 5 east of living',
    'room hall "Hall" corridor 4 x 1.6 north of kitchen',
    'room stair "Stair" stair 1.2 x 4 north of hall align west through first',
    'room study "Study" study 2.7 x 4 east of stair',
    'floor first "First floor" level 1',
    'room bed "Bedroom" bedroom 2.7 x 4 east of stair',
  ].join('\n'))
  expect(result.problems).toEqual([])
  return parseFloorPlan(result.plan)
}

const axisOf = (line: { from: { x: number; y: number }; to: { x: number; y: number } }): 'x' | 'y' => (line.from.y === line.to.y ? 'x' : 'y')

describe('the sections Grid chooses (SHT-71)', () => {
  it('cuts an L-shaped house with a stair at least three times: along each wing and along the stair, none on a wall', () => {
    const plan = lHouse()
    const cuts = chosenSectionLines(plan)
    expect(cuts.length).toBeGreaterThanOrEqual(3)
    expect(cuts.map((cut) => cut.label)).toEqual([...'ABCDEF'].slice(0, cuts.length))
    // A along the south wing (east-west), B up the east wing (north-south), C up the stair's flight.
    expect(axisOf(cuts[0]!.line)).toBe('x')
    expect(cuts[0]!.line.from.y).toBeGreaterThan(0)
    expect(cuts[0]!.line.from.y).toBeLessThan(5)
    expect(axisOf(cuts[1]!.line)).toBe('y')
    expect(cuts[1]!.line.from.x).toBeGreaterThan(8)
    const stairCut = cuts[2]!.line
    expect(axisOf(stairCut)).toBe('y')
    // Inside the stair room, 1.2 m wide from the hall's west side, along its 4 m flight.
    const stair = buildFloorPlan(planForFloor(plan, 'ground')).rooms.find((room) => room.id === 'stair')!
    const xs = stair.polygon.map((p) => p.x)
    expect(stairCut.from.x).toBeGreaterThan(Math.min(...xs))
    expect(stairCut.from.x).toBeLessThan(Math.max(...xs))
    for (const floor of planFloors(plan)) {
      const walls = buildFloorPlan(planForFloor(plan, floor.id)).walls.filter((w) => !w.virtual)
      for (const { line } of cuts) {
        const across = axisOf(line) === 'x' ? 'y' : 'x'
        const at = line.from[across]
        for (const wall of walls) {
          const [p, q] = wall.centerline
          if (Math.abs(p[across] - q[across]) > 1e-6) continue
          expect(Math.abs(p[across] - at), wall.id).toBeGreaterThan(wall.thickness / 2)
        }
      }
    }
    for (const { line } of cuts) {
      const section = planSection(plan, line)
      expect(section.reach.missesBuilding).toBe(false)
      expect(section.reach.startInside).toBe(false)
      expect(section.reach.endInside).toBe(false)
    }
  })

  it('finds the two wings of an L and one of a rectangle', () => {
    const l: [number, number][] = [[0, 0], [12, 0], [12, 11], [8, 11], [8, 5], [0, 5]]
    expect(wingsOf([l])).toEqual([{ min: { x: 0, y: 0 }, max: { x: 12, y: 5 } }, { min: { x: 8, y: 0 }, max: { x: 12, y: 11 } }])
    expect(wingsOf([[[0, 0], [10, 0], [10, 8], [0, 8]]])).toEqual([{ min: { x: 0, y: 0 }, max: { x: 10, y: 8 } }])
  })

  it('cuts where the plan\'s sections say, in its order, and the sheets and plans draw those', () => {
    const plan = lHouse()
    const stated = parseFloorPlan({ ...plan, sections: [{ name: 'X', from: [4, -2], to: [4, 7], looking: 'right' }, { name: 'Y1', from: [-2, 2], to: [14, 2] }] })
    expect(sheetSectionLines(stated)).toEqual([
      { label: 'X', line: { from: { x: 4, y: -2 }, to: { x: 4, y: 7 }, toward: 'right' } },
      { label: 'Y1', line: { from: { x: -2, y: 2 }, to: { x: 14, y: 2 }, toward: 'left' } },
    ])
    const loaded = { file: 'l.json', plan: stated, ...validatePlan(stated) }
    const sheet = sheetPages(loaded, null, 'client', { name: 'l', date: new Date('2026-12-10T12:00:00Z') })
    const sectionsPage = sheet.pages.find((page) => page.picture?.kind === 'drawings' && page.picture.drawings.some((d) => d.of === 'section'))
    const drawn = sectionsPage?.picture?.kind === 'drawings' ? sectionsPage.picture.drawings.flatMap((d) => (d.of === 'section' ? [d.cut.label] : [])) : []
    expect(drawn).toEqual(['X', 'Y1'])
    for (const page of sheet.pages) if (page.picture?.kind === 'plan') expect((page.picture.sections ?? []).map((cut) => cut.label)).toEqual(['X', 'Y1'])
  })

  it('reads a plan\'s sections, refusing a name that is no section\'s and two of one name', () => {
    const base = { version: '1', walls: [], rooms: [], openings: [] }
    expect(FloorPlanSchema.safeParse({ ...base, sections: [{ name: 'A', from: [0, 0], to: [5, 0] }] }).success).toBe(true)
    expect(FloorPlanSchema.safeParse({ ...base, sections: [{ name: 'A-A', from: [0, 0], to: [5, 0] }] }).success).toBe(false)
    expect(FloorPlanSchema.safeParse({ ...base, sections: [{ name: 'A', from: [0, 0], to: [0, 0] }] }).success).toBe(false)
    expect(FloorPlanSchema.safeParse({ ...base, sections: [{ name: 'A', from: [0, 0], to: [5, 0] }, { name: 'a', from: [0, 1], to: [5, 1] }] }).success).toBe(false)
    expect(FloorPlanSchema.safeParse({ ...base, sections: [{ name: 'A', from: [0, 0], to: [5, 0], looking: 'north' }] }).success).toBe(false)
  })

  it('gives the cuts it chose in the plan\'s own form, which read back as the same sections', async () => {
    const plan = lHouse()
    const answer = await planSectionsAnswer(plan, 'technical')
    const planSections = (answer.data as { planSections: { name: string; from: [number, number]; to: [number, number]; looking: string }[] }).planSections
    expect(planSections.map((cut) => cut.name)).toEqual(chosenSectionLines(plan).map((cut) => cut.label))
    expect(answer.text).toContain('Grid chose these cuts')
    expect(answer.text).toContain(JSON.stringify(planSections))
    // Copied into the plan, they are the plan's own and cut where they did.
    const kept = parseFloorPlan({ ...plan, sections: planSections })
    expect(sheetSectionLines(kept).map(sectionCutOf)).toEqual(planSections)
    const again = await planSectionsAnswer(kept, 'technical')
    expect(again.text).toContain('The plan\'s own sections')
  })
})
