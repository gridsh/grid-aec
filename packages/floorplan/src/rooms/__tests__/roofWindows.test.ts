/** WRT-109: a window whose top follows the roof over a gable wall, floor to ridge, written in rooms text. */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '../../types/floorplan'
import { validatePlan } from '../../geometry/validate'
import { buildScene } from '../../geometry/scene3d'
import { planFacade } from '../../geometry/facade'
import { planSunTable } from '../../geometry/sun'
import { wallTopProfile } from '../../geometry/roofs'
import { headReach, openingHead, openingShape, shapeArea } from '../../geometry/roofOpenings'
import { limit } from '../../geometry/tolerances'
import { compileRoomsText } from '../compile'
import { readRoomsText } from '../read'

const CHALET = `plan "Chalet"
walls outside 0.3 inside 0.1 height 3
room living "Living" living 10 x 8 at 0,0
roof gable pitch 40 eaves 3
`

function written(text: string): FloorPlan {
  const result = compileRoomsText(text)
  expect(result.problems).toEqual([])
  return parseFloorPlan(result.plan)
}

const glazing = (plan: FloorPlan) => plan.openings.find((o) => o.id === 'g1')!
const wallOf = (plan: FloorPlan) => plan.walls.find((w) => w.id === glazing(plan).wall)!

describe('a window whose top follows the roof', () => {
  it('is one window up to the ridge, its height its reach, its shape a pentagon', () => {
    const plan = written(`${CHALET}window g1 in living west, centred, 4 wide, sill 0, height to roof, fixed\n`)
    const g = glazing(plan)
    expect(g.toRoof).toBe(true)
    const profile = wallTopProfile(plan, wallOf(plan))!
    expect(profile).not.toBeNull()
    const head = openingHead(plan, g, wallOf(plan))!
    // Under the ridge the head turns: a pentagon (its sill's two corners and three along its head).
    expect(head).toHaveLength(3)
    expect(g.height).toBeCloseTo(headReach(head), 3)
    expect(g.height).toBeGreaterThan(3.35)
    expect(openingShape(g, head)).toHaveLength(5)
    // Every point of its head a hand under the wall's top.
    const top = Math.max(...profile.map((p) => p.z))
    expect(headReach(head)).toBeCloseTo(top - limit('roofGlazingHead'), 3)
  })

  it('is a trapezoid under one slope', () => {
    const plan = written(`${CHALET}window g1 in living west, 0.5 from south, 2 wide, sill 0.4, height to roof\n`)
    const head = openingHead(plan, glazing(plan), wallOf(plan))!
    expect(head).toHaveLength(2)
    expect(head[0]!.z).not.toBeCloseTo(head[1]!.z, 3)
  })

  it('is no window above the roof to the check', () => {
    const plan = written(`${CHALET}window g1 in living west, centred, 4 wide, sill 0, height to roof, fixed\n`)
    const about = validatePlan(plan).issues.filter((i) => i.id === 'g1').map((i) => i.code)
    expect(about).toEqual([])
    // As high a rectangle would stand above its wall: WRT-123 makes it as tall as the wall and warns.
    const square = compileRoomsText(`${CHALET}window g1 in living west, centred, 4 wide, sill 0, height ${glazing(plan).height}, fixed\n`)
    expect(square.problems.map((p) => p.code)).toEqual([])
    expect(square.warnings.map((p) => p.code)).toContain('rooms/opening-too-high')
  })

  it('counts its shape\'s area as glass, and the wall\'s hole is that shape', () => {
    const plan = written(`${CHALET}window g1 in living west, centred, 4 wide, sill 0, height to roof, fixed\n`)
    const g = glazing(plan)
    const head = openingHead(plan, g, wallOf(plan))!
    const area = shapeArea(g, head)
    expect(area).toBeLessThan(g.width * g.height)
    const room = planSunTable(plan).rooms.find((r) => r.room === 'living')!
    expect(room.windowArea).toBeCloseTo(area, 6)
    const scene = buildScene(plan)
    const wall = scene.walls.find((w) => w.id === wallOf(plan).id)!
    expect(wall.elevation.holes[0]).toHaveLength(5)
    // Its glass stands under its head everywhere, in pieces no wider than the step.
    const opening = scene.openings.find((o) => o.id === 'g1')!
    const glass = opening.parts.filter((p) => p.part === 'glass')
    expect(glass.length).toBeGreaterThan(10)
    expect(Math.max(...glass.map((p) => p.top))).toBeLessThanOrEqual(headReach(head) + 1e-6)
  })

  it('is drawn in elevation as its shape', () => {
    const plan = written(`${CHALET}window g1 in living west, centred, 4 wide, sill 0, height to roof, fixed\n`)
    const facade = planFacade(plan, 'west')
    const seen = facade.faces.flatMap((f) => f.openings).find((o) => o.id === 'g1')!
    expect(seen.outline).toHaveLength(5)
    expect(seen.window).toBeUndefined()
  })

  it('is refused on a door, beside a height, and read back as written', () => {
    expect(compileRoomsText(`${CHALET}door g1 in living west, centred, 1 wide, height to roof\n`).problems.map((p) => p.message).join(' ')).toContain("only a window's top follows the roof")
    expect(compileRoomsText(`${CHALET}window g1 in living west, centred, 1 wide, height 2, height to roof\n`).problems.map((p) => p.message).join(' ')).toContain('give one')
    const plan = written(`${CHALET}window g1 in living west, centred, 4 wide, sill 0, height to roof, fixed\n`)
    const reading = readRoomsText(plan, { prefer: 'rooms' })
    expect(reading.text).toContain('height to roof')
    expect(glazing(written(reading.text))).toEqual(glazing(plan))
  })
})
