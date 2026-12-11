/**
 * SHT-35: the wall materials an elevation draws: the family a material's name is drawn as, the
 * faces each material covers, and the patterns cut to a face, out of its openings.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '../../types/floorplan'
import { planFacade } from '../facade'
import { bondLines, facadeFaceRings, facadeMaterials, materialFamily, stippleDots } from '../facadeMaterials'

const wall = (id: string, start: [number, number], end: [number, number], extra: Record<string, unknown> = {}) => ({ id, start, end, thickness: 0.3, height: 2.7, floor: 'ground', ...extra })

function house(types: Record<string, unknown> | null = { walls: [{ id: 'brick', name: 'Brick', material: 'Red facing brick' }, { id: 'render', name: 'Render', material: 'Lime render' }] }): FloorPlan {
  return parseFloorPlan({
    version: '1',
    floors: [{ id: 'ground', name: 'Ground floor', level: 0 }],
    walls: [
      wall('s', [0, 0], [8, 0], { wallType: 'brick' }),
      wall('e', [8, 0], [8, 6], { wallType: 'render' }),
      wall('n', [8, 6], [0, 6], { wallType: 'brick' }),
      wall('w', [0, 6], [0, 0]),
    ],
    rooms: [{ id: 'r', name: 'Living', use: 'living', boundary: ['s', 'e', 'n', 'w'], floor: 'ground' }],
    openings: [{ id: 'win', wall: 's', type: 'window', offset: 2, width: 1.2, height: 1.2, sill: 0.9 }],
    ...(types === null ? {} : { types }),
  })
}

/** Off the patterns' steps, so no line lies along its edge. */
const square = [{ x: 0.25, y: 0.25 }, { x: 4.25, y: 0.25 }, { x: 4.25, y: 3.25 }, { x: 0.25, y: 3.25 }]

describe('the wall materials on an elevation (SHT-35)', () => {
  it('reads the family a material is drawn as from its name, the finish seen first', () => {
    expect(materialFamily('Red facing brick')).toBe('brick')
    expect(materialFamily('Rendered brickwork')).toBe('render')
    expect(materialFamily('Concrete block')).toBe('block')
    expect(materialFamily('Portland limestone')).toBe('stone')
    expect(materialFamily('Stone cladding')).toBe('stone')
    expect(materialFamily('Larch weatherboarding')).toBe('cladding')
    expect(materialFamily('Precast concrete panel')).toBe('concrete')
    expect(materialFamily('Ladrillo visto')).toBe('brick')
    expect(materialFamily('Enfoscado')).toBe('render')
    expect(materialFamily('Hormigón visto')).toBe('concrete')
    expect(materialFamily('Rammed earth')).toBe('other')
  })

  it('gives each material the facade shows with the wall faces it covers, in the plan\'s order', () => {
    const plan = house()
    const facade = planFacade(plan, 'south')
    const found = facadeMaterials(plan, facade)
    expect(found.map((m) => [m.material, m.family, m.index])).toEqual([['Red facing brick', 'brick', 0]])
    expect(found[0]!.faces.map((i) => facade.faces[i]!.wall)).toEqual(['s'])
    const east = facadeMaterials(plan, planFacade(plan, 'east'))
    expect(east.map((m) => [m.material, m.family, m.index])).toEqual([['Lime render', 'render', 1]])
  })

  it('draws no material on a glass wall, nor on a plan whose types name none', () => {
    const glass = house({ walls: [{ id: 'brick', name: 'Curtain wall', material: 'Glass' }, { id: 'render', name: 'Render', material: 'Render' }] })
    // FIX-6: the rendered east wall carries on past the glass to the corner, so its end, 0.30 m
    // wide, is seen at the south elevation's east corner, and only it takes a material.
    const south = planFacade(glass, 'south')
    const found = facadeMaterials(glass, south)
    expect(found.map((m) => [m.material, m.faces.map((i) => [south.faces[i]!.wall, south.faces[i]!.u0, south.faces[i]!.u1])])).toEqual([['Render', [['e', 7.85, 8.15]]]])
    const plain = house(null)
    expect(facadeMaterials(plain, planFacade(plain, 'south'))).toEqual([])
  })

  it('cuts a face\'s openings out of it, as holes', () => {
    const plan = house()
    const facade = planFacade(plan, 'south')
    const face = facade.faces.find((f) => f.wall === 's')!
    const rings = facadeFaceRings(face)
    expect(rings).toHaveLength(2)
    const hole = rings[1]!
    const opening = face.openings[0]!
    expect(Math.min(...hole.map((p) => p.x))).toBeCloseTo(Math.max(opening.u0, face.u0))
    expect(Math.max(...hole.map((p) => p.y))).toBeCloseTo(Math.min(opening.top, face.top))
    // No course runs across the window.
    const middle = (opening.bottom + opening.top) / 2
    const lines = bondLines(rings, 0.1, 0.15)
    const across = lines.filter(([a, b]) => a.y === b.y && Math.abs(a.y - middle) < 0.1)
    expect(across.length).toBeGreaterThan(0)
    for (const [a, b] of across) expect(Math.min(a.x, b.x) >= opening.u1 - 1e-9 || Math.max(a.x, b.x) <= opening.u0 + 1e-9).toBe(true)
  })

  it('lays courses with their joints staggered course by course', () => {
    const lines = bondLines([square], 1, 1)
    const level = lines.filter(([a, b]) => a.y === b.y)
    expect(level.map(([a]) => a.y)).toEqual([1, 2, 3])
    const upright = lines.filter(([a, b]) => a.x === b.x)
    const jointsIn = (k: number) => upright.filter(([a, b]) => Math.min(a.y, b.y) >= k && Math.max(a.y, b.y) <= k + 1).map(([a]) => a.x).sort()
    expect(jointsIn(1)).toEqual([1, 3])
    expect(jointsIn(2)).toEqual([2, 4])
    expect(jointsIn(3)).toEqual([1, 3])
  })

  it('stipples a face in staggered rows, inside it', () => {
    const dots = stippleDots([square], 1)
    expect(dots.filter((p) => p.y === 1).map((p) => p.x)).toEqual([0.5, 1.5, 2.5, 3.5])
    expect(dots.filter((p) => p.y === 2).map((p) => p.x)).toEqual([1, 2, 3, 4])
    expect(dots.every((p) => p.x >= 0.25 && p.x <= 4.25 && p.y >= 0.25 && p.y <= 3.25)).toBe(true)
  })
})
