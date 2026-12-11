/**
 * FIX-6: glass meets a solid wall at a corner as a square T. The solid wall carries on to the
 * outside corner, its end cut square, and the glass stops at the solid wall's inside face. Two
 * solid walls, and two glass walls, are still mitred. The figures are worked out by hand from the
 * walls' centre lines and thicknesses.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '../../types/floorplan'
import { wallJoints } from '../joints'
import { wallPolygon, SQUARE_ENDS, type WallEnds } from '../wall'
import { buildFloorPlan } from '../floorplan'
import { buildScene } from '../scene3d'
import { paneSheet } from '../glassScene'
import { planFacade } from '../facade'
import { inRing, ringOf } from '../polygons'

const round = (v: number): number => Number(v.toFixed(6)) + 0
const box = (points: readonly { readonly x: number; readonly y: number }[]): [number, number, number, number] => [
  round(Math.min(...points.map((p) => p.x))),
  round(Math.min(...points.map((p) => p.y))),
  round(Math.max(...points.map((p) => p.x))),
  round(Math.max(...points.map((p) => p.y))),
]

/**
 * A cabin 6.60 × 13.00 outside, of 0.30 m walls on the centre lines x 0.15 to 6.45 and y 0.15 to
 * 12.85, its south gable from corner to corner on those lines; `glass` names the glazed walls.
 */
function cabin(glass: readonly string[]): FloorPlan {
  const wall = (id: string, start: [number, number], end: [number, number]) => ({ id, start, end, thickness: 0.3, height: 2.7, ...(glass.includes(id) && { wallType: 'glass' }) })
  return parseFloorPlan({
    version: '1',
    units: 'm',
    types: { walls: [{ id: 'glass', name: 'Glass gable', glazed: true }] },
    walls: [wall('south', [0.15, 0.15], [6.45, 0.15]), wall('east', [6.45, 0.15], [6.45, 12.85]), wall('north', [6.45, 12.85], [0.15, 12.85]), wall('west', [0.15, 12.85], [0.15, 0.15])],
    rooms: [{ id: 'cabin', name: 'Cabin', boundary: ['south', 'east', 'north', 'west'] }],
    openings: [{ id: 'door', wall: 'north', type: 'door', offset: 2, width: 0.9, sill: 0, height: 2.1 }],
  })
}

const ends = (reach: WallEnds | undefined): number[] => (reach === undefined ? [] : [reach.start.left, reach.start.right, reach.end.left, reach.end.right].map(round))

const outline = (plan: FloorPlan, id: string) => {
  const joints = wallJoints(plan.walls, plan)
  return wallPolygon(plan.walls.find((w) => w.id === id)!, joints.get(id) ?? SQUARE_ENDS)
}

describe('glass meeting a solid wall at a corner', () => {
  it('carries the side wall on to the outside corner, its end square along y = 0', () => {
    const plan = cabin(['south'])
    const east = outline(plan, 'east')
    expect(box(east)).toEqual([6.3, 0, 6.6, 13])
    // Both corners of its south end lie on y = 0: (6.30, 0) and (6.60, 0).
    expect(east.filter((p) => Math.abs(p.y) < 1e-9).map((p) => round(p.x)).sort()).toEqual([6.3, 6.6])
    const west = outline(plan, 'west')
    expect(box(west)).toEqual([0, 0, 0.3, 13])
    expect(west.filter((p) => Math.abs(p.y) < 1e-9).map((p) => round(p.x)).sort()).toEqual([0, 0.3])
  })

  it('stops the glass square at the side walls\' inside faces, x 0.30 to 6.30, y 0 to 0.30', () => {
    const plan = cabin(['south'])
    const south = outline(plan, 'south')
    expect(box(south)).toEqual([0.3, 0, 6.3, 0.3])
    expect(south.map((p) => [round(p.x), round(p.y)]).sort()).toEqual([[0.3, 0], [0.3, 0.3], [6.3, 0], [6.3, 0.3]])
    // No point of the glass lies inside a side wall.
    for (const id of ['east', 'west']) {
      const ring = ringOf(outline(plan, id))
      expect(south.some((p) => inRing(p, ring) && !onEdge(p, ring))).toBe(false)
    }
  })

  it('draws the glass line along the gable\'s middle from (0.30, 0.15) to (6.30, 0.15)', () => {
    const drawing = buildFloorPlan(cabin(['south']))
    const south = drawing.walls.find((w) => w.id === 'south')!
    expect(south.glass?.map((line) => line.map((p) => [round(p.x), round(p.y)]))).toEqual([[[0.3, 0.15], [6.3, 0.15]]])
    // The wall's slices are the glass from face to face too.
    expect(box(south.slices.flat())).toEqual([0.3, 0, 6.3, 0.3])
  })

  it('ends the 3D glass panes of the gable at x 0.30 and 6.30', () => {
    const scene = buildScene(cabin(['south']))
    const glass = scene.glassWalls!.find((g) => g.id === 'south')!
    const xs = glass.panes.flatMap((pane) => paneSheet(pane).outline.map((p) => p.x))
    expect(round(Math.min(...xs))).toBe(0.3)
    expect(round(Math.max(...xs))).toBe(6.3)
    // Every member stands within the glass, between the side walls' faces.
    const members = glass.members.flatMap((m) => m.solid.flat().map((p) => p.x))
    expect(members.every((x) => x >= 0.3 - 1e-9 && x <= 6.3 + 1e-9)).toBe(true)
  })

  it('shows the side walls\' ends 0.30 m wide at each corner of the south elevation, and glass between', () => {
    const facade = planFacade(cabin(['south']), 'south')
    const walls = facade.faces.filter((f) => f.kind === 'wall' && f.tier === 0).map((f) => [f.wall, round(f.u0), round(f.u1), f.curtain !== undefined])
    expect(walls).toEqual([
      ['west', 0, 0.3, false],
      ['south', 0.3, 6.3, true],
      ['east', 6.3, 6.6, false],
    ])
  })

  it('keeps the mitre for two solid walls at an L', () => {
    const plan = cabin([])
    const joints = wallJoints(plan.walls, plan)
    // The mitre: each face runs to the crossing on its side, the outside one 0.15 m past the
    // corner of the centre lines, the inside one 0.15 m short of it.
    expect(ends(joints.get('south'))).toEqual([-0.15, 0.15, -0.15, 0.15])
    expect(box(outline(plan, 'south'))).toEqual([0, 0, 6.6, 0.3])
    // The same as with no types given.
    expect(wallJoints(plan.walls)).toEqual(joints)
  })

  it('keeps the mitre for two glass walls', () => {
    // South and east glass: the gable's east end is mitred to the glass side wall; its west end,
    // at the solid west wall, stops square 0.15 m short of the centre lines' corner.
    const plan = cabin(['south', 'east'])
    expect(ends(wallJoints(plan.walls, plan).get('south'))).toEqual([-0.15, -0.15, -0.15, 0.15])
  })
})

function onEdge(p: { x: number; y: number }, ring: readonly (readonly [number, number])[]): boolean {
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[j]!
    const [bx, by] = ring[i]!
    const cross = (bx - ax) * (p.y - ay) - (by - ay) * (p.x - ax)
    const within = Math.min(ax, bx) - 1e-9 <= p.x && p.x <= Math.max(ax, bx) + 1e-9 && Math.min(ay, by) - 1e-9 <= p.y && p.y <= Math.max(ay, by) + 1e-9
    if (Math.abs(cross) < 1e-9 && within) return true
  }
  return false
}
