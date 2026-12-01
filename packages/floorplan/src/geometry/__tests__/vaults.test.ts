/**
 * LVL-47: domes, barrel vaults and towers on a floor's roof: the schema, their places and
 * defaults, their solids, the roof open under them, their cut in a section, the check, and the 3D
 * files.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, RoofSchema, type FloorPlan } from '../../types/floorplan'
import { buildScene, sceneShell } from '../scene3d'
import { toObj } from '../export/obj'
import { toGlb } from '../export/gltf'
import { planForFloor } from '../floors'
import { planSection } from '../section'
import { validatePlan } from '../validate'
import { indexPlan } from '../plan'
import { floorVaults, meshVolume, type VaultMesh } from '../vaults'
import { SLAB_THICKNESS } from '../elevations'

type Raw = Record<string, unknown>

const wall = (id: string, start: number[], end: number[]): Raw => ({ id, start, end, thickness: 0.3, kind: 'exterior', height: 4, floor: 'ground' })

/** A hall `w` by `d` on its walls' centre lines: its floor, inside the walls, is (w - 0.3) by (d - 0.3). */
function hall(roof: Raw, w = 10, d = 10): FloorPlan {
  const walls = [wall('s', [0, 0], [w, 0]), wall('e', [w, 0], [w, d]), wall('n', [w, d], [0, d]), wall('w', [0, d], [0, 0])]
  return parseFloorPlan({
    floors: [{ id: 'ground', name: 'Ground', level: 0, roof }],
    walls,
    rooms: [{ id: 'prayer', name: 'Prayer hall', boundary: ['s', 'e', 'n', 'w'], use: 'living' }],
    openings: [],
  })
}

const t = SLAB_THICKNESS

/** Every edge of a closed mesh is used twice, once each way. */
function closed(mesh: VaultMesh): boolean {
  const edges = new Map<string, number>()
  for (const [a, b, c] of mesh.faces) {
    for (const [p, q] of [[a, b], [b, c], [c, a]] as const) edges.set(`${p}>${q}`, (edges.get(`${p}>${q}`) ?? 0) + 1)
  }
  for (const [key, count] of edges) {
    const [p, q] = key.split('>')
    if (count !== 1 || edges.get(`${q}>${p}`) !== 1) return false
  }
  return true
}

const misplaced = (plan: FloorPlan, code: string) => validatePlan(plan, indexPlan(plan)).issues.filter((i) => i.code === code)

describe('the schema (LVL-47)', () => {
  const flat = { shape: 'flat', eaves: 4 }
  const refused = (roof: Raw): string => {
    const read = RoofSchema.safeParse({ ...flat, ...roof })
    expect(read.success).toBe(false)
    return read.success ? '' : read.error.issues.map((i) => `${i.path.join('.')} ${i.message}`).join('; ')
  }

  it('takes a dome, a barrel vault and a tower', () => {
    const read = RoofSchema.parse({
      ...flat,
      vaults: [
        { id: 'dome', shape: 'dome', room: 'prayer', rise: 4, drum: 1.5 },
        { id: 'shed', shape: 'barrel', room: 'platforms', crown: 9, axis: 'north-south' },
      ],
      towers: [{ id: 'minaret', at: [14, 2], radius: 1.2, top: 24, spire: 3 }],
    })
    expect(read.vaults).toHaveLength(2)
    expect(read.towers![0]!.spire).toBe(3)
  })

  it('refuses a dome with no rise, a barrel with no crown or with a dome\'s fields, and a crown under the springing', () => {
    expect(refused({ vaults: [{ id: 'd', shape: 'dome', room: 'r' }] })).toMatch(/rise is needed on a dome/)
    expect(refused({ vaults: [{ id: 'v', shape: 'barrel', room: 'r' }] })).toMatch(/crown is needed on a barrel vault/)
    expect(refused({ vaults: [{ id: 'v', shape: 'barrel', room: 'r', crown: 6, rise: 2 }] })).toMatch(/rise belongs to a dome/)
    expect(refused({ vaults: [{ id: 'd', shape: 'dome', room: 'r', rise: 2, axis: 'east-west' }] })).toMatch(/axis belongs to a barrel vault/)
    expect(refused({ vaults: [{ id: 'v', shape: 'barrel', room: 'r', crown: 4, springing: 5 }] })).toMatch(/crown must be higher than the springing/)
  })

  it('refuses a tower with no outline or with both, and a radius with no middle', () => {
    expect(refused({ towers: [{ id: 't', top: 20 }] })).toMatch(/outline needs an outline, or at and radius/)
    expect(refused({ towers: [{ id: 't', at: [1, 1], top: 20 }] })).toMatch(/radius is needed on a round tower/)
    expect(refused({ towers: [{ id: 't', outline: [[0, 0], [2, 0], [2, 2]], radius: 1, top: 20 }] })).toMatch(/radius belongs to a round tower/)
    expect(refused({ towers: [{ id: 't', at: [1, 1], radius: 1, base: 30, top: 20 }] })).toMatch(/top must be higher than the base/)
  })
})

describe('a dome (LVL-47)', () => {
  const plan = (dome: Raw = {}) => hall({ shape: 'flat', eaves: 4, vaults: [{ id: 'dome', shape: 'dome', room: 'prayer', rise: 4.85, ...dome }] })

  it('stands on the largest circle in its room, springing from the eaves raised by its drum', () => {
    const [dome] = floorVaults(plan({ drum: 1.5 }), 'ground').solids
    expect(dome!.kind).toBe('dome')
    expect(dome!.reach.centre.x).toBeCloseTo(5, 6)
    expect(dome!.reach.radius).toBeCloseTo(4.85 + t, 6)
    expect(dome!.foot).toBeCloseTo(4, 6)
    // The underside's crown: the eaves, the drum and the rise; the top as thick as a roof over it.
    expect(dome!.span({ x: 5, y: 5 })).toEqual([expect.closeTo(4 + 1.5 + 4.85, 6), expect.closeTo(4 + 1.5 + 4.85 + t, 6)])
    // At the drum, from its foot up to the dome's top.
    expect(dome!.span({ x: 5 + 4.85 + t / 2, y: 5 })![0]).toBeCloseTo(4, 6)
    expect(dome!.span({ x: 0.1, y: 0.1 })).toBeNull()
  })

  it('is one closed solid facing out, about as big as its shell', () => {
    const [dome] = floorVaults(plan(), 'ground').solids
    expect(closed(dome!.mesh)).toBe(true)
    const a = 4.85
    const shell = (2 / 3) * Math.PI * ((a + t) * (a + t) * (a + t) - a * a * a)
    const volume = meshVolume(dome!.mesh)
    expect(volume).toBeGreaterThan(0)
    expect(volume / shell).toBeGreaterThan(0.95)
    expect(volume / shell).toBeLessThan(1.01)
  })

  it('opens the roof under it, and stands on it in 3D and in the OBJ and GLB files', () => {
    const slice = planForFloor(plan(), 'ground')
    const shell = sceneShell(slice)!
    expect(shell.vaults?.map((v) => v.id)).toEqual(['dome'])
    const plain = sceneShell(planForFloor(hall({ shape: 'flat', eaves: 4 }), 'ground'))!
    const area = (pieces: typeof shell.roof) => pieces!.pieces.reduce((sum, p) => sum + Math.abs(ring(p.outline)) - p.holes.reduce((h, hole) => h + Math.abs(ring(hole)), 0), 0)
    // The roof less the dome's circle, drawn as 48 sides.
    const circle = 0.5 * 48 * 4.85 * 4.85 * Math.sin((2 * Math.PI) / 48)
    expect(area(plain.roof) - area(shell.roof)).toBeCloseTo(circle, 3)
    const obj = toObj(buildScene(slice))
    expect(obj).toMatch(/^o roof[^\n]*dome/m)
    expect(toGlb(buildScene(slice)).length).toBeGreaterThan(toGlb(buildScene(planForFloor(hall({ shape: 'flat', eaves: 4 }), 'ground'))).length)
  })

  it('is cut on its curve in a section through its middle, and the roof is not cut across it', () => {
    const section = planSection(plan(), { from: { x: -2, y: 5 }, to: { x: 12, y: 5 }, toward: 'left' })
    const cut = section.parts.filter((p) => p.id === 'dome')
    expect(cut).toHaveLength(1)
    const ys = cut[0]!.rings.flat().map((p) => p.y)
    expect(Math.max(...ys)).toBeCloseTo(4 + 4.85 + t, 2)
    expect(Math.min(...ys)).toBeCloseTo(4, 2)
    // The cut follows the curve: half way out it stands at the ellipse's height, not the crown's.
    const half = cut[0]!.rings.flat().filter((p) => Math.abs(p.x - (2 + 5 + 4.85 / 2)) < 0.4)
    expect(Math.min(...half.map((p) => p.y))).toBeGreaterThan(4 + 4.85 * Math.sqrt(1 - 0.36) - 0.1)
    expect(Math.min(...half.map((p) => p.y))).toBeLessThan(4 + 4.85 - 0.3)
    // The flat roof stops at the dome's circle: nothing of it over the hall's middle.
    const roof = section.parts.filter((p) => p.kind === 'roof' && p.id === 'ground').flatMap((p) => p.rings)
    expect(roof.length).toBeGreaterThan(0)
    expect(roof.some((r) => Math.min(...r.map((p) => p.x)) < 7 && Math.max(...r.map((p) => p.x)) > 7)).toBe(false)
    // And it is seen beyond the line.
    expect(section.beyond.some((f) => f.id === 'dome' && f.pieces.length > 0)).toBe(true)
  })

  it('is named by the check and left out when it does not fit its room, or names a room the floor lacks', () => {
    const big = plan({ radius: 6 })
    expect(floorVaults(big, 'ground').solids).toEqual([])
    expect(misplaced(big, 'floor/vault-misplaced').map((i) => i.message)).toEqual([expect.stringMatching(/^The dome "dome" on the roof over floor "Ground" does not fit inside room "prayer", its circle running past the room's walls: it is left out$/)])
    const nowhere = hall({ shape: 'flat', eaves: 4, vaults: [{ id: 'dome', shape: 'dome', room: 'nave', rise: 3 }] })
    expect(misplaced(nowhere, 'floor/vault-misplaced').map((i) => i.message)).toEqual([expect.stringMatching(/names room .*nave.*, which is not a room of this floor/)])
    expect(sceneShell(planForFloor(nowhere, 'ground'))!.vaults).toBeUndefined()
    expect(misplaced(plan(), 'floor/vault-misplaced')).toEqual([])
  })
})

describe('a barrel vault (LVL-47)', () => {
  // A 20 by 8 hall: its floor, inside the walls, 19.7 by 7.7, so the vault spans 7.7 east-west.
  const plan = (vault: Raw = {}) => hall({ shape: 'flat', eaves: 3, vaults: [{ id: 'shed', shape: 'barrel', room: 'prayer', crown: 6.85, ...vault }] }, 20, 8)

  it('runs along the room\'s longer sides, springing from the eaves to its crown over the middle', () => {
    const [shed] = floorVaults(plan(), 'ground').solids
    expect(shed!.kind).toBe('barrel')
    expect(shed!.span({ x: 10, y: 4 })).toEqual([expect.closeTo(6.85, 6), expect.closeTo(6.85 + t, 6)])
    // Along it the height stays; across it falls to the springing on the walls' faces.
    expect(shed!.span({ x: 3, y: 4 })![0]).toBeCloseTo(6.85, 6)
    expect(shed!.span({ x: 10, y: 0.15 + 1e-9 })![0]).toBeCloseTo(3, 3)
    expect(closed(shed!.mesh)).toBe(true)
    expect(meshVolume(shed!.mesh)).toBeGreaterThan(0)
  })

  it('runs along the axis it states, and opens the roof over its room', () => {
    const [shed] = floorVaults(plan({ axis: 'north-south' }), 'ground').solids
    // Across the long way now: half of 19.7 is the span's half-width.
    expect(shed!.span({ x: 10, y: 4 })![0]).toBeCloseTo(6.85, 6)
    expect(shed!.span({ x: 3, y: 4 })![0]).toBeLessThan(6.85 - 0.5)
    expect(floorVaults(plan(), 'ground').openings.length).toBe(1)
  })

  it('is cut on its curve across it, and with its end walls along it', () => {
    const across = planSection(plan(), { from: { x: 10, y: -2 }, to: { x: 10, y: 10 }, toward: 'left' })
    const cut = across.parts.find((p) => p.id === 'shed')!
    const ys = cut.rings.flat().map((p) => p.y)
    expect(Math.max(...ys)).toBeCloseTo(6.85 + t, 2)
    expect(Math.min(...ys)).toBeCloseTo(3, 2)
    const along = planSection(plan(), { from: { x: -2, y: 4 }, to: { x: 22, y: 4 }, toward: 'left' })
    const rings = along.parts.find((p) => p.id === 'shed')!.rings
    // The end walls, from the springing up under the crown, and the vault between them.
    expect(rings).toHaveLength(3)
    expect(Math.min(...rings[0]!.map((p) => p.y))).toBeCloseTo(3, 2)
    expect(Math.min(...rings[1]!.map((p) => p.y))).toBeCloseTo(6.85, 2)
  })

  it('is named by the check when its crown is at its springing', () => {
    const low = plan({ crown: 3 })
    expect(misplaced(low, 'floor/vault-misplaced').map((i) => i.message)).toEqual([expect.stringMatching(/^The barrel vault "shed" .* has its crown at 3\.00 m, no higher than its springing at 3\.00 m: it is left out$/)])
  })
})

describe('a tower (LVL-47)', () => {
  const plan = (tower: Raw) => hall({ shape: 'flat', eaves: 4, towers: [{ id: 'minaret', ...tower }] })

  it('rises from the roof where it stands on the building, else from the floor, with its spire', () => {
    const [on] = floorVaults(plan({ at: [8, 8], radius: 1.2, top: 20, spire: 4 }), 'ground').solids
    expect(on!.foot).toBe(4)
    expect(on!.peak).toBe(24)
    expect(on!.span({ x: 8, y: 8 })).toEqual([expect.closeTo(20 - t, 6), expect.closeTo(24, 6)])
    expect(on!.span({ x: 8 + 1.1, y: 8 })![0]).toBe(4)
    expect(closed(on!.mesh)).toBe(true)
    expect(meshVolume(on!.mesh)).toBeGreaterThan(0)
    const [off] = floorVaults(plan({ outline: [[12, 0], [15, 0], [15, 3], [12, 3]], top: 18 }), 'ground').solids
    expect(off!.foot).toBe(0)
    expect(meshVolume(off!.mesh)).toBeGreaterThan(0)
  })

  it('is cut through its walls and cap, up to its spire', () => {
    const section = planSection(plan({ at: [8, 8], radius: 1.2, top: 20, spire: 4 }), { from: { x: -2, y: 8 }, to: { x: 12, y: 8 }, toward: 'left' })
    const rings = section.parts.find((p) => p.id === 'minaret')!.rings
    // Its two walls and, between them, its cap under the spire.
    expect(rings).toHaveLength(3)
    expect(Math.max(...rings.flat().map((p) => p.y))).toBeCloseTo(24, 1)
    expect(Math.min(...rings[1]!.map((p) => p.y))).toBeCloseTo(20 - t, 2)
  })

  it('is named by the check when it does not rise past the roof', () => {
    const low = plan({ at: [5, 5], radius: 1, top: 4.1 })
    expect(floorVaults(low, 'ground').solids).toEqual([])
    expect(misplaced(low, 'floor/tower-misplaced').map((i) => i.message)).toEqual([expect.stringMatching(/^Tower "minaret" .* does not rise past the roof, its top at 4\.10 m and the roof over it at 4\.25 m: it is left out$/)])
  })
})

/** Twice the signed area of a ring, halved. */
function ring(points: readonly { x: number; y: number }[]): number {
  let sum = 0
  for (let i = 0; i < points.length; i++) {
    const p = points[i]!
    const q = points[(i + 1) % points.length]!
    sum += p.x * q.y - q.x * p.y
  }
  return sum / 2
}
