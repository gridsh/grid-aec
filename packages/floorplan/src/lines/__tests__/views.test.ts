/**
 * The construction set's views asked of the line crate stand where Grid's own drawings stand: an
 * elevation's lines span the facade `planFacade` works out, in its `u` and `z`; a section's cut
 * lines span the parts `planSection` cuts, in its `x` and `y`; a plan's cut lines run along the
 * walls the floor's plan cuts. A building turned on its site is tested in `turned.test.ts`.
 */
import { readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '../../types/floorplan'
import { floorElevations, limit, planFacade, planSection, withPatterns, type SectionLine } from '../../geometry'
import { drawView, paperPoint, partOf, viewAsk, viewScene, type SetView, type ViewLine } from '../views'
import { REQUIRED, WASM, wasmLines } from './wasm'

const ROOT = resolve(__dirname, '../../../../..')
const PLANS = join(ROOT, 'packages/viewer/fixtures/drawings')
const plans = readdirSync(PLANS)
  .filter((name) => name.endsWith('.plan.json'))
  .sort()
  .map((name) => ({ name: name.replace(/\.plan\.json$/, ''), plan: parseFloorPlan(JSON.parse(readFileSync(join(PLANS, name), 'utf8'))) }))

const box = (lines: readonly ViewLine[]) => {
  const xs = lines.flatMap((l) => l.points.map((p) => p[0]))
  const ys = lines.flatMap((l) => l.points.map((p) => p[1]))
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }
}

/** A section line across the building's middle, west to east, looking north. */
function across(plan: FloorPlan): SectionLine {
  const xs = plan.walls.flatMap((w) => [w.start[0], w.end[0]])
  const ys = plan.walls.flatMap((w) => [w.start[1], w.end[1]])
  const y = (Math.min(...ys) + Math.max(...ys)) / 2 + 0.0005
  return { from: { x: Math.min(...xs) - 2, y }, to: { x: Math.max(...xs) + 2, y }, toward: 'left' }
}

describe("the construction set's views asked of the line crate", () => {
  it('reads an id path back as the plan names the part', () => {
    expect(partOf('ground/wall/W3')).toEqual({ floor: 'ground', kind: 'wall', id: 'W3' })
    expect(partOf('first/glass/w-bed')).toEqual({ floor: 'first', kind: 'glass', id: 'w-bed' })
    expect(partOf('figure/room/foyer#middle')).toEqual({ floor: 'figure', kind: 'figure', id: 'room/foyer#middle' })
  })

  it('asks an elevation looking against its side, and a plan looking down through its cut', () => {
    const { plan } = plans[0]!
    const at = viewScene(plan)
    const south = viewAsk(plan, { kind: 'elevation', side: 'south' }, at)
    expect(south.kind).toBe('elevation')
    expect(south.cut).toBeNull()
    const floor = plan.floors![0]!.id
    const level = floorElevations(withPatterns(plan)).floors.get(floor)!.floorLevel
    const ground = viewAsk(plan, { kind: 'plan', floor }, at)
    expect(ground.kind).toBe('plan')
    expect(ground.cut!.toward).toEqual([0, 0, -1])
    expect(ground.cut!.point[2]).toBeCloseTo(level + 1.2, 6)
  })

  it('is named and built when CI asks for it', () => {
    if (REQUIRED) expect(WASM).toBeDefined()
  })

  it.skipIf(WASM === undefined)('draws the axonometric and the obliques to within 0.1 mm of the building as projected', () => {
    const crate = wasmLines()
    const asked: SetView[] = [
      { kind: 'axonometric' },
      { kind: 'axonometric', bearing: 120, down: 30 },
      { kind: 'plan-oblique' },
      { kind: 'plan-oblique', angle: 30, ratio: 0.75 },
      { kind: 'elevation-oblique', side: 'south' },
      { kind: 'elevation-oblique', side: 'east', angle: 30, ratio: 1 },
    ]
    let checked = 0
    for (const { name, plan } of plans) {
      const at = viewScene(plan)
      const [ox, oy, oz] = at.scene.origin
      const points = at.scene.faces.flatMap((f) => f.rings.flat()).map((p) => [p[0] / 1e6 + ox, p[1] / 1e6 + oy, p[2] / 1e6 + oz] as const)
      for (const view of asked) {
        const drawn = drawView(plan, view, crate, { scene: at })
        const b = box(drawn.lines)
        const on = points.map((p) => paperPoint(plan, view, p))
        const want = { x0: Math.min(...on.map((p) => p[0])), x1: Math.max(...on.map((p) => p[0])), y0: Math.min(...on.map((p) => p[1])), y1: Math.max(...on.map((p) => p[1])) }
        for (const k of ['x0', 'x1', 'y0', 'y1'] as const) expect(Math.abs(b[k] - want[k]), `${name} ${JSON.stringify(view)} ${k}`).toBeLessThan(1e-4)
        checked++
      }
    }
    expect(checked).toBe(plans.length * asked.length)
  })

  for (const { name, plan } of plans) {
    it.skipIf(WASM === undefined)(`${name}: stands each view where Grid's own drawing stands`, () => {
      const crate = wasmLines()
      const at = viewScene(plan)
      for (const side of ['north', 'east', 'south', 'west'] as const) {
        const facade = planFacade(withPatterns(plan), side)
        if (facade.extent === null) continue
        const drawn = drawView(plan, { kind: 'elevation', side }, crate, { scene: at })
        const above = drawn.lines.filter((l) => l.points.every((p) => p[1] >= facade.ground.level - 1e-6))
        const b = box(above)
        // The facade's span is the building's, and a pitched roof's drawn projection past the walls
        // where the roof states no overhang, which the model's roof leaves out.
        const projection = limit('facadeRoofProjection') + 1e-3
        expect(b.x0 - facade.extent.u0, `${name} ${side} left`).toBeGreaterThan(-1e-3)
        expect(b.x0 - facade.extent.u0, `${name} ${side} left`).toBeLessThan(projection)
        expect(facade.extent.u1 - b.x1, `${name} ${side} right`).toBeGreaterThan(-1e-3)
        expect(facade.extent.u1 - b.x1, `${name} ${side} right`).toBeLessThan(projection)
        expect(Math.abs(b.y1 - facade.extent.top), `${name} ${side} top`).toBeLessThan(0.01)
      }
      const line = across(plan)
      const section = planSection(withPatterns(plan), line)
      if (section.cut.length > 0) {
        const drawn = drawView(plan, { kind: 'section', line }, crate, { scene: at })
        const cut = drawn.lines.filter((l) => l.kind === 'cut' && ['wall', 'slab', 'roof', 'stair', 'column', 'beam'].includes(l.part.kind))
        const b = box(cut)
        const xs = section.cut.flatMap((piece) => piece.outline.map((p) => p.x))
        expect(Math.abs(b.x0 - Math.min(...xs)), `${name} section left`).toBeLessThan(0.01)
        expect(Math.abs(b.x1 - Math.max(...xs)), `${name} section right`).toBeLessThan(0.01)
      }
      for (const floor of plan.floors ?? []) {
        const drawn = drawView(plan, { kind: 'plan', floor: floor.id }, crate, { scene: at })
        const walls = drawn.lines.filter((l) => l.kind === 'cut' && l.part.kind === 'wall' && l.part.floor === floor.id)
        const ids = new Set(walls.map((l) => l.part.id))
        // Every wall standing on the floor and reaching the cut is cut, unless another floor's slab
        // is cut there too, as a split level's is: then the cut is the slab's where they overlap.
        const slabs = drawn.lines.filter((l) => l.kind === 'cut' && l.part.kind === 'slab' && l.part.floor !== floor.id)
        const slabBox = slabs.length > 0 ? box(slabs) : null
        const underSlab = (x: number, y: number) => slabBox !== null && x >= slabBox.x0 - 0.5 && x <= slabBox.x1 + 0.5 && y >= slabBox.y0 - 0.5 && y <= slabBox.y1 + 0.5
        for (const wall of plan.walls.filter((w) => w.floor === floor.id && (w.height ?? 3) > 1.25)) {
          if (underSlab((wall.start[0] + wall.end[0]) / 2, (wall.start[1] + wall.end[1]) / 2)) continue
          expect(ids.has(wall.id), `${name} ${floor.id} ${wall.id}`).toBe(true)
        }
      }
    })
  }
})
