/**
 * MOD-3: a glass wall in 3D. Its panes sit on the wall's middle line as single sheets (and as
 * closed panes no thicker than their glass in the 3D files), its mullions and transoms take the
 * wall type's size, and a door in it leaves a hole.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '../../types/floorplan'
import { buildScene } from '../scene3d'
import { planForFloor } from '../floors'
import { glassWallBelow, paneSheet, sceneGlassWalls, type GlassMember, type SceneGlassWall } from '../glassScene'
import { paneMesh, glassMembersMesh } from '../export/mesh'
import { limit } from '../tolerances'

const wall = (id: string, start: [number, number], end: [number, number], extra: Record<string, unknown> = {}) => ({ id, start, end, thickness: 0.3, height: 3, floor: 'ground', ...extra })

/** An 11 m by 6 m building: its south wall a glass wall of the named type. */
function shop(glass: Record<string, unknown> = {}, extra: Record<string, unknown> = {}): FloorPlan {
  return parseFloorPlan({
    version: '1',
    floors: [{ id: 'ground', name: 'Ground floor', level: 0 }],
    types: { walls: [{ id: 'glass', name: 'Curtain wall', glazed: true, ...glass }] },
    walls: [wall('s', [0, 0], [11, 0], { wallType: 'glass' }), wall('e', [11, 0], [11, 6]), wall('n', [11, 6], [0, 6]), wall('w', [0, 6], [0, 0])],
    rooms: [{ id: 'r', name: 'Shop', boundary: ['s', 'e', 'n', 'w'], floor: 'ground' }],
    ...extra
  })
}

const glassOf = (plan: FloorPlan): SceneGlassWall => buildScene(plan).glassWalls!.find((g) => g.id === 's')!

type Box = { readonly min: readonly [number, number, number]; readonly max: readonly [number, number, number] }
function boxOf(member: GlassMember): Box {
  const points = member.solid.flat()
  const axis = (k: 'x' | 'y' | 'z'): [number, number] => [Math.min(...points.map((p) => p[k])), Math.max(...points.map((p) => p[k]))]
  const [x, y, z] = [axis('x'), axis('y'), axis('z')]
  return { min: [x[0], y[0], z[0]], max: [x[1], y[1], z[1]] }
}
const membersOf = (glass: SceneGlassWall, kind: GlassMember['kind']): Box[] => glass.members.filter((m) => m.kind === kind).map(boxOf)

/** Whether a point of the pane's own frame lies in the pane. */
function inPane(pane: SceneGlassWall['panes'][number], u: number, v: number): boolean {
  const inRing = (ring: readonly { x: number; y: number }[]): boolean => {
    let inside = false
    for (let i = 0; i < ring.length; i++) {
      const [a, b] = [ring[i]!, ring[(i + 1) % ring.length]!]
      if (a.y > v !== b.y > v && u < ((b.x - a.x) * (v - a.y)) / (b.y - a.y) + a.x) inside = !inside
    }
    return inside
  }
  return inRing(pane.outline) && !pane.holes.some(inRing)
}

describe('a glass wall is panes and members, never a solid of glass', () => {
  it('keeps the wall for its elevation but draws its panes and members', () => {
    const scene = buildScene(shop())
    expect(scene.walls.find((w) => w.id === 's')!.glazed).toBe(true)
    expect(scene.glassWalls!.map((g) => g.id)).toEqual(['s'])
  })

  it('has panes that are single sheets on the wall\'s middle line', () => {
    const glass = glassOf(shop())
    expect(glass.panes.length).toBeGreaterThan(10)
    expect(glass.recipe.glass).toEqual({ thin: true, panes: 1 })
    for (const pane of glass.panes) {
      expect(pane.thin).toBe(true)
      const sheet = paneSheet(pane)
      // The wall is 11 m along x on y = 0: every point of a sheet is on that line, no thickness.
      for (const p of [...sheet.outline, ...sheet.holes.flat()]) expect(Math.abs(p.y)).toBeLessThan(1e-9)
    }
  })

  it('draws each pane closed in the 3D files, no thicker than a window\'s glass, never as thick as the wall', () => {
    const glass = glassOf(shop())
    expect(glass.thickness).toBe(limit('glassThickness'))
    const mesh = paneMesh(glass)!
    const ys = mesh.points.map((p) => p.y)
    expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(limit('glassThickness'), 9)
    expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(0.3)
    // Closed: every edge of every triangle is shared by two.
    const edges = new Map<string, number>()
    const key = (a: number, b: number): string => (a < b ? `${a}:${b}` : `${b}:${a}`)
    for (const [a, b, c] of mesh.faces) for (const [p, q] of [[a, b], [b, c], [c, a]] as const) edges.set(key(p, q), (edges.get(key(p, q)) ?? 0) + 1)
    // Two triangles of one face share a diagonal; each outer edge is shared by the face and its band.
    expect([...edges.values()].every((n) => n === 2)).toBe(true)
  })

  it('covers the wall\'s face with panes less its members', () => {
    const glass = glassOf(shop())
    const area = (ring: readonly { x: number; y: number }[]): number => Math.abs(ring.reduce((sum, p, i) => sum + (p.x * ring[(i + 1) % ring.length]!.y - ring[(i + 1) % ring.length]!.x * p.y), 0)) / 2
    const panes = glass.panes.reduce((sum, p) => sum + area(p.outline) - p.holes.reduce((s, h) => s + area(h), 0), 0)
    // FIX-6: the glass stops at the solid side walls' inside faces, x 0.15 to 10.85: 10.70 x 3 m,
    // less seven 50 mm mullions 3 m high and one 50 mm transom 10.70 m long (the crossings once).
    expect(panes).toBeCloseTo(10.7 * 3 - 7 * 0.05 * 3 - 0.05 * 10.7 + 7 * 0.05 * 0.05, 4)
  })
})

describe('its mullions and transoms', () => {
  it('stand at the type\'s spacing, 50 mm across and 120 mm deep when the type states none', () => {
    const glass = glassOf(shop({ mullionSpacing: 2, transomSpacing: 1 }))
    const mullions = membersOf(glass, 'mullion')
    // FIX-6: every 2 m from the glass's end at the west wall's inside face, x 0.15.
    expect(mullions.map((b) => Number(((b.min[0] + b.max[0]) / 2).toFixed(6)))).toEqual([2.15, 4.15, 6.15, 8.15, 10.15])
    for (const box of mullions) {
      expect(box.max[0] - box.min[0]).toBeCloseTo(0.05, 9)
      expect(box.max[1] - box.min[1]).toBeCloseTo(0.12, 9)
      expect([box.min[2], box.max[2]]).toEqual([0, 3])
    }
    const transoms = membersOf(glass, 'transom')
    expect(transoms.map((b) => Number(((b.min[2] + b.max[2]) / 2).toFixed(6)))).toEqual([1, 2])
    for (const box of transoms) expect(box.max[2] - box.min[2]).toBeCloseTo(0.05, 9)
  })

  it('take the width and depth the type states', () => {
    const glass = glassOf(shop({ mullionWidth: 0.08, mullionDepth: 0.2 }))
    const [first] = membersOf(glass, 'mullion')
    expect(first!.max[0] - first!.min[0]).toBeCloseTo(0.08, 9)
    expect(first!.max[1] - first!.min[1]).toBeCloseTo(0.2, 9)
    const [bar] = membersOf(glass, 'transom')
    expect(bar!.max[2] - bar!.min[2]).toBeCloseTo(0.08, 9)
  })

  it('are stated by the type and read back from the plan file', () => {
    const plan = shop({ mullionWidth: 0.07, mullionDepth: 0.15 })
    expect(plan.types?.walls?.[0]).toMatchObject({ mullionWidth: 0.07, mullionDepth: 0.15 })
    expect(() => shop({ mullionWidth: 0 })).toThrow()
    expect(() => shop({ mullionDepth: -1 })).toThrow()
  })

  it('leave the panes the bays between their faces, the same bay one assembly', () => {
    const glass = glassOf(shop())
    // Eight columns (the first and last short of a bay) and two rows: the six whole inner columns repeat 12 times.
    const repeated = glass.bays.find((b) => b.count === 12)!
    expect(repeated.width).toBeCloseTo(1.45, 6)
    expect(repeated.height).toBeCloseTo(1.475, 6)
    expect(repeated.at.length).toBe(12)
    expect(glass.bays.reduce((n, b) => n + b.count, 0)).toBe(glass.panes.length)
  })
})

describe('a door and a window in a glass wall', () => {
  const door = { id: 'd', wall: 's', type: 'door', offset: 4.7, width: 0.9, sill: 0, height: 2.1 }
  const window = { id: 'win', wall: 's', type: 'window', offset: 0.5, width: 1, sill: 0.9, height: 1.2 }

  it('leaves a hole in the panes and stops the members that would cross it', () => {
    const glass = glassOf(shop({}, { openings: [door] }))
    // No pane covers the door's leaf, and every pane covers the glass beside and over it.
    for (const pane of glass.panes) expect(inPane(pane, 5.1, 1)).toBe(false)
    expect(glass.panes.some((p) => inPane(p, 4.0, 1))).toBe(true)
    expect(glass.panes.some((p) => inPane(p, 5.1, 2.5))).toBe(true)
    // The transom at 1.5 m stops at the door's jambs; the mullion at 6 m stands beyond its leaf.
    for (const box of membersOf(glass, 'transom')) expect(box.max[0] <= 4.7 + 1e-9 || box.min[0] >= 5.6 - 1e-9).toBe(true)
    for (const box of membersOf(glass, 'mullion')) expect(box.max[0] > 4.7 && box.min[0] < 5.6 ? box.min[2] >= 2.1 - 1e-9 : true).toBe(true)
  })

  it('keeps the door\'s own frame and leaf, and leaves the window\'s hole to its frame and sashes', () => {
    const scene = buildScene(shop({}, { openings: [door, window] }))
    expect(scene.openings.map((o) => o.id).sort()).toEqual(['d', 'win'])
    const glass = scene.glassWalls!.find((g) => g.id === 's')!
    for (const pane of glass.panes) expect(inPane(pane, 0.9, 1.5)).toBe(false)
    const parts = scene.openings.find((o) => o.id === 'win')!.parts.map((p) => p.part)
    expect(parts).toContain('frame')
    expect(parts).toContain('glass')
  })
})

describe('a glass wall through floors', () => {
  it('has a transom at the middle of each slab it passes, and none of the spacing\'s inside a slab', () => {
    const plan = parseFloorPlan({
      version: '1',
      floors: [
        { id: 'ground', name: 'Ground floor', level: 0, elevation: 0 },
        { id: 'first', name: 'First floor', level: 1, elevation: 3, slab: 0.25 }
      ],
      types: { walls: [{ id: 'glass', name: 'Curtain wall', glazed: true, transomSpacing: 3 }] },
      walls: [
        wall('s', [0, 0], [6, 0], { wallType: 'glass', through: 'first', height: 2.7 }),
        wall('e', [6, 0], [6, 6]),
        wall('n', [6, 6], [0, 6]),
        wall('w', [0, 6], [0, 0])
      ],
      rooms: [{ id: 'r', name: 'Shop', boundary: ['s', 'e', 'n', 'w'], floor: 'ground' }]
    })
    const glass = buildScene(planForFloor(plan, 'ground')).glassWalls!.find((g) => g.id === 's')!
    const transoms = membersOf(glass, 'transom').map((b) => Number(((b.min[2] + b.max[2]) / 2).toFixed(6)))
    // The slab of the first floor ends at 3 m and is 0.25 thick: its middle is 2.875, where the spacing's 3.0 would be.
    expect(transoms).toContain(2.875)
    expect(transoms).not.toContain(3)
  })
})

describe('a curved glass wall', () => {
  it('is panes and members on the pieces it is raised in', () => {
    const plan = parseFloorPlan({
      version: '1',
      floors: [{ id: 'ground', name: 'Ground floor', level: 0 }],
      types: { walls: [{ id: 'glass', name: 'Curtain wall', glazed: true }] },
      walls: [wall('s', [0, 0], [8, 0], { wallType: 'glass', arc: { centre: [4, 0], sweep: 180 } }), wall('e', [8, 0], [8, -5]), wall('n', [8, -5], [0, -5]), wall('w', [0, -5], [0, 0])],
      rooms: []
    })
    const glass = glassOf(plan)
    expect(glass.panes.length).toBeGreaterThan(5)
    // An arc of radius 4 is about 12.57 m long: mullions every 1.5 m from its start.
    expect(membersOf(glass, 'mullion').length).toBeGreaterThanOrEqual(7)
    const mesh = paneMesh(glass)!
    expect(mesh.faces.length).toBeGreaterThan(0)
  })
})

describe('what a picture of the wall holds', () => {
  it('can be cut for a floor shown as a cutaway', () => {
    const glass = glassOf(shop())
    const cut = glassWallBelow(glass, 1)!
    for (const pane of cut.panes) expect(Math.max(...pane.outline.map((p) => p.y))).toBeLessThanOrEqual(1 + 1e-9)
    expect(Math.max(...cut.members.flatMap((m) => m.solid.flat().map((p) => p.z)))).toBeLessThanOrEqual(1 + 1e-9)
    expect(glassWallBelow(glass, 0)).toBeNull()
  })

  it('meshes its mullions and its transoms', () => {
    const glass = glassOf(shop())
    expect(glassMembersMesh(glass, 'mullion')!.faces.length).toBe(7 * 12)
    expect(glassMembersMesh(glass, 'transom')!.faces.length).toBe(12)
  })

  it('draws no glass wall for a wall that is not glass, and none for a plan with none', () => {
    const plain = parseFloorPlan({ version: '1', floors: [{ id: 'ground', name: 'Ground floor', level: 0 }], walls: [wall('s', [0, 0], [4, 0]), wall('e', [4, 0], [4, 4]), wall('n', [4, 4], [0, 4]), wall('w', [0, 4], [0, 0])], rooms: [] })
    expect(buildScene(plain).glassWalls).toBeUndefined()
    expect(sceneGlassWalls(plain, buildScene(plain).walls)).toEqual([])
  })
})
