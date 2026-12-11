/**
 * MOD-5: the glazing of a window that follows the roof, exact: glass the shape of its hole drawn in
 * by the frame's face, a mitred frame piece along each edge, no gap between them at any pitch.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan } from '../../types/floorplan'
import type { FloorPlan } from '../plan'
import { buildScene } from '../scene3d'
import { openingHead, openingShape } from '../roofOpenings'
import { convexPieces, glazingSolid, polygonSignedArea, roofGlazing, type GlazingPiece } from '../roofGlass'
import { limit } from '../tolerances'

type Raw = Record<string, unknown>

/** An 8 m by 6 m house, its ridge running east-west so its east and west walls are gables, a window to the roof in the east one. */
function gable(pitch: number, window: Raw = {}): FloorPlan {
  const wall = (id: string, start: number[], end: number[]): Raw => ({ id, start, end, thickness: 0.3, kind: 'exterior', height: 2.4 })
  return parseFloorPlan({
    floors: [{ id: 'ground', name: 'Ground', level: 0, roof: { shape: 'gable', eaves: 2.4, pitch, ridgeRuns: 'east-west' } }],
    walls: [wall('s', [0, 0], [8, 0]), wall('e', [8, 0], [8, 6]), wall('n', [8, 6], [0, 6]), wall('w', [0, 6], [0, 0])],
    rooms: [{ id: 'r', name: 'Room', boundary: ['s', 'e', 'n', 'w'], use: 'living' }],
    openings: [{ id: 'g', wall: 'e', type: 'window', offset: 0.6, width: 4.8, sill: 0.4, height: 3, toRoof: true, ...window }]
  })
}

function glazingOf(plan: FloorPlan): GlazingPiece[] {
  const opening = plan.openings.find((o) => o.id === 'g')!
  const wall = plan.walls.find((w) => w.id === opening.wall)!
  const head = openingHead(plan, opening, wall)!
  return roofGlazing(opening, wall, head)
}

const area = (p: GlazingPiece): number => Math.abs(polygonSignedArea(p.polygon))
const close = (a: { x: number; y: number }, b: { x: number; y: number }, within: number): boolean => Math.hypot(a.x - b.x, a.y - b.y) <= within

/** The nearest distance from a point to a segment. */
function toSegment(p: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }): number {
  const [dx, dy] = [b.x - a.x, b.y - a.y]
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)))
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}

describe('a window that follows the roof, drawn exactly', () => {
  for (const pitch of [15, 30, 45, 60]) {
    it(`fills its hole with glass and frame, no gap over 0.1 mm, on a gable at ${pitch} degrees`, () => {
      const plan = gable(pitch)
      const opening = plan.openings[0]!
      const wall = plan.walls.find((w) => w.id === 'e')!
      const hole = openingShape(opening, openingHead(plan, opening, wall)!)
      const pieces = glazingOf(plan)
      const frame = pieces.filter((p) => p.part === 'frame')
      const glass = pieces.filter((p) => p.part === 'glass')
      expect(glass.length).toBeGreaterThan(0)
      // Together they are the hole: no gap, no overlap, to a millionth of a square metre.
      const whole = Math.abs(polygonSignedArea(hole))
      expect([...frame, ...glass].reduce((sum, p) => sum + area(p), 0)).toBeCloseTo(whole, 6)
      // The frame's outer edge is the hole's own, point for point.
      const outer = frame.flatMap((p) => p.polygon.slice(0, 2))
      for (const corner of hole) expect(outer.some((p) => close(p, corner, 1e-9))).toBe(true)
      // Every corner of the glass lies on the frame's inner edge, within 0.1 mm of a frame piece's side.
      for (const piece of glass) {
        for (const corner of piece.polygon) {
          const gap = Math.min(...frame.flatMap((f) => f.polygon.map((a, i) => toSegment(corner, a, f.polygon[(i + 1) % f.polygon.length]!))))
          expect(gap).toBeLessThan(0.0001)
        }
      }
      // The frame's face is as wide as the plan's frame everywhere along an edge.
      const face = limit('frameFace')
      const sill = frame.find((p) => p.polygon.every((q) => q.y < opening.sill + face + 1e-9))!
      expect(Math.max(...sill.polygon.map((q) => q.y)) - opening.sill).toBeCloseTo(face, 9)
    })
  }

  it('cuts a mitre short and caps the corner at a sharp apex, still with no gap', () => {
    const plan = gable(75)
    const opening = plan.openings[0]!
    const wall = plan.walls.find((w) => w.id === 'e')!
    const hole = openingShape(opening, openingHead(plan, opening, wall)!)
    const pieces = glazingOf(plan)
    expect(pieces.filter((p) => p.part === 'frame' && p.polygon.length === 3)).toHaveLength(1)
    expect(pieces.reduce((sum, p) => sum + area(p), 0)).toBeCloseTo(Math.abs(polygonSignedArea(hole)), 6)
    // The glass stops short of the apex: its tip is the frame's, not a sliver of glass.
    const apex = hole.reduce((top, p) => (p.y > top.y ? p : top))
    const tip = Math.max(...pieces.filter((p) => p.part === 'glass').flatMap((p) => p.polygon.map((q) => q.y)))
    expect(apex.y - tip).toBeGreaterThan(limit('frameFace') * 3)
  })

  it('splits a hole that is not convex into convex pieces of glass', () => {
    const notch = [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 3 }, { x: 2, y: 1 }, { x: 0, y: 3 }]
    const parts = convexPieces(notch)
    expect(parts.length).toBeGreaterThan(1)
    expect(parts.reduce((sum, p) => sum + polygonSignedArea(p), 0)).toBeCloseTo(polygonSignedArea(notch), 9)
  })

  it('is in the scene besides the strips, which the drawings go on reading, as convex solids facing out', () => {
    const scene = buildScene(gable(30))
    const opening = scene.openings.find((o) => o.id === 'g')!
    expect(opening.parts.length).toBeGreaterThan(0)
    expect(opening.shaped!.some((s) => s.part === 'glass')).toBe(true)
    const glass = opening.shaped!.find((s) => s.part === 'glass')!
    // Each face is wound counter-clockwise seen from outside the solid: its normal points away from the solid's middle.
    const all = glass.solid.flat()
    const mid = { x: all.reduce((s, p) => s + p.x, 0) / all.length, y: all.reduce((s, p) => s + p.y, 0) / all.length, z: all.reduce((s, p) => s + p.z, 0) / all.length }
    for (const face of glass.solid) {
      const [p, q, r] = [face[0]!, face[1]!, face[2]!]
      const n = { x: (q.y - p.y) * (r.z - p.z) - (q.z - p.z) * (r.y - p.y), y: (q.z - p.z) * (r.x - p.x) - (q.x - p.x) * (r.z - p.z), z: (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x) }
      expect(n.x * (p.x - mid.x) + n.y * (p.y - mid.y) + n.z * (p.z - mid.z)).toBeGreaterThan(0)
    }
    // The glass stands in the wall's thickness, over the east wall's line.
    expect(Math.max(...all.map((p) => Math.abs(p.x - 8)))).toBeLessThanOrEqual(0.15)
  })

  it('leaves a window that does not follow the roof as it was, with nothing shaped', () => {
    const scene = buildScene(gable(30, { toRoof: undefined, height: 1.2 }))
    expect(scene.openings.find((o) => o.id === 'g')!.shaped).toBeUndefined()
  })

  it('draws no glazing for what is not a window', () => {
    const plan = gable(30)
    const wall = plan.walls.find((w) => w.id === 'e')!
    expect(roofGlazing({ ...plan.openings[0]!, type: 'door' }, wall, [])).toEqual([])
    expect(glazingSolid({ part: 'glass', polygon: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }], across: [-0.01, 0.01] }, (u, a, z) => ({ x: u, y: a, z }))).toHaveLength(5)
  })
})
