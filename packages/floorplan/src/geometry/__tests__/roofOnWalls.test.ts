/**
 * SHT-52: a roof of Grid's over walls lower than the height their floor states lies on the walls.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '../../types/floorplan'
import { planEnvelope } from '../envelope'
import { planSection } from '../section'
import { planFacade } from '../facade'

type Raw = Record<string, unknown>

const wall = (id: string, start: number[], end: number[], height: number, floor = 'ground'): Raw => ({ id, start, end, thickness: 0.2, kind: 'exterior', height, floor })

function kiosk(floors: Raw[], height = 3.0, extra: { walls?: Raw[]; rooms?: Raw[] } = {}): FloorPlan {
  return parseFloorPlan({
    floors,
    walls: [wall('s', [0, 0], [4, 0], height), wall('e', [4, 0], [4, 3], height), wall('n', [4, 3], [0, 3], height), wall('w', [0, 3], [0, 0], height), ...(extra.walls ?? [])],
    rooms: [{ id: 'r', name: 'Shop', boundary: ['s', 'e', 'n', 'w'], use: 'retail' }, ...(extra.rooms ?? [])]
  })
}

const roofBottom = (plan: FloorPlan, floor = 'ground'): number | undefined => planEnvelope(plan).floors.find((f) => f.floor === floor)?.roof?.bottom

describe('a roof on walls lower than the floor states (SHT-52)', () => {
  it('lies on the walls, not above them', () => {
    const plan = kiosk([{ id: 'ground', name: 'Kiosk', level: 0, height: 3.5 }])
    expect(roofBottom(plan)).toBeCloseTo(3.0, 9)
  })

  it('is drawn on the walls in a section and an elevation', () => {
    const plan = kiosk([{ id: 'ground', name: 'Kiosk', level: 0, height: 3.5 }])
    const section = planSection(plan, { from: { x: 2, y: -2 }, to: { x: 2, y: 5 }, toward: 'right' })
    const roof = section.parts.filter((p) => p.kind === 'roof').flatMap((p) => p.rings.flat().map((q) => q.y))
    expect(Math.min(...roof)).toBeCloseTo(3.0, 9)
    const faces = planFacade(plan, 'south').faces
    expect(Math.max(...faces.filter((f) => f.kind === 'wall').map((f) => f.top))).toBeCloseTo(3.0, 9)
    expect(Math.min(...faces.filter((f) => f.kind === 'roof').map((f) => f.bottom))).toBeCloseTo(3.0, 9)
  })

  it('keeps the stated height where the walls reach it, where the floor states none and where a roof is stated', () => {
    expect(roofBottom(kiosk([{ id: 'ground', name: 'Kiosk', level: 0, height: 3.5 }], 3.5))).toBeCloseTo(3.5, 9)
    expect(roofBottom(kiosk([{ id: 'ground', name: 'Kiosk', level: 0 }]))).toBeCloseTo(3.0, 9)
    const stated = kiosk([{ id: 'ground', name: 'Kiosk', level: 0, height: 3.5, roof: { shape: 'flat', eaves: 3.5 } }])
    expect(roofBottom(stated)).toBeCloseTo(3.5, 9)
  })

  it('keeps the stated height under a floor over it, and for walls lower than a storey', () => {
    const over = kiosk([{ id: 'ground', name: 'Kiosk', level: 0, height: 3.5 }, { id: 'up', name: 'Up', level: 1 }], 3.0, {
      walls: [wall('us', [0, 0], [4, 0], 3, 'up'), wall('ue', [4, 0], [4, 3], 3, 'up'), wall('un', [4, 3], [0, 3], 3, 'up'), wall('uw', [0, 3], [0, 0], 3, 'up')],
      rooms: [{ id: 'ur', name: 'Up room', floor: 'up', boundary: ['us', 'ue', 'un', 'uw'], use: 'office' }]
    })
    expect(roofBottom(over, 'ground')).toBeUndefined()
    expect(roofBottom(kiosk([{ id: 'ground', name: 'Low', level: 0, height: 3.5 }], 1.5))).toBeCloseTo(3.5, 9)
  })

  it('keeps the height a floor states when another floor shares its level', () => {
    const plan = kiosk([{ id: 'ground', name: 'Kiosk', level: 0, height: 3.5 }, { id: 'beside', name: 'Beside', level: 0 }])
    expect(roofBottom(plan)).toBeCloseTo(3.5, 9)
  })
})
