/**
 * The 3D drawings on the ten reference buildings: every shadow and every pattern lies inside what
 * the drawing shows of its face, on twenty drawings; an exploded floor's lines stand where its
 * lifted faces fall, to 0.1 mm at 1:100; in eye-level perspectives standing adults' eyes lie on
 * the horizon; names are placed first and no figure comes within 1 mm of one; a cut along a wall's
 * face is moved 1 mm and said; a worm's-eye view keeps what lies above its cut.
 */
import { readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import polygonClipping from 'polygon-clipping'
import { beforeAll, describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '../../../types/floorplan'
import { inIdOrder, withPatterns } from '../../../geometry'
import { figureCards } from '../../../figures/drawings'
import { lineSceneFaces } from '../../scene'
import { regionArea, type Region } from '../../hatch'
import { patternLines, withoutSlivers, SLIVER } from '../../style/svg'
import { EYE_HEIGHT, draw3D, eyeLevelCamera, picturePoint, type Drawing3D } from '..'
import { REQUIRED, WASM, wasmLines } from '../../__tests__/wasm'

const ROOT = resolve(__dirname, '../../../../../..')
const PLANS = join(ROOT, 'packages/viewer/fixtures/drawings')
const plans = readdirSync(PLANS)
  .filter((name) => name.endsWith('.plan.json'))
  .sort()
  .map((name) => ({ name: name.replace(/\.plan\.json$/, ''), plan: parseFloorPlan(JSON.parse(readFileSync(join(PLANS, name), 'utf8'))) }))

const run = WASM !== undefined || REQUIRED ? describe : describe.skip

/** A sun from the south-west, 40° up. */
const SUN: [number, number, number] = [-0.5417, -0.5417, 0.6428]

const um = (region: Region) => region.map((polygon) => polygon.map((ring) => ring.map((p): [number, number] => [Math.round(p[0] * 1e6), Math.round(p[1] * 1e6)])))

/** The area of a region lying outside another, in the drawing's units squared. */
function outside(region: Region, of: Region): number {
  if (region.length === 0) return 0
  if (of.length === 0) return regionArea(region)
  const left = polygonClipping.difference(um(region), ...um(of).map((p) => [p]))
  return regionArea(left.map((polygon) => polygon.map((ring) => ring.map((p) => [p[0] / 1e6, p[1] / 1e6] as const))))
}

/** The length of a region's rings. */
const perimeter = (region: Region): number => region.flat().reduce((sum, ring) => sum + ring.reduce((s, p, i) => s + Math.hypot(ring[(i + 1) % ring.length]![0] - p[0], ring[(i + 1) % ring.length]![1] - p[1]), 0), 0)

/** Whether a point lies in a region, or within `slack` of its edge. */
function within(region: Region, p: readonly [number, number], slack: number): boolean {
  let inside = false
  let near = Infinity
  for (const polygon of region)
    for (const ring of polygon)
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i]!
        const b = ring[(i + 1) % ring.length]!
        if (a[1] > p[1] !== b[1] > p[1] && p[0] < a[0] + ((p[1] - a[1]) * (b[0] - a[0])) / (b[1] - a[1])) inside = !inside
        const dx = b[0] - a[0]
        const dy = b[1] - a[1]
        const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)))
        near = Math.min(near, Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy))
      }
  return inside || near <= slack
}

const figures = { treatment: 'white' as const, seed: 7, density: 1 }

/** A polyline's length. */
const length = (points: readonly (readonly [number, number])[]) => points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - points[i]![0], p[1] - points[i]![1]), 0)

/** The drawing's lines' box, for the parts a test names. */
const boxOf = (points: readonly (readonly [number, number])[]) => [Math.min(...points.map((p) => p[0])), Math.min(...points.map((p) => p[1])), Math.max(...points.map((p) => p[0])), Math.max(...points.map((p) => p[1]))] as const

run('3D drawings on the reference buildings', () => {
  // Drawn before the tests, not while they are collected: without the crate the block skips.
  const twenty: { readonly name: string; readonly kind: string; readonly drawing: Drawing3D }[] = []
  beforeAll(() => {
    for (const { name, plan } of plans) {
      twenty.push({ name, kind: 'axonometric', drawing: draw3D(plan, { view: { kind: 'axonometric', bearing: 30 }, sun: SUN, figures }, wasmLines()) })
      twenty.push({ name, kind: 'perspective', drawing: draw3D(plan, { view: { kind: 'perspective', camera: eyeLevelCamera(plan, { bearing: 40 }) }, sun: SUN, figures }, wasmLines()) })
    }
  })

  it('lays every shadow inside what the drawing shows of its face, on twenty drawings', () => {
    let shadows = 0
    for (const { name, kind, drawing } of twenty) {
      for (const fill of drawing.fills) {
        if (fill.kind !== 'shadow' && fill.kind !== 'shade') continue
        expect(fill.face, `${name} ${kind} ${fill.part}`).not.toBeNull()
        if (fill.kind === 'shadow') shadows++
        const shown = drawing.shown[fill.face!]!
        // Nothing outside its face's region but what rounding to the micrometre leaves: half a micrometre along its outline.
        expect(outside(fill.region, shown), `${name} ${kind} ${fill.part}`).toBeLessThanOrEqual(0.5e-6 * perimeter(fill.region) + 1e-12)
      }
    }
    // Every building casts shadows in both drawings. Where they fall is checked against rays cast on their own in `seen.test.ts`.
    expect(shadows).toBeGreaterThan(40)
    for (const { name, kind, drawing } of twenty) expect(drawing.fills.some((f) => f.kind === 'shadow'), `${name} ${kind}`).toBe(true)
  })

  it('lays every pattern inside what the drawing shows of its face, with no line or piece under 0.2 mm on paper', () => {
    let lines = 0
    for (const { drawing } of twenty) {
      const per = drawing.perMillimetre
      drawing.faces.forEach((face, i) => {
        if (face.kind !== 'wall') return
        const shown = drawing.shown[i]!
        const kept = withoutSlivers(shown, per)
        for (const polygon of kept) expect(regionArea([polygon]) / (per * per)).toBeGreaterThan(0)
        for (const [a, b] of patternLines(kept, 1.5 * per, [45, -45], per)) {
          lines++
          expect(Math.hypot(b[0] - a[0], b[1] - a[1]) / per).toBeGreaterThanOrEqual(SLIVER)
          for (const p of [a, b, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as const]) expect(within(shown, p, 1e-6)).toBe(true)
        }
      })
    }
    expect(lines).toBeGreaterThan(1000)
  })

  it('ends a perspective’s fills, as its lines, at its frame', () => {
    let fills = 0
    for (const { name, kind, drawing } of twenty) {
      if (drawing.frame === null) continue
      const [x0, y0, x1, y1] = drawing.frame
      const inside = (p: readonly [number, number]) => p[0] >= x0 - 1e-6 && p[0] <= x1 + 1e-6 && p[1] >= y0 - 1e-6 && p[1] <= y1 + 1e-6
      for (const fill of drawing.fills) {
        fills++
        for (const p of fill.region.flat(2)) expect(inside(p), `${name} ${kind} ${fill.kind} ${fill.part}`).toBe(true)
      }
      for (const region of drawing.shown) for (const p of region.flat(2)) expect(inside(p), `${name} ${kind}`).toBe(true)
      for (const line of drawing.lines) for (const p of line.points) expect(inside(p), `${name} ${kind} ${line.path}`).toBe(true)
    }
    expect(fills).toBeGreaterThan(100)
  })

  it('stands standing adults’ eyes on the horizon, within 2% of the picture’s height, in eye-level perspectives', () => {
    let checked = 0
    for (const { name, plan } of plans) {
      const camera = eyeLevelCamera(plan, { bearing: 40 })
      const drawing = draw3D(plan, { view: { kind: 'perspective', camera }, figures, labels: false }, wasmLines())
      const made = lineSceneFaces(plan, { figures: { figures, scale: 50, look: [camera.look[0], camera.look[1], camera.look[2]] } })
      const ground = made.faces.filter((f) => f.kind === 'figure' && drawing.figures.kept.includes(f.part))
      const byPart = new Map<string, (readonly [number, number, number])[]>()
      for (const face of ground) byPart.set(face.part, [...(byPart.get(face.part) ?? []), ...face.rings.flat()])
      for (const [part, points] of byPart) {
        const low = Math.min(...points.map((p) => p[2]))
        const high = Math.max(...points.map((p) => p[2]))
        // Standing adults on the ground the eye stands on: 1.50 to 1.92 m tall, feet within 0.2 m of the ground floor's level.
        if (Math.abs(low) > 0.2 || high - low < 1.5 || high - low > 1.95) continue
        const x = points.reduce((s, p) => s + p[0], 0) / points.length + made.origin[0]
        const y = points.reduce((s, p) => s + p[1], 0) / points.length + made.origin[1]
        const eye = picturePoint(camera, [x, y, low + 0.935 * (high - low)])
        if (eye === null || Math.abs(eye[0]) > 0.5) continue
        checked++
        expect(Math.abs(eye[1]) / (1 / camera.aspect), `${name} ${part}`).toBeLessThanOrEqual(0.02)
      }
      expect(camera.eye[2]).toBeCloseTo(EYE_HEIGHT, 12)
    }
    expect(checked).toBeGreaterThan(0)
  })

  it('lifts each exploded floor by its place among the floors times the gap, and the roof above them all', () => {
    // At 1:100, 0.1 mm on paper is 10 mm of building. Each floor's lines end at its own corners
    // lifted by its index times the gap asked, and not at them lifted by any other floor's.
    const gap = 4
    const most = 0.01
    for (const { name, plan } of plans) {
      const drawing = draw3D(plan, { view: { kind: 'exploded', bearing: 30, gap }, labels: false }, wasmLines())
      const faces = lineSceneFaces(plan).faces
      const order = [...(plan.floors ?? [])].sort((a, b) => (a.level ?? 0) - (b.level ?? 0)).map((f) => f.id)
      if (order.length < 2) continue
      for (const [index, floor] of order.entries()) {
        const corners = faces.filter((f) => f.part.startsWith(`${floor}/`) && f.kind !== 'roof').flatMap((f) => f.rings.flat())
        const ends = drawing.lines.filter((l) => l.part.floor === floor && l.part.kind !== 'roof').flatMap((l) => [l.points[0]!, l.points[l.points.length - 1]!])
        const at = (lift: number) => {
          const drawn = corners.map((p) => drawing.toDrawing([p[0], p[1], p[2] + lift])!)
          return ends.filter((e) => drawn.some((q) => Math.hypot(q[0] - e[0], q[1] - e[1]) <= most)).length
        }
        const own = at(index * gap)
        expect(own / ends.length, `${name} ${floor}`).toBeGreaterThan(0.5)
        for (const other of order.keys()) if (other !== index) expect(at(other * gap), `${name} ${floor} lifted as ${order[other]}`).toBeLessThan(own / 4)
      }
      const roof = faces.filter((f) => f.kind === 'roof').flatMap((f) => f.rings.flat())
      const roofEnds = drawing.lines.filter((l) => l.part.kind === 'roof').flatMap((l) => [l.points[0]!, l.points[l.points.length - 1]!])
      if (roof.length > 0 && roofEnds.length > 0) {
        const drawn = roof.map((p) => drawing.toDrawing([p[0], p[1], p[2] + order.length * gap])!)
        expect(roofEnds.filter((e) => drawn.some((q) => Math.hypot(q[0] - e[0], q[1] - e[1]) <= most)).length / roofEnds.length, `${name} roof`).toBeGreaterThan(0.5)
      }
      expect(drawing.guides.length, name).toBeGreaterThan(0)
    }
  })

  it('draws an axonometric true to its scale: lengths across the paper to 0.1 mm at 1:100', () => {
    for (const { name, plan } of plans) {
      const drawing = draw3D(plan, { view: { kind: 'axonometric', bearing: 30 }, labels: false }, wasmLines())
      // The projection keeps lengths across the view: its two rows are of unit length and square to each other.
      const o = drawing.toDrawing([0, 0, 0])!
      const cols = ([[1, 0, 0], [0, 1, 0], [0, 0, 1]] as const).map((v) => drawing.toDrawing(v)!).map((p) => [p[0] - o[0], p[1] - o[1]])
      const r0 = cols.map((c) => c[0]!)
      const r1 = cols.map((c) => c[1]!)
      const d = (a: number[], b: number[]) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!
      expect(d(r0, r0), name).toBeCloseTo(1, 9)
      expect(d(r1, r1), name).toBeCloseTo(1, 9)
      expect(d(r0, r1), name).toBeCloseTo(0, 9)
      // The view's way: what the rows do not see.
      const t = [r0[1]! * r1[2]! - r0[2]! * r1[1]!, r0[2]! * r1[0]! - r0[0]! * r1[2]!, r0[0]! * r1[1]! - r0[1]! * r1[0]!]
      // The longest lines drawn: each runs between two corners of the building, as long on paper as
      // the distance between them seen across the view, at 1:100, to 0.1 mm.
      const corners = lineSceneFaces(plan).faces.flatMap((f) => f.rings.flat())
      const drawn = corners.map((p) => ({ p, q: drawing.toDrawing(p)! }))
      const longest = [...drawing.lines].sort((a, b) => length(b.points) - length(a.points)).slice(0, 10)
      let measured = 0
      for (const line of longest) {
        const [a, b] = [line.points[0]!, line.points[line.points.length - 1]!]
        const from = drawn.find((c) => Math.hypot(c.q[0] - a[0], c.q[1] - a[1]) <= 1e-6)
        const to = drawn.find((c) => Math.hypot(c.q[0] - b[0], c.q[1] - b[1]) <= 1e-6)
        if (from === undefined || to === undefined || line.points.length !== 2) continue
        const v = [to.p[0] - from.p[0], to.p[1] - from.p[1], to.p[2] - from.p[2]]
        const across = Math.sqrt(Math.max(0, d(v, v) - d(v, t) ** 2))
        const paper = (Math.hypot(b[0] - a[0], b[1] - a[1]) / drawing.perMillimetre)
        expect(Math.abs(paper - across / drawing.perMillimetre), `${name} ${line.path}`).toBeLessThanOrEqual(0.1)
        measured++
      }
      expect(measured, name).toBeGreaterThan(3)
    }
  })

  it('draws lines lighter by depth in bands over the drawing’s own depth: near, back and far all used, nearer first', () => {
    for (const { name, kind, drawing } of twenty) {
      const by = (role: string) => drawing.lines.filter((l) => l.role === role).map((l) => l.depth)
      const [near, back, far] = [by('near'), by('back'), by('far')]
      expect(near.length > 0 && far.length > 0, `${name} ${kind}`).toBe(true)
      expect(Math.max(...near), `${name} ${kind}`).toBeLessThanOrEqual(Math.min(...back, ...far))
      expect(Math.max(...near, ...back), `${name} ${kind}`).toBeLessThanOrEqual(Math.min(...far))
    }
  })

  it('places names first: no figure comes within 1 mm of a name', () => {
    let names = 0
    for (const { name, plan } of plans) {
      const drawing = draw3D(plan, { view: { kind: 'axonometric', bearing: 30, floor: plan.floors?.[0]?.id ?? 'ground' }, figures }, wasmLines())
      names += drawing.labels.length
      const clear = 1 * drawing.perMillimetre
      for (const figure of drawing.figures.kept) {
        const points = drawing.lines.filter((l) => l.path === figure).flatMap((l) => l.points)
        if (points.length === 0) continue
        const [x0, y0, x1, y1] = boxOf(points)
        for (const label of drawing.labels) {
          const apart = x1 < label.box[0] - clear || label.box[2] + clear < x0 || y1 < label.box[1] - clear || label.box[3] + clear < y0
          expect(apart, `${name} ${figure} ${label.text}`).toBe(true)
        }
      }
    }
    expect(names).toBeGreaterThan(10)
  })
})

/** The house whose ground floor's outer south wall runs along y = 0. */
const house = (): FloorPlan => plans.find((p) => p.name === 'gable-house')!.plan

run('cuts', () => {
  it('moves a section along a wall’s face 1 mm into what it keeps, and says so', () => {
    const plan = house()
    const wall = plan.walls.find((w) => w.start[1] === w.end[1] && w.start[1] === Math.min(...plan.walls.flatMap((v) => [v.start[1], v.end[1]])))!
    const face = wall.start[1] - (wall.thickness ?? 0.2) / 2
    const drawing = draw3D(plan, { view: { kind: 'section', line: { from: { x: -2, y: face }, to: { x: 12, y: face }, toward: 'left' } } }, wasmLines())
    expect(drawing.said.find((s) => s.code === 'lines/cut-moved')?.values).toMatchObject({ by: 0.001 })
    // Moved into the wall, the cut goes through it: the wall's cut is drawn.
    expect(drawing.lines.some((l) => l.kind === 'cut' && l.part.kind === 'wall')).toBe(true)
  })

  it('cuts a slanting section through all the walls with their poché, and says nothing', () => {
    const plan = house()
    const drawing = draw3D(plan, { view: { kind: 'section', line: { from: { x: -1, y: -1 }, to: { x: 9, y: 6.77 }, toward: 'left' } } }, wasmLines())
    expect(drawing.said.filter((s) => s.code === 'lines/cut-moved')).toEqual([])
    expect(drawing.fills.filter((f) => f.kind === 'cut').length).toBeGreaterThan(2)
  })

  it('says rooms too small to name are left out, and not rooms the drawing hides', () => {
    const plan = house()
    // The whole house from above: the roof hides every room, so none is said to be too small.
    const whole = draw3D(plan, { view: { kind: 'axonometric', bearing: 30 } }, wasmLines())
    expect(whole.labels).toEqual([])
    expect(whole.said.filter((s) => s.code === 'lines/names-left-out')).toEqual([])
    // Cut away at the ground floor at 1:2000: its two rooms are seen but too small to name; the first floor's two are cut away.
    const tiny = draw3D(plan, { view: { kind: 'axonometric', bearing: 30, floor: 'ground' }, scale: 2000 }, wasmLines())
    expect(tiny.said.find((s) => s.code === 'lines/names-left-out')?.values).toMatchObject({ count: 2, hidden: 2 })
  })

  it('keeps what lies above a worm’s-eye view’s cut, and nothing below it', () => {
    const plan = house()
    const drawing = draw3D(plan, { view: { kind: 'worms-eye', floor: 'ground' } }, wasmLines())
    // Looking up from 1.2 m above the ground floor: its floors are gone, the first floor's slab is seen from below.
    expect(drawing.lines.some((l) => l.part.kind === 'floor' && l.part.floor === 'ground')).toBe(false)
    expect(drawing.lines.some((l) => l.kind === 'cut')).toBe(true)
    expect(drawing.lines.some((l) => l.part.floor === 'first')).toBe(true)
  })
})

describe('figure cards in the drawings', () => {
  it('stand on their floors, so an exploded floor lifts its figures with it', () => {
    const plan = house()
    const cards = figureCards(inIdOrder(withPatterns(plan)), { figures, scale: 100, look: [0.5, 0.7, -0.5] })
    expect(cards.figures.length).toBeGreaterThan(0)
    for (const f of cards.figures) expect(['ground', 'first']).toContain(f.floor)
  })
})
