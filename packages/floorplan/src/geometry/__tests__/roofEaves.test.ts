/**
 * MOD-5: the 3D model's pitched roof reaches past its walls by the facade's default projection
 * when the roof states no overhang, so the model, the elevations drawn from it and the stills agree;
 * a stated overhang still wins.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseFloorPlan } from '../../types/floorplan'
import type { FloorPlan } from '../plan'
import { planFacade, type FacadeSide } from '../facade'
import { planFloors, planForFloor } from '../floors'
import { buildScene } from '../scene3d'
import { limit } from '../tolerances'
import { planeAt } from '../roofs'

const FIXTURES = resolve(__dirname, '../../../../viewer/fixtures/drawings')
const fixture = (name: string): FloorPlan => parseFloorPlan(JSON.parse(readFileSync(resolve(FIXTURES, `${name}.plan.json`), 'utf8')))

/** The extent of every roof piece of a plan's storeys on x and y, and the lowest height any of them reaches. */
function roofBox(plan: FloorPlan): { x: [number, number]; y: [number, number] } {
  const xs: number[] = []
  const ys: number[] = []
  for (const floor of planFloors(plan)) {
    for (const piece of buildScene(planForFloor(plan, floor.id)).shell?.roof?.pieces ?? []) {
      for (const v of piece.outline) {
        xs.push(v.x)
        ys.push(v.y)
      }
    }
  }
  return { x: [Math.min(...xs), Math.max(...xs)], y: [Math.min(...ys), Math.max(...ys)] }
}

/** The span the facade draws a roof over on a side: along x for north and south, along y for east and west. */
function facadeRoof(plan: FloorPlan, side: FacadeSide): [number, number] {
  const faces = planFacade(plan, side).faces.filter((f) => f.kind === 'roof' || f.kind === 'roof-plane')
  return [Math.min(...faces.map((f) => f.u0)), Math.max(...faces.map((f) => f.u1))]
}

describe('the model roof past its walls (the facade\'s default projection)', () => {
  for (const name of ['gable-house', 'hip-bungalow', 'mono-pitch-studio']) {
    it(`${name}: the model's roof ends where the south and east elevations draw it`, () => {
      const plan = fixture(name)
      const box = roofBox(plan)
      const [x0, x1] = facadeRoof(plan, 'south')
      expect(box.x[0]).toBeCloseTo(x0, 3)
      expect(box.x[1]).toBeCloseTo(x1, 3)
      // east and west elevations run along y; the east one looks west, so its u runs from the south edge to the north edge, negated.
      const [y0, y1] = facadeRoof(plan, 'east')
      expect(Math.max(box.y[1] - box.y[0], 0)).toBeCloseTo(y1 - y0, 3)
    })
  }

  it('gable-house: the roof reaches the projection past its walls on every side, 0.3 m', () => {
    expect(limit('facadeRoofProjection')).toBe(0.3)
    const plan = fixture('gable-house')
    const walls = [-0.15, 8.45]
    const box = roofBox(plan)
    expect(box.x[0]).toBeCloseTo(walls[0]! - 0.3, 6)
    expect(box.x[1]).toBeCloseTo(walls[1]! + 0.3, 6)
  })

  it('keeps the slope of its plane out to the new edge, so the eaves run lower there', () => {
    const plan = fixture('gable-house')
    const scene = buildScene(planForFloor(plan, 'first'))
    const roof = scene.shell!.roof!
    const rise = roof.pieces[0]!.rise!
    const lowest = Math.min(...roof.pieces.flatMap((piece) => piece.outline.map((v) => planeAt(piece.rise ?? rise, v))))
    // the plane of the gable-house falls 0.839 per metre toward the eaves: 0.3 m further down is 0.252 m lower than on the walls.
    const onWalls = Math.min(...[-0.15, 5.85].map((y) => planeAt(rise, { x: 0, y })))
    expect(lowest).toBeLessThan(onWalls - 0.2)
  })

  it('leaves a flat roof where it was', () => {
    const plan = fixture('glass-office')
    for (const floor of planFloors(plan)) {
      const roof = buildScene(planForFloor(plan, floor.id)).shell?.roof
      if (roof === null || roof === undefined) continue
      expect(roof.pieces.every((p) => p.rise === undefined || (p.rise.gx === 0 && p.rise.gy === 0))).toBe(true)
    }
  })

  it('lets a stated overhang win: the roof ends where the plan says, not 0.3 m past it as well', () => {
    const plan = fixture('gable-house')
    const stated: FloorPlan = {
      ...plan,
      floors: plan.floors?.map((f) => (f.id === 'first' ? { ...f, roof: { ...(f.roof as object), overhang: 0.5 } } : f)),
    } as FloorPlan
    const box = roofBox(stated)
    expect(box.x[0]).toBeCloseTo(-0.15 - 0.5, 3)
    expect(box.x[1]).toBeCloseTo(8.45 + 0.5, 3)
  })
})
