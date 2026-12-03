/**
 * SHT-37: balconies in elevation: each balcony's slab edge, a glass guard (SHT-60's, the one
 * source of a railing) drawn as a balustrade the door behind is seen through, and a recessed balcony with its slab across its open front and its
 * back wall with the door behind.
 */
import { describe, expect, it } from 'vitest'
import { compileRoomsText } from '../../rooms/index'
import { parseFloorPlan, type FloorPlan } from '../../types/floorplan'
import { planFacade, type FacadeFace } from '../facade'
import type { FacadeGuard } from '../guards'


/**
 * Three floors of two flats, 0.3 m outside walls 2.7 m high. On the first floor a balcony 4 m by
 * 1.5 m stands out south of the west flat's living room (its edges as `edge` says), and a loggia
 * 3 m by 1.5 m is set into the east flat in front of its bedroom, between its living room and its
 * study, open to the south; each has a 2.4 m
 * high sliding door. The first floor's level is 2.95 m: 2.7 m of wall and a 0.25 m slab.
 */
function flats(edge: string, options: { readonly slab?: string; readonly balconyFloor?: 'g' | 'f1'; readonly glass?: boolean } = {}): FloorPlan {
  const balconyOn = options.balconyFloor ?? 'f1'
  const balcony = [`room bal "Balcony" - 4 x 1.5 south of ${balconyOn === 'g' ? 'a' : 'c'} outdoor balcony ${edge}`.trim(), `door s1 between ${balconyOn === 'g' ? 'a' : 'c'} and bal, centred, 2.4 wide, height 2.4 sliding`]
  const result = compileRoomsText(
    [
      'walls outside 0.3 inside 0.1 height 2.7',
      'floor g "Ground" level 0',
      'room a "Living" living 6 x 5 at 0,0',
      'room b "Living B" living 6 x 5 east of a',
      ...(balconyOn === 'g' ? balcony : []),
      `floor f1 "First" level 1${options.slab === undefined ? '' : ` slab ${options.slab}`}`,
      'room c "Living" living 6 x 5 at 0,0',
      'room d "Living D" living 3 x 5 east of c',
      'room d2 "Bed" bedroom 3 x 3.5 east of d align north',
      'room d3 "Study" study 3 x 5 east of d2 align north',
      'room log "Loggia" - 3 x 1.5 south of d2 outdoor balcony',
      'door s2 between d2 and log, centred, 1.8 wide, height 2.4 sliding',
      ...(balconyOn === 'f1' ? balcony : []),
      'floor f2 "Second" level 2',
      'room e "Living" living 6 x 5 at 0,0',
      'room h "Living H" living 6 x 5 east of e',
    ].join('\n')
  )
  expect(result.problems).toEqual([])
  // Rooms text writes no guard kind (SHT-60): a railing stated glass is set on the plan itself.
  const plan = result.plan as { walls: { railing?: boolean; guard?: string }[] }
  if (options.glass === true) for (const wall of plan.walls) if (wall.railing === true) wall.guard = 'glass'
  return parseFloorPlan(plan)
}

const box = (f: Pick<FacadeFace, 'u0' | 'u1' | 'bottom' | 'top'>): number[] => [f.u0, f.u1, f.bottom, f.top]
const slabs = (faces: readonly FacadeFace[], floor = 'f1'): FacadeFace[] => faces.filter((f) => f.kind === 'slab' && f.floor === floor)

describe('a balcony stands on its slab edge (SHT-37)', () => {
  it('draws a projecting balcony with open edges as its slab, with the door behind it whole', () => {
    const facade = planFacade(flats(''), 'south')
    const balcony = slabs(facade.faces).find((f) => f.depth === 0)!
    expect(box(balcony)).toEqual([0, 4, 2.7, 2.95])
    const back = facade.faces.find((f) => f.openings.some((o) => o.id === 's1'))!
    expect(back.depth).toBe(1.5)
    expect(back.openings.find((o) => o.id === 's1')).toMatchObject({ u0: 0.8, u1: 3.2, bottom: 2.95, top: 5.35 })
    expect([...facade.openings].sort()).toEqual(['s1', 's2'])
  })

  it('runs the slab edge under a railing\'s outside face, corner to corner', () => {
    const facade = planFacade(flats('edge railing 1.1'), 'south')
    const front = slabs(facade.faces).filter((f) => f.depth === 0)
    expect(front.map(box)).toEqual([[-0.1, 4.1, 2.7, 2.95]])
    // A railing is no wall face (SHT-60): it is a guard, seen through.
    expect(facade.faces.filter((f) => f.kind === 'wall' && f.depth === 0)).toEqual([])
    // The railing's guard runs along its middle, half its 0.1 m in from the slab's edge.
    expect(facade.guards.filter((g) => g.stated).map((g) => [g.kind, g.u0, g.u1, g.depth])).toEqual([['rail', -0.05, 4.05, 0.05]])
  })

  it('draws a slab edge across a loggia\'s open front, with its back wall and door 1.5 m behind', () => {
    const facade = planFacade(flats(''), 'south')
    const loggia = slabs(facade.faces).find((f) => f.u0 > 9)!
    expect(box(loggia)).toEqual([9.2, 12.2, 2.7, 2.95])
    const back = facade.faces.find((f) => f.openings.some((o) => o.id === 's2'))!
    expect(back.depth - loggia.depth).toBe(1.5)
    expect(back.openings.find((o) => o.id === 's2')).toMatchObject({ bottom: 2.95, top: 5.35 })
    // The building's front on each side of the loggia stands where its slab edge does.
    const beside = facade.faces.filter((f) => f.kind === 'wall' && f.floor === 'f1' && f.depth === loggia.depth)
    expect(beside.some((f) => f.u0 < 9 && f.u1 >= 9.1)).toBe(true)
    expect(beside.some((f) => f.u0 <= 12.3 && f.u1 > 12.3)).toBe(true)
  })

  it('draws no balcony slab where the floor\'s own band runs already', () => {
    const facade = planFacade(flats('', { slab: '0.3' }), 'south')
    const atBalcony = slabs(facade.faces).filter((f) => f.u0 < 4 && f.u1 > 0 && f.depth === 0)
    expect(atBalcony.map(box)).toEqual([[0, 4, 2.7, 3]])
  })

  it('draws no slab edge under a balcony on the ground, nor one seen from behind the building', () => {
    expect(slabs(planFacade(flats('', { balconyFloor: 'g' }), 'south').faces, 'g')).toEqual([])
    // From the north the balcony's edges stand against the flat's wall: none faces that way.
    expect(slabs(planFacade(flats('edge railing 1.1'), 'north').faces)).toEqual([])
  })

  it('shows a projecting balcony\'s side edge on the facade it stands out from', () => {
    const east = planFacade(flats(''), 'east')
    const side = slabs(east.faces).filter((f) => f.u0 < -0.3)
    // Seen from the east, south is on the left: the balcony stands out to 1.8 m past the 0.3 m wall's outside face.
    expect(side.map((f) => [f.u0, f.bottom, f.top])).toEqual([[-1.8, 2.7, 2.95]])
  })
})

describe('a glass guard is drawn as a balustrade the door behind is seen through (SHT-37)', () => {
  // The balcony's front railing, the one stated guard the south side sees.
  const front = (plan: FloorPlan): FacadeGuard => planFacade(plan, 'south').guards.find((g) => g.stated)!

  it('gives a glass guard a handrail, a base, glass and posts between panels no wider than 1.5 m', () => {
    const guard = front(flats('edge railing 1.1', { glass: true }))
    // The guard stands on the balcony's floor, 2.95 m, and is 1.1 m high, along its railing's middle.
    expect(box(guard)).toEqual([-0.05, 4.05, 2.95, 4.05])
    const b = guard.balustrade!
    expect(box(b.rail)).toEqual([-0.05, 4.05, 4, 4.05])
    expect(box(b.base)).toEqual([-0.05, 4.05, 2.95, 3.05])
    expect(box(b.glass)).toEqual([-0.05, 4.05, 3.05, 4])
    // 4.1 m in three panels: a post at each end and two between.
    expect(b.posts.map((p) => [p.u0, p.u1])).toEqual([[-0.05, 0], [1.291667, 1.341667], [2.658333, 2.708333], [4, 4.05]])
  })

  it('keeps the sliding door behind it whole, and the wall it is in', () => {
    const facade = planFacade(flats('edge railing 1.1', { glass: true }), 'south')
    expect([...facade.openings].sort()).toEqual(['s1', 's2'])
    const back = facade.faces.find((f) => f.openings.some((o) => o.id === 's1'))!
    expect(back.openings.find((o) => o.id === 's1')).toMatchObject({ bottom: 2.95, top: 5.35 })
  })

  it('does not hide a door a balustrade covers whole', () => {
    // A guard as high as the storey stands in front of the whole door: it is still seen through.
    const plan = flats('edge railing 2.7', { glass: true })
    expect([...planFacade(plan, 'south').openings].sort()).toEqual(['s1', 's2'])
    expect(front(plan).balustrade).toBeDefined()
  })

  it('leaves a rail as SHT-60 draws it, with no balustrade', () => {
    const guard = front(flats('edge railing 1.1'))
    expect(guard.kind).toBe('rail')
    expect(guard.balustrade).toBeUndefined()
  })

  it('keeps a solid wall round a balcony solid, with no balustrade', () => {
    const facade = planFacade(flats('edge wall 1.1'), 'south')
    const parapet = facade.faces.find((f) => f.kind === 'wall' && f.depth === 0)!
    expect(facade.guards.filter((g) => g.balustrade !== undefined)).toEqual([])
    expect([parapet.bottom, parapet.top]).toEqual([2.7, 4.05])
    expect(slabs(facade.faces).filter((f) => f.depth === 0).map(box)).toEqual([[-0.3, 4.3, 2.7, 2.95]])
  })
})
