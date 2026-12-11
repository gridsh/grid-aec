/**
 * VEW-107: collider boxes in a GLB. Before, the file marked nothing solid and every closed leaf
 * stood in its hole, so a mesh collider on the whole model blocked every doorway.
 */
import { describe, expect, it } from 'vitest'
import type { FloorPlan } from '../../../types/floorplan'
import { exportPlan } from '../../../export/planExport'
import { parseGlb, type Glb } from './glb-reader'

const ids = { projectName: 'Two rooms' }

/** Two rooms side by side, a window in the long south wall and a door in the wall between them. */
function twoRooms(): FloorPlan {
  return {
    version: '1',
    units: 'm',
    walls: [
      { id: 'w1', start: [0, 0], end: [8, 0], thickness: 0.2, height: 2.5, kind: 'exterior' },
      { id: 'w2', start: [8, 0], end: [8, 3], thickness: 0.2, height: 2.5, kind: 'exterior' },
      { id: 'w3', start: [8, 3], end: [0, 3], thickness: 0.2, height: 2.5, kind: 'exterior' },
      { id: 'w4', start: [0, 3], end: [0, 0], thickness: 0.2, height: 2.5, kind: 'exterior' },
      { id: 'w5', start: [4, 0], end: [4, 3], thickness: 0.1, height: 2.5, kind: 'partition' }
    ],
    rooms: [
      { id: 'kitchen', name: 'Kitchen', boundary: ['w1', 'w5', 'w3', 'w4'], use: 'kitchen' },
      { id: 'hall', name: 'Hall', boundary: ['w1', 'w2', 'w3', 'w5'], use: 'hall' }
    ],
    openings: [
      { id: 'd1', wall: 'w5', type: 'door', offset: 1, width: 0.9, sill: 0, height: 2.1, hinge: 'start', swing: 'left' },
      { id: 'n1', wall: 'w1', type: 'window', offset: 1.5, width: 1.2, sill: 0.9, height: 1.2 }
    ],
    items: [{ id: 'bath', kind: 'bath', at: [2, 2], size: [1.7, 0.7], height: 0.55 }]
  } as FloorPlan
}

type Node = { name?: string; mesh?: number; children?: number[]; translation?: number[]; rotation?: number[]; scale?: number[]; extras?: Record<string, unknown> }
const glbOf = (plan: FloorPlan, more: Record<string, unknown> = {}): Glb => parseGlb(exportPlan(plan, 'glb', { ...ids, ...more }).data as Uint8Array)
const nodes = (glb: Glb): Node[] => glb.json.nodes as Node[]
const boxes = (glb: Glb, test: (extras: Record<string, unknown>) => boolean = () => true): Node[] =>
  nodes(glb).filter((n) => n.extras?.['gridCollider'] === 'box' && test(n.extras))
const ofWall = (id: string) => (e: Record<string, unknown>): boolean => e['gridKind'] === 'wall' && e['gridId'] === id

describe('collider boxes in a GLB (VEW-107)', () => {
  it('writes none unless asked', () => {
    const glb = glbOf(twoRooms())
    expect(boxes(glb)).toEqual([])
    expect(nodes(glb).some((n) => n.name?.startsWith('colliders_'))).toBe(false)
    expect(exportPlan(twoRooms(), 'glb', { ...ids, colliders: false }).data).toEqual(exportPlan(twoRooms(), 'glb', ids).data)
  })

  it('groups each floor\'s boxes under it, empty nodes with no mesh', () => {
    const glb = glbOf(twoRooms(), { colliders: true })
    const group = nodes(glb).find((n) => n.name?.startsWith('colliders_'))!
    expect(group.extras).toMatchObject({ gridKind: 'collider' })
    const children = group.children!.map((k) => nodes(glb)[k]!)
    expect(children.length).toBe(boxes(glb).length)
    expect(children.every((n) => n.mesh === undefined && n.name!.startsWith('collider_'))).toBe(true)
    const floor = nodes(glb).find((n) => n.extras?.['gridElevation'] !== undefined)!
    expect(floor.children).toContain(nodes(glb).indexOf(group))
  })

  it('splits a wall at a window into the stretches beside it, a sill under it and a head over it', () => {
    const glb = glbOf(twoRooms(), { colliders: true })
    const w1 = boxes(glb, ofWall('w1'))
    expect(w1.map((n) => n.extras!['gridPart']).sort()).toEqual(['head', 'sill', 'wall', 'wall'])
    const sill = w1.find((n) => n.extras!['gridPart'] === 'sill')!
    const head = w1.find((n) => n.extras!['gridPart'] === 'head')!
    expect(sill.scale![0]).toBeCloseTo(1.2, 6)
    expect(sill.scale![1]).toBeCloseTo(0.9, 6)
    expect(head.scale![1]).toBeCloseTo(0.4, 6)
    expect(sill.scale![2]).toBeCloseTo(0.2, 6)
    // The window's place along the wall is between the sill's ends; glTF is Y up, the plan's y is -Z.
    expect(sill.translation![1]).toBeCloseTo(0.45, 6)
    expect(head.translation![1]).toBeCloseTo(2.3, 6)
    expect(sill.translation![2]).toBeCloseTo(0, 6)
    expect(sill.rotation).toEqual([0, 0, 0, 1])
    // The stretches and the opening together run the whole wall, its corners closed.
    const length = w1.filter((n) => n.extras!['gridPart'] !== 'head').reduce((sum, n) => sum + n.scale![0]!, 0)
    expect(length).toBeGreaterThanOrEqual(8)
  })

  it('leaves a doorway open from the floor up to its head', () => {
    const glb = glbOf(twoRooms(), { colliders: true })
    const w5 = boxes(glb, ofWall('w5'))
    expect(w5.map((n) => n.extras!['gridPart']).sort()).toEqual(['head', 'wall', 'wall'])
    const head = w5.find((n) => n.extras!['gridPart'] === 'head')!
    const [from, to] = [head.extras!['gridFrom'] as number, head.extras!['gridTo'] as number]
    expect(to - from).toBeCloseTo(0.9, 6)
    expect(head.scale![1]).toBeCloseTo(0.4, 6)
    for (const wall of w5.filter((n) => n.extras!['gridPart'] === 'wall')) {
      const [a, b] = [wall.extras!['gridFrom'] as number, wall.extras!['gridTo'] as number]
      expect(b <= from + 1e-9 || a >= to - 1e-9).toBe(true)
    }
    // w5 runs north, so its boxes are turned a quarter about up.
    expect(head.rotation![1]).toBeCloseTo(Math.SQRT1_2, 6)
  })

  it('boxes each item, and each leaf of a door while the doors are closed', () => {
    const glb = glbOf(twoRooms(), { colliders: true })
    const bath = boxes(glb, (e) => e['gridKind'] === 'item')
    expect(bath.map((n) => n.extras!['gridId'])).toEqual(['bath'])
    expect([bath[0]!.scale![0], bath[0]!.scale![2]].sort()).toEqual([0.7, 1.7])
    expect(bath[0]!.scale![1]).toBeCloseTo(0.55, 6)
    expect(bath[0]!.translation![0]).toBeCloseTo(2, 6)
    expect(bath[0]!.translation![2]).toBeCloseTo(-2, 6)
    const leaves = boxes(glb, (e) => e['gridKind'] === 'door')
    expect(leaves.length).toBe(1)
    expect(leaves[0]!.extras).toMatchObject({ gridId: 'd1', gridPart: 'leaf' })
    expect(leaves[0]!.name).toBe('collider_d1')
    for (const doors of ['open', 'gaps', 'markers']) {
      expect(boxes(glbOf(twoRooms(), { colliders: true, doors }), (e) => e['gridKind'] === 'door')).toEqual([])
    }
  })

  it('boxes a wall\'s room pieces each on its own with walls rooms', () => {
    const glb = glbOf(twoRooms(), { colliders: true, walls: 'rooms' })
    const w1 = boxes(glb, ofWall('w1'))
    expect(new Set(w1.map((n) => n.name!.replace(/_\d+$/, ''))).size).toBe(2)
    for (const box of w1) {
      const [a, b] = [box.extras!['gridFrom'] as number, box.extras!['gridTo'] as number]
      expect(b <= 4 + 1e-9 || a >= 4 - 1e-9).toBe(true)
    }
  })
})
