/**
 * VEW-102: a GLB says what it holds in `asset.extras.gridContents`, and `readGlbContents` gives it
 * back from the file alone. The figures are checked against the file read by the tests' own reader.
 */
import { describe, expect, it } from 'vitest'
import type { FloorPlan } from '../../../types/floorplan'
import { exportPlan } from '../../../export/planExport'
import { readGlbContents, withContents, glbContents } from '../glbContents'
import { parseGlb, readMeshes } from './glb-reader'

const ids = { projectName: 'Two rooms' }

function twoRooms(more: Partial<FloorPlan> = {}): FloorPlan {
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
    ...more
  } as FloorPlan
}

const bytesOf = (plan: FloorPlan, options: Parameters<typeof exportPlan>[2] extends infer O ? Partial<O> : never = {}): Uint8Array =>
  exportPlan(plan, 'glb', { ...ids, ...options }).data as Uint8Array

describe('VEW-102: what a GLB holds', () => {
  const file = bytesOf(twoRooms())
  const contents = readGlbContents(file)!

  it('carries its contents in the asset extras, and reads them back', () => {
    expect(contents).not.toBeNull()
    expect(parseGlb(file).json.asset).toMatchObject({ extras: { gridContents: contents } })
  })

  it('says its own length in bytes, whatever the digits', () => {
    expect(contents.bytes).toBe(file.byteLength)
  })

  it('says its unit and up axis', () => {
    expect(contents).toMatchObject({ units: 'metres', upAxis: 'Y', north: null, origin: { x: 0, y: 0 } })
  })

  it('counts the nodes by kind', () => {
    const glb = parseGlb(file)
    const meshed = (glb.json.nodes as { mesh?: number; extras?: { gridKind?: string } }[]).filter((n) => n.mesh !== undefined)
    expect(contents.nodes.total).toBe(meshed.length)
    expect(contents.nodes.byKind['wall']).toBe(5)
    expect(contents.nodes.byKind['room']).toBe(2)
    expect(Object.values(contents.nodes.byKind).reduce((a, b) => a + b, 0)).toBe(contents.nodes.total)
  })

  it('gives the bounds the vertices of the file reach, within a millimetre', () => {
    const points = readMeshes(parseGlb(file)).flatMap((mesh) => mesh.points)
    const lo = [0, 1, 2].map((a) => Math.min(...points.map((p) => [p.x, p.y, p.z][a]!)))
    const hi = [0, 1, 2].map((a) => Math.max(...points.map((p) => [p.x, p.y, p.z][a]!)))
    for (const a of [0, 1, 2]) {
      expect(contents.bounds!.min[a]!).toBeCloseTo(lo[a]!, 2)
      expect(contents.bounds!.max[a]!).toBeCloseTo(hi[a]!, 2)
      expect(contents.bounds!.size[a]!).toBeCloseTo(hi[a]! - lo[a]!, 2)
    }
    // Eight metres east, a few above the floor (up is Y), three along z.
    expect(contents.bounds!.size[0]).toBeGreaterThan(8)
    expect(contents.bounds!.size[1]).toBeGreaterThan(2.4)
  })

  it('names the materials the file uses', () => {
    expect(contents.materials).toEqual((parseGlb(file).json.materials as { name: string }[]).map((m) => m.name))
    expect(contents.materials).toContain('wall')
  })

  it('says nothing was left out of a sound plan', () => {
    expect(contents.leftOut).toEqual({ count: 0, byKind: {} })
  })

  it('counts what it leaves out, by kind', () => {
    const plan = twoRooms({ walls: [...twoRooms().walls, { id: 'bad', start: [1, 1], end: [1, 1], thickness: 0.2, height: 2.5, kind: 'partition' }] as FloorPlan['walls'] })
    const held = readGlbContents(bytesOf(plan))!
    expect(held.leftOut.count).toBeGreaterThan(0)
    expect(held.leftOut.byKind['wall']).toBeGreaterThan(0)
  })

  it('is the same for the same plan', () => {
    expect(bytesOf(twoRooms())).toEqual(file)
  })

  it('gives a file with no mesh no bounds, and a file that is not a GLB no contents', () => {
    expect(glbContents({ asset: { version: '2.0' }, scenes: [{}] }).bounds).toBeNull()
    expect(readGlbContents(new Uint8Array(40))).toBeNull()
  })

  it('settles its length when the digits change', () => {
    const made = withContents({ asset: { version: '2.0' }, scenes: [{}] }, (doc) => JSON.stringify(doc).length) as { asset: { extras: { gridContents: { bytes: number } } } }
    expect(made.asset.extras.gridContents.bytes).toBe(JSON.stringify(made).length)
  })
})
