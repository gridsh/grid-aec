/**
 * MOD-5: the beams of a building are laid out once for the whole plan, not again for each floor's
 * slice, so a tall building with a beam grid costs time in step with its storeys, not their square.
 */
import { describe, expect, it, vi } from 'vitest'

vi.mock('../beams', async (original) => {
  const real = await original<typeof import('../beams')>()
  return { ...real, planBeams: vi.fn(real.planBeams) }
})

import { parseFloorPlan } from '../../types/floorplan'
import { planBeams } from '../beams'
import { planFloors, planForFloor } from '../floors'
import { buildScene } from '../scene3d'

/** `count` storeys of 8 x 6 m with a grid whose lines carry beams. */
function tower(count: number): ReturnType<typeof parseFloorPlan> {
  const floors = Array.from({ length: count }, (_, i) => ({ id: `f${i}`, name: `Floor ${i}`, level: i, height: 3 }))
  const walls = floors.flatMap((f) => [
    { id: `s${f.id}`, start: [0, 0], end: [8, 0], thickness: 0.3, height: 3, floor: f.id },
    { id: `e${f.id}`, start: [8, 0], end: [8, 6], thickness: 0.3, height: 3, floor: f.id },
    { id: `n${f.id}`, start: [8, 6], end: [0, 6], thickness: 0.3, height: 3, floor: f.id },
    { id: `w${f.id}`, start: [0, 6], end: [0, 0], thickness: 0.3, height: 3, floor: f.id }
  ])
  const rooms = floors.map((f) => ({ id: `r${f.id}`, name: 'Room', boundary: [`s${f.id}`, `e${f.id}`, `n${f.id}`, `w${f.id}`], floor: f.id }))
  return parseFloorPlan({
    floors,
    walls,
    rooms,
    openings: [],
    grids: [{ id: 'g', origin: [0, 0], x: { spacing: [4, 4], beam: { depth: 0.4 } }, y: { spacing: [6] } }]
  })
}

describe('the beams of a tall building', () => {
  it('are laid out once for the whole plan, whatever the number of storeys', () => {
    const plan = tower(12)
    vi.mocked(planBeams).mockClear()
    let drawn = 0
    for (const floor of planFloors(plan)) drawn += (buildScene(planForFloor(plan, floor.id)).fittings ?? []).length
    // Every storey has its beam across it, and none was lost in the sharing.
    expect(drawn).toBeGreaterThanOrEqual(12)
    expect(vi.mocked(planBeams)).toHaveBeenCalledTimes(1)
  })

  it('are laid out again for a plan that changed', () => {
    const plan = tower(3)
    vi.mocked(planBeams).mockClear()
    buildScene(planForFloor(plan, 'f0'))
    buildScene(planForFloor(tower(3), 'f0'))
    expect(vi.mocked(planBeams)).toHaveBeenCalledTimes(2)
  })
})
