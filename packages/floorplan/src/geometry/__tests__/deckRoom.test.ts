/**
 * SHT-71: a deck written as a room (outdoor terrace on the ground) is a platform: its elevation
 * shows its edge, its plan draws its edge solid, and it has a guard only where the plan states one.
 */
import { describe, expect, it } from 'vitest'
import { compileRoomsText } from '../../rooms/compile'
import { parseFloorPlan, type FloorPlan } from '../../types/floorplan'
import { planFacade } from '../facade'
import { buildFloorPlan } from '../floorplan'
import { planGuards } from '../guards'

function written(lines: readonly string[]): FloorPlan {
  const result = compileRoomsText(lines.join('\n'))
  expect(result.problems.filter((p) => p.severity !== 'warning')).toEqual([])
  return parseFloorPlan(result.plan)
}

/** A house with a 4.00 x 3.00 m deck 0.45 m up off its south wall, and the garden round it at the ground. */
const raised = (): FloorPlan =>
  written([
    'walls outside 0.3 inside 0.1 height 2.7',
    'room l "Living" living 8 x 5 at 0,0',
    'room d "Deck" - 4 x 3 south of l floor 0.45 outdoor terrace',
    'room g "Garden" - 4 x 4 south of d outdoor garden',
  ])

/** A house whose ground floor stands 0.45 m above the ground, a 4.00 x 3.00 m deck off its south wall at the floor's level. */
const onPlinth = (): FloorPlan =>
  written([
    'walls outside 0.3 inside 0.1 height 2.7',
    'plinth 0.45',
    'room l "Living" living 8 x 5 at 0,0',
    'room d "Deck" - 4 x 3 south of l outdoor terrace',
  ])

describe('a deck written as a room (SHT-71)', () => {
  it('shows its platform edge in elevation as a band 4.00 m long with its top 0.45 m up, and no railing', () => {
    const facade = planFacade(raised(), 'south')
    const bands = facade.faces.filter((f) => f.kind === 'slab' && f.floor === 'ground' && Math.abs(f.top - 0.45) < 1e-9)
    expect(bands).toHaveLength(1)
    expect(bands[0]!.u1 - bands[0]!.u0).toBeCloseTo(4, 9)
    // Its boards and joists, 0.20 m deep under its top.
    expect(bands[0]!.bottom).toBeCloseTo(0.25, 9)
    expect(facade.guards).toEqual([])
  })

  it('stands 0.45 m above the ground on a raised ground floor, with no guard Grid takes', () => {
    const plan = onPlinth()
    expect(planGuards(plan)).toEqual([])
    const facade = planFacade(plan, 'south')
    expect(facade.ground.level).toBeCloseTo(-0.45, 9)
    const bands = facade.faces.filter((f) => f.kind === 'slab' && Math.abs(f.top) < 1e-9 && Math.abs(f.u1 - f.u0 - 4) < 1e-9)
    expect(bands).toHaveLength(1)
    expect(bands[0]!.bottom).toBeCloseTo(-0.2, 9)
    expect(facade.guards).toEqual([])
  })

  it('keeps a guard the plan states along it', () => {
    const base = raised()
    const south = base.walls.find((w) => w.virtual === true && w.start[1] === w.end[1] && Math.min(w.start[1], w.end[1]) < -3)!
    const plan = { ...base, walls: base.walls.map((w) => (w.id === south.id ? { ...w, virtual: undefined, railing: true, thickness: 0.05, height: 1 } : w)) }
    const guards = planGuards(plan)
    expect(guards.map((g) => [g.id, g.stated])).toEqual([[south.id, true]])
  })

  it('draws its edges on the plan as a platform\'s, not as dividing lines', () => {
    const plan = raised()
    const drawing = buildFloorPlan(plan)
    const deck = plan.rooms.find((r) => r.id === 'd')!
    // Its three open sides, 4.00 + 3.00 + 3.00 m, are a platform's edge, the side against the garden too.
    const edges = drawing.walls.filter((w) => deck.boundary.includes(w.id) && w.virtual).flatMap((w) => w.deckEdges ?? [])
    expect(edges.reduce((sum, [a, b]) => sum + Math.hypot(b.x - a.x, b.y - a.y), 0)).toBeCloseTo(10, 9)
    // The garden's own open edges stay open edges.
    const garden = plan.rooms.find((r) => r.id === 'g')!
    const own = drawing.walls.filter((w) => garden.boundary.includes(w.id) && !deck.boundary.includes(w.id) && w.virtual)
    expect(own.length).toBeGreaterThan(0)
    for (const edge of own) expect(edge.deckEdges).toBeUndefined()
  })
})
