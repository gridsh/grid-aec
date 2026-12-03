/**
 * SHT-59: terrace houses told apart in elevation: a party wall line up the facade and through
 * the roof where a separating wall meets the side on every floor, and an upstand where the top
 * floor states a parapet.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '../../types/floorplan'
import { planFacade } from '../facade'

type Kind = 'exterior' | 'separating'
const wall = (id: string, start: [number, number], end: [number, number], floor: string, kind: Kind = 'exterior') => ({ id, start, end, thickness: 0.3, height: 2.7, floor, kind })

/**
 * Three houses in a row, each 5 m wide and 8 m deep, on two floors, the first floor under a gable
 * roof whose ridge runs along the row. Separating walls at x = 5 and x = 10 on each floor
 * (`partyOn` says which floors have them).
 */
function terrace(options: { parapet?: number; partyOn?: readonly string[]; roof?: Record<string, unknown> | null } = {}): FloorPlan {
  const partyOn = options.partyOn ?? ['g', 'f']
  const walls: ReturnType<typeof wall>[] = []
  const rooms: { id: string; name: string; boundary: string[]; floor: string }[] = []
  for (const floor of ['g', 'f']) {
    for (let h = 0; h < 3; h++) {
      const [x0, x1] = [h * 5, h * 5 + 5]
      walls.push(wall(`${floor}s${h}`, [x0, 0], [x1, 0], floor), wall(`${floor}n${h}`, [x1, 8], [x0, 8], floor))
    }
    walls.push(wall(`${floor}w`, [0, 8], [0, 0], floor), wall(`${floor}e`, [15, 0], [15, 8], floor))
    const kind: Kind = partyOn.includes(floor) ? 'separating' : 'exterior'
    walls.push(wall(`${floor}p1`, [5, 0], [5, 8], floor, kind), wall(`${floor}p2`, [10, 0], [10, 8], floor, kind))
    rooms.push(
      { id: `${floor}r0`, name: 'Room', boundary: [`${floor}s0`, `${floor}p1`, `${floor}n0`, `${floor}w`], floor },
      { id: `${floor}r1`, name: 'Room', boundary: [`${floor}s1`, `${floor}p2`, `${floor}n1`, `${floor}p1`], floor },
      { id: `${floor}r2`, name: 'Room', boundary: [`${floor}s2`, `${floor}e`, `${floor}n2`, `${floor}p2`], floor }
    )
  }
  const roof = options.roof === undefined ? { shape: 'gable', eaves: 2.5, pitch: 35, ridgeRuns: 'east-west' } : options.roof
  return parseFloorPlan({
    version: '1',
    floors: [
      { id: 'g', name: 'Ground floor', level: 0 },
      { id: 'f', name: 'First floor', level: 1, ...(roof === null ? {} : { roof }), ...(options.parapet === undefined ? {} : { parapet: options.parapet }) },
    ],
    walls,
    rooms,
    openings: [],
  })
}

describe('party walls in elevation', () => {
  it('draws a line up the front and the back at each separating wall, none on the ends', () => {
    const plan = terrace()
    const south = planFacade(plan, 'south')
    expect(south.partyWalls?.map((p) => p.u)).toEqual([5, 10])
    expect(south.partyWalls?.[0]?.walls).toEqual(['gp1', 'fp1'])
    // Looking at the north side from the north, left to right runs from x = 15 to x = 0.
    expect(planFacade(plan, 'north').partyWalls?.map((p) => p.u)).toEqual([-10, -5])
    expect(planFacade(plan, 'east').partyWalls).toBeUndefined()
    expect(planFacade(plan, 'west').partyWalls).toBeUndefined()
  })

  it('runs each line from the foot of the ground floor through the roof to its ridge', () => {
    const south = planFacade(terrace(), 'south')
    const line = south.partyWalls![0]!
    const ridge = Math.max(...south.faces.filter((f) => f.kind === 'roof-plane').map((f) => f.top))
    expect(line.bottom).toBeCloseTo(Math.min(...south.faces.map((f) => f.bottom)), 6)
    expect(line.top).toBeCloseTo(ridge, 6)
    expect(line.top).toBeGreaterThan(Math.max(...south.faces.filter((f) => f.kind === 'wall').map((f) => f.bottom)) + 5)
    expect(line.u1 - line.u0).toBeCloseTo(0.3, 6)
    expect(line.upstand).toBeNull()
  })

  it('raises an upstand past the roof by the parapet the top floor states', () => {
    const plain = planFacade(terrace(), 'south')
    const south = planFacade(terrace({ parapet: 0.45 }), 'south')
    const line = south.partyWalls![0]!
    expect(line.upstand).toBeCloseTo(plain.partyWalls![0]!.top + 0.45, 6)
    const upstands = south.faces.filter((f) => f.kind === 'parapet' && f.wall === 'fp1')
    expect(upstands).toHaveLength(1)
    expect(upstands[0]!.top).toBeCloseTo(line.upstand!, 6)
    expect(south.extent!.top).toBeCloseTo(line.upstand!, 6)
    // The silhouette steps up at the upstand.
    const tops = south.outline.flatMap((ring) => ring.map(([, z]) => z))
    expect(Math.max(...tops)).toBeCloseTo(line.upstand!, 6)
    expect(south.marks.some((m) => m.kind === 'parapet')).toBe(true)
  })

  it('carries an upstand over a flat roof past its parapet too', () => {
    const south = planFacade(terrace({ parapet: 0.6, roof: null }), 'south')
    const line = south.partyWalls![0]!
    const roofTop = Math.max(...south.faces.filter((f) => f.kind === 'roof').map((f) => f.top))
    expect(line.upstand).toBeCloseTo(roofTop + 0.6, 6)
  })

  it('draws none for a plan with no separating wall', () => {
    expect(planFacade(terrace({ partyOn: [] }), 'south').partyWalls).toBeUndefined()
  })

  it('draws none where the separating wall stops short of the floors above it', () => {
    expect(planFacade(terrace({ partyOn: ['g'] }), 'south').partyWalls).toBeUndefined()
  })
})
