/**
 * SHT-30: a glazed wall is a curtain wall in elevation: its spacing, its members, its face.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '../../types/floorplan'
import { curtainGrid, curtainWallOf } from '../curtainWall'
import { planFacade } from '../facade'

const wall = (id: string, start: [number, number], end: [number, number], extra: Record<string, unknown> = {}) => ({ id, start, end, thickness: 0.3, height: 3, floor: 'ground', ...extra })

/** An 11 m by 6 m building: its south wall of the named type. */
function shop(southType: string, glass: Record<string, unknown> = {}): FloorPlan {
  return parseFloorPlan({
    version: '1',
    floors: [{ id: 'ground', name: 'Ground floor', level: 0 }],
    types: {
      walls: [
        { id: 'glass', name: 'Curtain wall', glazed: true, ...glass },
        { id: 'brick', name: 'Brick', material: 'Brick' },
      ],
    },
    walls: [
      wall('s', [0, 0], [11, 0], { wallType: southType }),
      wall('e', [11, 0], [11, 6]),
      wall('n', [11, 6], [0, 6]),
      wall('w', [0, 6], [0, 0]),
    ],
    rooms: [{ id: 'r', name: 'Shop', boundary: ['s', 'e', 'n', 'w'], floor: 'ground' }],
  })
}

describe('the spacing of a curtain wall', () => {
  it('is the type\'s own when it states one, else Grid\'s default', () => {
    const own = shop('glass', { mullionSpacing: 2, transomSpacing: 1 })
    expect(curtainWallOf(own, own.walls[0]!)).toEqual({ mullion: 2, transom: 1 })
    const plain = shop('glass')
    expect(curtainWallOf(plain, plain.walls[0]!)).toEqual({ mullion: 1.5, transom: 1.5 })
  })

  it('is none for a wall that is not glazed, and a glass material alone makes one', () => {
    const brick = shop('brick')
    expect(curtainWallOf(brick, brick.walls[0]!)).toBeNull()
    const byMaterial = shop('glass', { glazed: undefined, material: 'Clear glazing' })
    expect(curtainWallOf(byMaterial, byMaterial.walls[0]!)).not.toBeNull()
  })

  it('is refused when it is not a positive length', () => {
    expect(() => shop('glass', { mullionSpacing: 0 })).toThrow()
  })
})

describe('the members of a face', () => {
  const face = { u0: 0, u1: 11, bottom: 0, top: 3, outline: [[0, 0], [11, 0], [11, 3], [0, 3]] as const }

  it('stand at the spacing from the left edge and the bottom, never on an edge', () => {
    const grid = curtainGrid(face, { mullion: 2, transom: 1 })
    expect(grid.mullions.map((m) => m.at)).toEqual([2, 4, 6, 8, 10])
    expect(grid.mullions.every((m) => m.from === 0 && m.to === 3)).toBe(true)
    expect(grid.transoms.map((t) => t.at)).toEqual([1, 2])
    expect(grid.transoms.every((t) => t.from === 0 && t.to === 11)).toBe(true)
  })

  it('stop at the outline where the top is sloped', () => {
    const gable = { u0: 0, u1: 4, bottom: 0, top: 4, outline: [[0, 0], [4, 0], [4, 4], [2, 5], [0, 4]] as const }
    const grid = curtainGrid(gable, { mullion: 1, transom: 10 })
    expect(grid.mullions.map((m) => [m.at, m.to])).toEqual([[1, 4.5], [2, 5], [3, 4.5]])
  })
})

describe('the facade', () => {
  it('marks the face of a glazed wall with its spacing and no other', () => {
    const glass = planFacade(shop('glass', { mullionSpacing: 2 }), 'south')
    expect(glass.faces.find((f) => f.wall === 's')?.curtain).toEqual({ mullion: 2, transom: 1.5 })
    const brick = planFacade(shop('brick'), 'south')
    expect(brick.faces.find((f) => f.wall === 's')?.curtain).toBeUndefined()
  })
})
