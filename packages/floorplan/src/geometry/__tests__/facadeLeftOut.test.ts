/**
 * VEW-95: what an elevation leaves out: the stated parts it does not draw are listed, and a plan
 * that states none lists none.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '../../types/floorplan'
import { planFacade } from '../facade'
import { facadeLeftOut } from '../facadeLeftOut'

const wall = (id: string, start: [number, number], end: [number, number], floor: string, extra: Record<string, unknown> = {}) => ({ id, start, end, thickness: 0.3, height: 2.7, floor, ...extra })

function house(extra: Record<string, unknown> = {}, floors: Record<string, unknown>[] = [{ id: 'ground', name: 'Ground floor', level: 0 }]): FloorPlan {
  return parseFloorPlan({
    version: '1',
    floors,
    walls: [
      wall('s', [0, 0], [8, 0], 'ground', { wallType: 'brick' }),
      wall('e', [8, 0], [8, 6], 'ground'),
      wall('n', [8, 6], [0, 6], 'ground'),
      wall('w', [0, 6], [0, 0], 'ground'),
    ],
    rooms: [{ id: 'r', name: 'Living', use: 'living', boundary: ['s', 'e', 'n', 'w'], floor: 'ground' }],
    openings: [{ id: 'front', wall: 's', type: 'door', offset: 3.5, width: 1, height: 2.1, hinge: 'start', swing: 'left', doorType: 'oak' }],
    types: { walls: [{ id: 'brick', name: 'Brick', material: 'Brick' }], doors: [{ id: 'oak', name: 'Oak door', material: 'Oak' }] },
    ...extra,
  })
}

describe('what an elevation leaves out', () => {
  it('lists the materials a side states and the elevation does not draw: a door\'s, not a wall\'s it draws (SHT-35)', () => {
    const plan = house()
    const found = facadeLeftOut(plan, planFacade(plan, 'south'))
    expect(found.map((f) => f.kind)).toEqual(['material'])
    expect(found[0]!.ids).toEqual(['front'])
    expect(found[0]!.words).toContain('"Oak"')
    expect(found[0]!.words).not.toContain('Brick')
    expect(found[0]!.words).toContain('the elevation draws no material for them')
  })

  it('still lists a glass wall\'s material, which the elevation does not draw as a material (SHT-35)', () => {
    const plan = house({ types: { walls: [{ id: 'brick', name: 'Glazing', material: 'Glass' }] }, openings: [] })
    const found = facadeLeftOut(plan, planFacade(plan, 'south'))
    expect(found.map((f) => f.kind)).toEqual(['material'])
    expect(found[0]!.ids).toEqual(['s'])
  })

  it('lists the site\'s things and the shapes round the plan, and no dormer, which it draws', () => {
    const plan = house({
      floors: [{ id: 'ground', name: 'Ground floor', level: 0, roof: { shape: 'gable', eaves: 2.7, pitch: 30, dormers: [{ id: 'd1', shape: 'box', at: [4, 1], width: 1.5, height: 2.4 }] } }],
      site: { things: [{ id: 'oak-tree', kind: 'tree', at: [12, 3] }] },
      context: [{ id: 'next-door', name: 'Next door', points: [[10, 0], [16, 0], [16, 6], [10, 6]], height: 6 }],
    })
    const found = facadeLeftOut(plan, planFacade(plan, 'north'))
    // SHT-63: a dormer is drawn now, so it is not listed.
    expect(found.map((f) => f.kind)).toEqual(['site', 'context'])
    expect(found.find((f) => f.kind === 'site')!.ids).toEqual(['oak-tree'])
    expect(found.find((f) => f.kind === 'context')!.ids).toEqual(['next-door'])
  })

  it('lists a floor below the ground only when the elevation draws no part of it (SHT-49: a drawn one is dashed)', () => {
    const plan = house({ walls: [wall('cs', [0, 0], [8, 0], 'cellar'), wall('ce', [8, 0], [8, 6], 'cellar'), wall('cn', [8, 6], [0, 6], 'cellar'), wall('cw', [0, 6], [0, 0], 'cellar'), wall('s', [0, 0], [8, 0], 'ground'), wall('e', [8, 0], [8, 6], 'ground'), wall('n', [8, 6], [0, 6], 'ground'), wall('w', [0, 6], [0, 0], 'ground')], rooms: [{ id: 'r', name: 'Living', use: 'living', boundary: ['s', 'e', 'n', 'w'], floor: 'ground' }, { id: 'c', name: 'Cellar', use: 'storage', boundary: ['cs', 'ce', 'cn', 'cw'], floor: 'cellar' }], openings: [], types: undefined }, [{ id: 'cellar', name: 'Cellar', level: -1 }, { id: 'ground', name: 'Ground floor', level: 0 }])
    const facade = planFacade(plan, 'south')
    expect(facade.below!.faces.some((f) => f.floor === 'cellar')).toBe(true)
    expect(facadeLeftOut(plan, facade)).toEqual([])
    const bare = { ...facade, below: undefined }
    const found = facadeLeftOut(plan, bare)
    expect(found.map((f) => f.kind)).toEqual(['below-ground'])
    expect(found[0]!.ids).toEqual(['cellar'])
    expect(found[0]!.words).toContain('Cellar')
  })

  it('lists nothing for a plan that states none of them, and changes nothing', () => {
    const plan = house({ types: undefined, openings: [] })
    const before = JSON.stringify(plan)
    expect(facadeLeftOut(plan, planFacade(plan, 'south'))).toEqual([])
    expect(JSON.stringify(plan)).toBe(before)
  })
})
