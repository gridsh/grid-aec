/**
 * SHT-65 (C35): `grid_takeoff` measures the build-ups a plan states over the parts that take them,
 * each layer at its own thickness, and `grid_check` says when a part is not as thick as its
 * build-up. The two-bed flat, its outside walls 0.3 m and 2.6 m high, one floor under a flat roof.
 * The build-ups are invented: no figure is any standard's.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { bench, type Bench, type Reply } from './replay/harness'

const TWO_BED = JSON.parse(readFileSync(resolve(__dirname, '../../../../floorplan/fixtures/two-bed-flat.json'), 'utf8')) as FloorPlan

const BUILD_UPS = [
  { id: 'ext', name: 'Brick and block', layers: [{ material: 'Brick', thickness: 0.1 }, { material: 'Air', thickness: 0.05, kind: 'cavity' }, { material: 'Mineral wool', thickness: 0.1, kind: 'insulation' }, { material: 'Block', thickness: 0.05 }] },
  { id: 'gs', name: 'Ground slab', layers: [{ material: 'Screed', thickness: 0.05, kind: 'screed' }, { material: 'Polythene', thickness: 0, kind: 'membrane' }, { material: 'Concrete', thickness: 0.2 }] },
  { id: 'roof', name: 'Warm roof', layers: [{ material: 'Board', thickness: 0.15, kind: 'insulation' }, { material: 'Deck', thickness: 0.1 }] },
  { id: 'spare', name: 'Unused', layers: [{ material: 'Timber', thickness: 0.1 }] },
]

const stated = (thick = 0.3): FloorPlan => ({
  ...TWO_BED,
  floors: [{ id: 'ground', name: 'Ground', level: 0, slab: 0.25, slabBuildUp: 'gs', roofBuildUp: 'roof' }],
  walls: TWO_BED.walls.map((w) => (w.kind === 'exterior' ? { ...w, thickness: thick, buildUp: 'ext' } : w)),
  buildUps: BUILD_UPS as FloorPlan['buildUps'],
})

let b: Bench
beforeAll(() => {
  b = bench({ 'flat.json': stated(), 'thick.json': stated(0.35), 'plain.json': TWO_BED })
})
afterAll(() => b.close())

async function ok(tool: string, args: Record<string, unknown>): Promise<Reply> {
  const reply = await b.call(tool, args)
  expect(reply.isError, reply.text).toBe(false)
  return reply
}

interface Run {
  readonly buildUp: string
  readonly total: number
  readonly walls: readonly string[]
  readonly slabFloors: readonly string[]
  readonly roofFloors: readonly string[]
  readonly area: number
  readonly layers: readonly { readonly material: string; readonly kind: string; readonly thickness: number; readonly volume: number }[]
}

describe('the take-off of the build-ups a plan states', () => {
  it('gives each build-up the parts that take it, their area and each layer\'s volume at its own thickness', async () => {
    const reply = await ok('grid_takeoff', { plan: 'flat.json' })
    const runs = (reply.data as { buildUps: Run[] }).buildUps
    expect(runs.map((r) => r.buildUp)).toEqual(['ext', 'gs', 'roof', 'spare'])
    const [ext, gs, roof, spare] = runs as [Run, Run, Run, Run]
    expect(ext.walls).toHaveLength(4)
    expect(ext.total).toBeCloseTo(0.3, 3)
    expect(ext.area).toBeGreaterThan(0)
    expect(ext.layers.map((l) => l.kind)).toEqual(['solid', 'cavity', 'insulation', 'solid'])
    for (const layer of ext.layers) expect(layer.volume).toBeCloseTo(ext.area * layer.thickness, 1)
    expect(gs.slabFloors).toEqual(['ground'])
    expect(gs.layers.find((l) => l.kind === 'membrane')!.volume).toBe(0)
    expect(roof.roofFloors).toEqual(['ground'])
    expect(roof.layers[0]!.volume).toBeCloseTo(roof.area * 0.15, 1)
    expect(spare.area).toBe(0)
    expect(reply.text).toContain('Build-ups the plan states:')
    expect(reply.text).toMatch(/"Brick and block", 0\.30 m thick in all: walls 4; /)
    expect(reply.text).toMatch(/Mineral wool \(insulation\), 0\.10 m: [\d.]+ m³/)
    expect(reply.text).toContain('"Unused", 0.10 m thick in all: no part takes it')
    expect(reply.text).toContain("each layer's volume is that area times the layer's own thickness")
  })

  it('gives them in the CSV too', async () => {
    const reply = await ok('grid_takeoff', { plan: 'flat.json', format: 'csv' })
    expect(reply.text).toMatch(/build-up,Brick and block \(0\.300 m\)/)
    expect(reply.text).toMatch(/layer,"Brick and block: Mineral wool, 0\.100 m, [\d.]+ m3"/)
  })

  it('says nothing of build-ups on a plan that states none', async () => {
    const reply = await ok('grid_takeoff', { plan: 'plain.json' })
    expect(reply.data).not.toHaveProperty('buildUps')
    expect(reply.text).not.toContain('Build-ups')
  })

  it('checks a wall not as thick as its build-up', async () => {
    const reply = await b.call('grid_check', { plan: 'thick.json', full: true })
    expect(reply.text).toContain('Wall "ext-south" is not as thick as its build-up. Fix: Make the part as thick as its build-up')
    expect(reply.text).toContain('[plan/build-up-thickness]')
    const clean = await b.call('grid_check', { plan: 'flat.json', full: true })
    expect(clean.text).not.toContain('plan/build-up-')
  })
})
