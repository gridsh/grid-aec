/**
 * SHT-71: a roof whose eaves overhang the wall stands in front of the wall's top: the facade draws
 * its plane after the wall, so no wall line shows above the eaves line.
 */
import { describe, expect, it } from 'vitest'
import polygonClipping, { type Polygon } from 'polygon-clipping'
import { parseFloorPlan, type FloorPlan } from '../../types/floorplan'
import { planFacade, type FacadeFace } from '../facade'

const wall = (id: string, start: [number, number], end: [number, number]) => ({ id, start, end, thickness: 0.3, height: 2.7, floor: 'ground' })

/** A gable house 10 m wide along its south front, 8 m deep, its eaves 0.90 m past every wall. */
function gableHouse(): FloorPlan {
  return parseFloorPlan({
    version: '1',
    floors: [{ id: 'ground', name: 'Ground', level: 0, height: 2.7, roof: { shape: 'gable', eaves: 2.7, pitch: 35, ridgeRuns: 'east-west', overhang: 0.9 } }],
    walls: [wall('s', [0, 0], [10, 0]), wall('e', [10, 0], [10, 8]), wall('n', [10, 8], [0, 8]), wall('w', [0, 8], [0, 0])],
    rooms: [{ id: 'r', name: 'Living', boundary: ['s', 'e', 'n', 'w'], floor: 'ground' }],
    openings: [],
  })
}

const ring = (face: FacadeFace): Polygon => [[...face.outline.map(([u, z]): [number, number] => [u, z]), [face.outline[0]![0], face.outline[0]![1]]]]

describe('a gable house with wide eaves in elevation (SHT-71)', () => {
  it('draws the eaves over the wall top, 0.90 m past each wall end, and no wall line above the eaves', () => {
    const facade = planFacade(gableHouse(), 'south')
    const wallAt = facade.faces.findIndex((f) => f.kind === 'wall' && f.wall === 's')
    const planeAt = facade.faces.findIndex((f) => f.kind === 'roof-plane')
    const eavesAt = facade.faces.findIndex((f) => f.kind === 'roof' && f.edge === 'eaves')
    expect(wallAt).toBeGreaterThanOrEqual(0)
    expect(planeAt).toBeGreaterThan(wallAt)
    expect(eavesAt).toBeGreaterThan(wallAt)
    const front = facade.faces[wallAt]!
    const eaves = facade.faces[eavesAt]!
    // The wall's outside face runs from -0.15 to 10.15; the eaves 0.90 m past each end.
    expect(front.u0).toBeCloseTo(-0.15, 6)
    expect(front.u1).toBeCloseTo(10.15, 6)
    expect(eaves.u0).toBeCloseTo(front.u0 - 0.9, 6)
    expect(eaves.u1).toBeCloseTo(front.u1 + 0.9, 6)
    // The plane's lowest edge is the eaves line, named so.
    expect(facade.faces[planeAt]!.roofLines.some((line) => line.kind === 'eaves' && Math.min(line.from[0], line.to[0]) <= eaves.u0 + 1e-6)).toBe(true)
    // What is left of the wall once everything drawn after it is drawn stands no higher than the eaves line.
    const over = facade.faces.slice(wallAt + 1).filter((f) => f.outline.length >= 3).map(ring)
    const left = polygonClipping.difference(ring(front), ...over)
    const highest = Math.max(...left.flatMap((polygon) => polygon.flatMap((r) => r.map(([, z]) => z))))
    expect(highest).toBeLessThanOrEqual(eaves.top + 1e-6)
    expect(highest).toBeLessThan(front.top)
  })

  it('keeps the gable end whole under its verges, 0.90 m past each corner', () => {
    const facade = planFacade(gableHouse(), 'east')
    const gable = facade.faces.find((f) => f.kind === 'wall' && f.wall === 'e')!
    const verges = facade.faces.filter((f) => f.kind === 'roof' && f.edge === 'verge')
    expect(verges).toHaveLength(2)
    expect(Math.min(...verges.map((f) => f.u0))).toBeCloseTo(gable.u0 - 0.9, 6)
    expect(Math.max(...verges.map((f) => f.u1))).toBeCloseTo(gable.u1 + 0.9, 6)
  })
})
