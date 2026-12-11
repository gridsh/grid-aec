/**
 * VEW-106: every door leaf in a building's GLB is a node on the point it moves about, and its
 * extras say how it moves. Before, a swinging leaf said only which way it opened, and a sliding
 * door's leaves were one mesh in the floor's frame, so an agent worked hinges and tracks out from
 * the meshes' bounds.
 */
import { describe, expect, it } from 'vitest'
import type { FloorPlan, Opening } from '../../../types/floorplan'
import { exportPlan } from '../../../export/planExport'
import { parseGlb, readMeshes, type Glb, type ReadMesh } from './glb-reader'
import { limit } from '../../tolerances'

const ids = { projectName: 'Two rooms' }

/** Two rooms side by side, the kitchen west of the partition at x 4 that runs north, the hall east; one door in the partition. */
function twoRooms(door: Partial<Opening>): FloorPlan {
  return {
    version: '1',
    units: 'm',
    walls: [
      { id: 'w1', start: [0, 0], end: [8, 0], thickness: 0.2, height: 2.5, kind: 'exterior' },
      { id: 'w2', start: [8, 0], end: [8, 4], thickness: 0.2, height: 2.5, kind: 'exterior' },
      { id: 'w3', start: [8, 4], end: [0, 4], thickness: 0.2, height: 2.5, kind: 'exterior' },
      { id: 'w4', start: [0, 4], end: [0, 0], thickness: 0.2, height: 2.5, kind: 'exterior' },
      { id: 'w5', start: [4, 0], end: [4, 4], thickness: 0.15, height: 2.5, kind: 'partition' }
    ],
    rooms: [
      { id: 'kitchen', name: 'Kitchen', boundary: ['w1', 'w5', 'w3', 'w4'], use: 'kitchen' },
      { id: 'hall', name: 'Hall', boundary: ['w1', 'w2', 'w3', 'w5'], use: 'hall' }
    ],
    openings: [{ id: 'd1', wall: 'w5', type: 'door', offset: 1, width: 0.9, sill: 0, height: 2.1, hinge: 'start', swing: 'left', ...door } as Opening]
  } as FloorPlan
}

type Node = { name?: string; mesh?: number; translation?: number[]; rotation?: number[]; extras?: Record<string, unknown> }
const nodes = (glb: Glb): Node[] => glb.json.nodes as Node[]
const leavesOf = (glb: Glb): Node[] => nodes(glb).filter((n) => n.name?.startsWith('leaf_d1') === true)
const glbOf = (plan: FloorPlan, doors?: 'closed' | 'open'): Glb =>
  parseGlb(exportPlan(plan, 'glb', { ...ids, ...(doors === undefined ? {} : { doors }) }).data as Uint8Array)
const meshOf = (glb: Glb, name: string): ReadMesh => readMeshes(glb).find((m) => m.name === name)!
/** A mesh's extent along the plan's y (glTF's -z). */
const ys = (mesh: ReadMesh): [number, number] => {
  const all = mesh.points.map((p) => -p.z)
  return [Math.min(...all), Math.max(...all)]
}
/** A node's place on the plan: glTF (x, up, -y) back to (x, y, up). */
const onPlan = (node: Node): number[] => [node.translation![0]!, -node.translation![2]!, node.translation![1]!]

describe('VEW-106: a swinging leaf says where its hinge is and how it turns', () => {
  it('gives a single leaf its hinge on the plan, its axis, the room it opens into and its angles', () => {
    const glb = glbOf(twoRooms({}))
    const [leaf, ...more] = leavesOf(glb)
    expect(more).toHaveLength(0)
    expect(leaf!.extras).toMatchObject({ gridMotion: 'swings', gridLeaf: 1, gridLeaves: 1, gridAxis: [0, 1, 0], gridOpensInto: ['kitchen'], gridAngle: 0, gridOpenAngle: limit('doorOpenAngle') })
    // The hinge it states is the point its node stands on.
    const hinge = leaf!.extras!['gridHinge'] as number[]
    for (const [k, v] of onPlan(leaf!).entries()) expect(hinge[k]).toBeCloseTo(v, 6)
    expect(hinge[1]).toBeGreaterThan(1)
    expect(hinge[1]).toBeLessThan(1.1)
  })

  it('says the room on the other face for a door that swings right, and none for a door that does not say', () => {
    expect(leavesOf(glbOf(twoRooms({ swing: 'right' })))[0]!.extras!['gridOpensInto']).toEqual(['hall'])
    const plan = twoRooms({ swing: undefined })
    expect(leavesOf(glbOf(plan))[0]!.extras!['gridOpensInto']).toBeUndefined()
  })

  it('says the angle it stands at with doors open', () => {
    const leaf = leavesOf(glbOf(twoRooms({}), 'open'))[0]!
    expect(leaf.extras).toMatchObject({ gridAngle: limit('doorOpenAngle'), gridOpenAngle: limit('doorOpenAngle') })
    expect(leaf.rotation).toBeDefined()
  })

  it('writes a pair as two leaves, each on its own hinge at its own jamb, turning opposite ways into the same room', () => {
    const glb = glbOf(twoRooms({ kind: 'double', width: 1.6 }))
    const leaves = leavesOf(glb)
    expect(leaves.map((n) => n.name)).toEqual(['leaf_d1', 'leaf_d1_2'])
    expect(leaves.map((n) => [n.extras!['gridLeaf'], n.extras!['gridLeaves']])).toEqual([[1, 2], [2, 2]])
    const hinges = leaves.map((n) => onPlan(n)[1]!).sort((a, b) => a - b)
    expect(hinges[0]).toBeLessThan(1.1)
    expect(hinges[1]).toBeGreaterThan(2.5)
    expect(leaves[0]!.extras!['gridOpens']).toBe(-(leaves[1]!.extras!['gridOpens'] as number))
    for (const leaf of leaves) expect(leaf.extras!['gridOpensInto']).toEqual(['kitchen'])
    // Each leaf's points, put back by its node, stay where the door is.
    for (const leaf of leaves) {
      const [lo, hi] = ys(meshOf(glb, leaf.name!))
      expect(lo).toBeGreaterThan(1 - 1e-6)
      expect(hi).toBeLessThan(2.6 + 1e-6)
    }
  })
})

describe('VEW-106: a sliding leaf is a node at its foot, saying the way it slides and how far', () => {
  const sliding = twoRooms({ kind: 'sliding', offset: 1, width: 2, hinge: undefined, swing: undefined })

  it('writes a sliding pair as two leaves, each sliding toward the other until it lies over it', () => {
    const glb = glbOf(sliding)
    const leaves = leavesOf(glb)
    expect(leaves.map((n) => n.name)).toEqual(['leaf_d1', 'leaf_d1_2'])
    const [a, b] = leaves.map((n) => ys(meshOf(glb, n.name!)))
    // The first leaf is the one nearer the wall's start (south), and slides north, plan +y, glTF -z.
    expect((a![0] + a![1]) / 2).toBeLessThan((b![0] + b![1]) / 2)
    expect(leaves[0]!.extras).toMatchObject({ gridMotion: 'slides', gridLeaf: 1, gridLeaves: 2, gridSlideAxis: [0, 0, -1], gridSlid: 0 })
    expect(leaves[1]!.extras).toMatchObject({ gridMotion: 'slides', gridLeaf: 2, gridLeaves: 2, gridSlideAxis: [0, 0, 1], gridSlid: 0 })
    const between = (b![0] + b![1]) / 2 - (a![0] + a![1]) / 2
    for (const leaf of leaves) expect(leaf.extras!['gridTravel']).toBeCloseTo(between, 6)
    // Each node stands at its leaf's foot, the middle of its footprint on the floor.
    for (const [k, leaf] of leaves.entries()) {
      const [lo, hi] = [a, b][k]!
      expect(onPlan(leaf)[1]).toBeCloseTo((lo + hi) / 2, 5)
      // Each runs on its own track, either side of the wall's axis, inside its thickness.
      expect(Math.abs(onPlan(leaf)[0]! - 4)).toBeGreaterThan(0)
      expect(Math.abs(onPlan(leaf)[0]! - 4)).toBeLessThan(0.075)
      expect(onPlan(leaf)[2]).toBe(0)
    }
    expect(leaves[0]!.rotation).toBeUndefined()
  })

  it('slides the leaf away from the end the door opens toward over the other with doors open', () => {
    const closed = glbOf(sliding)
    const open = glbOf(sliding, 'open')
    const travel = leavesOf(closed)[0]!.extras!['gridTravel'] as number
    // Opening toward the start (unstated): the second leaf slides south over the first.
    const [first, second] = leavesOf(open)
    expect(first!.extras!['gridSlid']).toBe(0)
    expect(second!.extras!['gridSlid']).toBeCloseTo(travel, 9)
    const shut = ys(meshOf(closed, 'leaf_d1_2'))
    const slid = ys(meshOf(open, 'leaf_d1_2'))
    expect(slid[0]).toBeCloseTo(shut[0] - travel, 5)
    expect(ys(meshOf(open, 'leaf_d1'))[0]).toBeCloseTo(ys(meshOf(closed, 'leaf_d1'))[0], 6)
    // It ends over the first leaf.
    expect((slid[0] + slid[1]) / 2).toBeCloseTo(ys(meshOf(closed, 'leaf_d1')).reduce((s, v) => s + v / 2, 0), 5)
    // Toward the end: the first leaf slides north instead.
    const towardEnd = leavesOf(glbOf(twoRooms({ kind: 'sliding', offset: 1, width: 2, hinge: 'end', swing: undefined }), 'open'))
    expect(towardEnd.map((n) => n.extras!['gridSlid'])).toEqual([travel, 0].map((v) => Math.round(v * 1e9) / 1e9))
  })

  it('slides a pocket door\'s leaf into its wall toward the end it opens toward, by its own length', () => {
    const pocket = twoRooms({ kind: 'pocket', offset: 1, width: 1, hinge: 'end', swing: undefined })
    const glb = glbOf(pocket)
    const [leaf, ...more] = leavesOf(glb)
    expect(more).toHaveLength(0)
    const [lo, hi] = ys(meshOf(glb, 'leaf_d1'))
    expect(leaf!.extras).toMatchObject({ gridMotion: 'slides', gridLeaf: 1, gridLeaves: 1, gridSlideAxis: [0, 0, -1], gridSlid: 0 })
    expect(leaf!.extras!['gridTravel']).toBeCloseTo(hi - lo, 5)
    const open = glbOf(pocket, 'open')
    const [slidLo] = ys(meshOf(open, 'leaf_d1'))
    expect(slidLo).toBeCloseTo(hi, 5)
    // At the start end it slides south.
    const atStart = leavesOf(glbOf(twoRooms({ kind: 'pocket', offset: 1, width: 1, hinge: 'start', swing: undefined })))[0]!
    expect(atStart.extras!['gridSlideAxis']).toEqual([0, 0, 1])
  })

  it('keeps a folding door\'s panels one mesh, as before', () => {
    const glb = glbOf(twoRooms({ kind: 'folding', width: 1.6 }))
    const leaves = leavesOf(glb)
    expect(leaves).toHaveLength(1)
    expect(leaves[0]!.translation).toBeUndefined()
    expect(leaves[0]!.extras).toMatchObject({ gridMotion: 'folds' })
  })
})
