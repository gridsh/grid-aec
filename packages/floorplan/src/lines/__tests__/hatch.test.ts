/**
 * Poché and hatching: cut lines chain into the part's rings, a hole stays open, a face's seen
 * region is what nearer faces leave of it (a wall standing on a slab hides the slab, never the
 * other way; each point of a building's axonometric shows on the face nearest there), and
 * hatching stays inside its region.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { LineFace, LineScene, Vec3 } from '../../picture/contracts/scene'
import { parseFloorPlan } from '../../types/floorplan'
import { chainRings, cutPoche, evenOdd, hatchRegion, joinedCuts, regionArea, seenFaces, seenRegions, type Point, type Region } from '../hatch'
import { viewScene, type ViewLine } from '../views'

const line = (path: string, points: Point[], kind: ViewLine['kind'] = 'cut'): ViewLine => {
  const [floor = '', k = '', ...rest] = path.split('/')
  return { path, part: { floor, kind: k, id: rest.join('/') }, kind, points, depth: 0, qi: 0, hiddenBy: [], behindGlass: false }
}

/** A box's six faces, micrometres, each ring counter-clockwise seen from outside. */
function box(part: string, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): LineFace[] {
  const f = (rings: LineFace['rings'][number]): LineFace => ({ part, kind: 'wall', material: null, phase: 'new', rings: [rings] })
  return [
    f([[x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0]]),
    f([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]),
    f([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]]),
    f([[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]]),
    f([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]]),
    f([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]]),
  ]
}

const inside = (region: Region, p: Point): boolean => {
  let n = 0
  for (const polygon of region)
    for (const ring of polygon)
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i]!
        const b = ring[(i + 1) % ring.length]!
        if (a[1] > p[1] !== b[1] > p[1] && p[0] < a[0] + ((p[1] - a[1]) * (b[0] - a[0])) / (b[1] - a[1])) n++
      }
  return n % 2 === 1
}

describe('poché from cut lines', () => {
  it('chains a part cut lines into its rings, in any order and either way along', () => {
    const rings = chainRings([
      [[1, 0], [1, 1]],
      [[0, 0], [1, 0]],
      [[0, 1], [1, 1]],
      [[0, 0], [0, 1]],
    ])
    expect(rings).toHaveLength(1)
    expect(Math.abs(regionArea([[rings[0]!]]))).toBeCloseTo(1, 12)
  })

  it('fills a wall cut with a hole through it as a ring with the hole open', () => {
    const pieces: Point[][] = [
      [[0, 0], [3, 0], [3, 2.7], [0, 2.7], [0, 0]],
      [[1, 0.9], [2, 0.9], [2, 2.1], [1, 2.1], [1, 0.9]],
    ]
    const poche = cutPoche([...pieces.map((p) => line('ground/wall/w1', p)), line('ground/wall/w1', [[5, 5], [6, 5]], 'outline')])
    const region = poche.get('ground/wall/w1')!
    expect(regionArea(region)).toBeCloseTo(3 * 2.7 - 1 * 1.2, 9)
    expect(inside(region, [0.5, 0.5])).toBe(true)
    expect(inside(region, [1.5, 1.5])).toBe(false)
  })

  it('joins a wall and a slab cut together: no line between them, their outline whole', () => {
    // A slab 4 m by 0.25 m on a wall 0.3 m thick, the wall's top on the slab's underside.
    const slab: Point[] = [[0, 0], [4, 0], [4, 0.25], [0, 0.25], [0, 0]]
    const wall: Point[] = [[0, -2.7], [0.3, -2.7], [0.3, 0], [0, 0], [0, -2.7]]
    const lines = joinedCuts([line('first/slab/s', slab), line('ground/wall/w', wall), line('ground/wall/w', [[1, 1], [2, 1]], 'crease')])
    const pieces = lines.filter((l) => l.kind === 'cut').flatMap((l) => l.points.slice(1).map((p, i) => [l.points[i]!, p] as const))
    // The joint, from (0, 0) to (0.3, 0), is gone; the slab's underside past the wall stays.
    const covers = (x: number) => pieces.some(([a, b]) => a[1] === 0 && b[1] === 0 && Math.min(a[0], b[0]) < x && Math.max(a[0], b[0]) > x)
    expect(covers(0.15)).toBe(false)
    expect(covers(2)).toBe(true)
    expect(lines.filter((l) => l.kind === 'crease')).toHaveLength(1)
  })

  it('leaves out an open piece: it closes nothing', () => {
    expect(chainRings([[[0, 0], [1, 0], [1, 1]]])).toEqual([])
    expect(evenOdd([])).toEqual([])
  })
})

describe('hatching in what the view shows', () => {
  // Seen from the south (looking +y): a near box in front of a far one, overlapping on paper.
  const scene: LineScene = {
    contract: 'line-scene',
    version: 1,
    origin: [0, 0, 0],
    faces: [...box('ground/wall/far', 0, 4000000, 0, 6000000, 4300000, 3000000), ...box('ground/wall/near', 2000000, 0, 0, 4000000, 300000, 2000000)],
    curves: [],
  } as unknown as LineScene
  const south = { right: [1, 0, 0] as const, up: [0, 0, 1] as const, toward: [0, 1, 0] as const, offset: [0, 0] as const }

  it('sees the faces turned toward the eye, nearest first', () => {
    const faces = seenFaces(scene, south)
    expect(faces.map((f) => f.part)).toEqual(['ground/wall/near', 'ground/wall/far'])
  })

  it('shows of a far face what the nearer leaves, and hatches only there', () => {
    const faces = seenFaces(scene, south)
    const [near, far] = seenRegions(faces)
    expect(regionArea(near!)).toBeCloseTo(2 * 2, 9)
    expect(regionArea(far!)).toBeCloseTo(6 * 3 - 2 * 2, 9)
    const hatch = hatchRegion(far!, 0.1, 45)
    expect(hatch.length).toBeGreaterThan(50)
    for (const [a, b] of hatch) {
      const mid: Point = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
      expect(inside(far!, mid)).toBe(true)
      // Never over the nearer face.
      expect(inside(near!, mid)).toBe(false)
    }
  })

  it('lays the lines from the view origin, so two regions side by side hatch as one', () => {
    const a = hatchRegion([[[[0, 0], [1, 0], [1, 1], [0, 1]]]], 0.25, 0)
    const b = hatchRegion([[[[1, 0], [2, 0], [2, 1], [1, 1]]]], 0.25, 0)
    expect(a.map(([p]) => p[1])).toEqual(b.map(([p]) => p[1]))
  })
})

/** The axonometric the views use, looking down from the south-west. */
function axonometric(): { right: Vec3; up: Vec3; toward: Vec3; offset: Point } {
  const length = Math.hypot(0.6, 0.48, 0.64)
  const toward: Vec3 = [0.6 / length, 0.48 / length, -0.64 / length]
  const flat = Math.hypot(toward[0], toward[1])
  const right: Vec3 = [toward[1] / flat, -toward[0] / flat, 0]
  const up: Vec3 = [right[1] * toward[2] - right[2] * toward[1], right[2] * toward[0] - right[0] * toward[2], right[0] * toward[1] - right[1] * toward[0]]
  return { right, up, toward, offset: [0, 0] }
}

/** A point in metres on a view's paper. */
const paper = (view: ReturnType<typeof axonometric>, p: Vec3): Point => [p[0] * view.right[0] + p[1] * view.right[1] + p[2] * view.right[2], p[0] * view.up[0] + p[1] * view.up[1] + p[2] * view.up[2]]

describe('what the view shows, decided where faces overlap', () => {
  it('gives a slab none of the wall standing on it, and the wall all of itself', () => {
    // A 10 m slab, its top at 0, and a wall 6 m long and 3 m high standing on it, its front at y = 6 m.
    const scene = {
      contract: 'line-scene',
      version: 1,
      origin: [0, 0, 0],
      faces: [...box('ground/slab/s', 0, 0, -300000, 10000000, 10000000, 0), ...box('ground/wall/w', 2000000, 6000000, 0, 8000000, 6200000, 3000000)],
      curves: [],
    } as unknown as LineScene
    const view = axonometric()
    const faces = seenFaces(scene, view)
    const regions = seenRegions(faces)
    const of = (part: string, normal: (f: (typeof faces)[number]) => boolean) => regions[faces.findIndex((f) => f.part === part && normal(f))]!
    const slabTop = of('ground/slab/s', (f) => f.plane[2] === Math.min(...faces.filter((g) => g.part === 'ground/slab/s').map((g) => g.plane[2])))
    const front = faces.findIndex((f) => f.part === 'ground/wall/w' && inside([f.rings], paper(view, [5, 6, 0.5])))
    expect(front).toBeGreaterThanOrEqual(0)
    const point = paper(view, [5, 6, 0.5])
    expect(inside(regions[front]!, point)).toBe(true)
    expect(inside(slabTop, point)).toBe(false)
    // The wall's front is nearer than anything: all of it is seen.
    expect(regionArea(regions[front]!)).toBeCloseTo(regionArea([faces[front]!.rings]), 4)
  })

  it('shows each point of a fixture building in an axonometric on the face nearest there, and on no other', () => {
    const plan = parseFloorPlan(JSON.parse(readFileSync(resolve(__dirname, '../../../../viewer/fixtures/drawings/gable-house.plan.json'), 'utf8')))
    const view = axonometric()
    const faces = seenFaces(viewScene(plan).scene, view)
    const regions = seenRegions(faces)
    const points = faces.flatMap((f) => f.rings.flat())
    const [x0, x1] = [Math.min(...points.map((p) => p[0])), Math.max(...points.map((p) => p[0]))]
    const [y0, y1] = [Math.min(...points.map((p) => p[1])), Math.max(...points.map((p) => p[1]))]
    const near = (p: Point): boolean =>
      faces.some((f) =>
        f.rings.some((ring) =>
          ring.some((a, i) => {
            const b = ring[(i + 1) % ring.length]!
            const [ux, uy] = [b[0] - a[0], b[1] - a[1]]
            const l = ux * ux + uy * uy
            const t = l === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * ux + (p[1] - a[1]) * uy) / l))
            return Math.hypot(p[0] - a[0] - t * ux, p[1] - a[1] - t * uy) < 0.005
          })
        )
      )
    let checked = 0
    for (let i = 0; i <= 40; i++) {
      for (let j = 0; j <= 40; j++) {
        const p: Point = [x0 + ((x1 - x0) * (i + 0.5)) / 41, y0 + ((y1 - y0) * (j + 0.5)) / 41]
        if (near(p)) continue
        // The nearest opaque faces over the point, by their planes' depth there: two lying in one plane are both seen.
        const over = faces.map((f, k) => ({ f, k })).filter(({ f }) => f.kind !== 'glass' && inside([f.rings], p))
        if (over.length === 0) continue
        const depth = ({ f }: (typeof over)[number]): number => f.plane[0] * p[0] + f.plane[1] * p[1] + f.plane[2]
        const least = Math.min(...over.map(depth))
        const nearest = over.filter((o) => depth(o) <= least + 1e-6).map(({ k }) => k)
        const shownOn = over.filter(({ k }) => inside(regions[k]!, p)).map(({ k }) => k)
        expect(shownOn, `${p[0].toFixed(3)}, ${p[1].toFixed(3)}`).toEqual(nearest)
        checked++
      }
    }
    expect(checked).toBeGreaterThan(300)
  }, 120_000)
})
