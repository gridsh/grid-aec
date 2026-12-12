/**
 * MOD-2: the 3D view draws every kind of site thing in a look of its own, and the site plan
 * drawing is the same, byte for byte, whatever the 3D does with the same plan.
 */
import { createHash } from 'crypto'
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { describe, expect, it } from 'vitest'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { SITE_THING_SHAPES, type SiteThing } from '@ongrid/floorplan/types/floorplan'
import { SITE_BLOCK_KINDS, SITE_THING_PARTS } from '@ongrid/floorplan/geometry'
import { exportPlan } from '@ongrid/floorplan/export'
import { pictureToSvg, planPicture } from '../../picture'
import { sitePlanPicture } from '../../picture/sitePlan'
import { buildingGround, buildingLayout } from '../building'
import { SITE_LOOK, siteGeometries } from '../Site3D'

const flat = JSON.parse(readFileSync(resolve(__dirname, '../../../../cli/fixtures/two-bed-flat.json'), 'utf8')) as FloorPlan
const KINDS = Object.keys(SITE_THING_SHAPES) as SiteThing['kind'][]

/** One thing of each kind, named by its kind, each in its own place. */
function thingOf(kind: SiteThing['kind'], i: number): SiteThing {
  const x = 20 + (i % 6) * 12
  const y = -40 + Math.floor(i / 6) * 12
  const shape = SITE_THING_SHAPES[kind]
  const id = `t-${kind}`
  if (shape === 'point') return { id, kind, at: [x, y] } as SiteThing
  if (shape === 'line') return { id, kind, points: kind === 'gate' ? [[x, y], [x + 2, y]] : [[x, y], [x + 8, y]] } as SiteThing
  if (shape === 'strip') return { id, kind, points: [[x, y], [x + 8, y]], width: 3 } as SiteThing
  return { id, kind, points: [[x, y], [x + 6, y], [x + 6, y + 4], [x, y + 4]] } as SiteThing
}

const everyKind = (): FloorPlan => ({ ...flat, site: { ground: 0, boundary: [[-10, -50], [100, -50], [100, 30], [-10, 30]], things: KINDS.map(thingOf) } }) as FloorPlan

describe('the 3D view\'s look for each kind of site thing', () => {
  it('has a look for every kind of block, each in a colour of its own', () => {
    for (const kind of SITE_BLOCK_KINDS) expect(SITE_LOOK[kind], kind).toBeDefined()
    const colours = SITE_BLOCK_KINDS.map((kind) => SITE_LOOK[kind].color)
    expect(new Set(colours).size).toBe(colours.length)
  })

  it('makes a geometry for every block of a site with every kind, standing on its own height', () => {
    const plan = everyKind()
    const site = buildingGround(plan, buildingLayout(plan, null)).site
    const kinds = new Set(site.map((b) => b.kind))
    for (const kind of KINDS) for (const part of SITE_THING_PARTS[kind]) expect(kinds.has(part), `${kind}: ${part}`).toBe(true)
    const parts = siteGeometries(site)
    expect(parts).toHaveLength(site.length)
    for (const part of parts) {
      part.geometry.computeBoundingBox()
      expect(part.geometry.boundingBox!.max.y).toBeCloseTo(part.block.top, 5)
      part.geometry.dispose()
    }
  })
})

describe('the site plan drawing', () => {
  it('is the same bytes before and after the plan is drawn in 3D and written to a GLB, for a site with every kind', () => {
    const plan = everyKind()
    const before = [pictureToSvg(planPicture(plan)), pictureToSvg(sitePlanPicture(plan))]
    const text = JSON.stringify(plan)
    buildingGround(plan, buildingLayout(plan, null))
    exportPlan(plan, 'glb', { projectName: 'Plot' })
    expect(JSON.stringify(plan)).toBe(text)
    expect([pictureToSvg(planPicture(plan)), pictureToSvg(sitePlanPicture(plan))]).toEqual(before)
    // It draws every kind of thing, by its own part.
    expect(before[1]!.length).toBeGreaterThan(1000)
  })

  it('is the bytes it was before the 3D drew every kind: two known answers, taken from the drawing as it stood on main', () => {
    const plan = everyKind()
    const sha = (text: string): string => createHash('sha256').update(text).digest('hex')
    // FIX-3: the plan's bytes changed with its dimension chains alone: figures that add up, and led out.
    // SHT-92: and again with its walls chains alone, each partition marked at both its faces.
    expect([sha(pictureToSvg(planPicture(plan))), sha(pictureToSvg(sitePlanPicture(plan)))]).toEqual(['60858d82693a4c8f36e8109a9f926d6ad3b72dea2e9aef1ef370b929fcf658ff', '38d1516b0c8b4eaceffe5376c4e4ae907d159c143a4ad75a9715038f4a84b29a'])
  })

  it('never reads the 3D site: the drawing\'s own files import neither it nor the view', () => {
    const files = ['../../picture/site.ts', '../../picture/sitePlan.ts']
    for (const file of files) {
      const text = readFileSync(resolve(__dirname, file), 'utf8')
      expect(text, file).not.toMatch(/siteScene|Site3D|canvas3d/)
    }
  })
})
