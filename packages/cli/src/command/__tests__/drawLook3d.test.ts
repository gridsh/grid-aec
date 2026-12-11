import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { cameraRecord, storedView } from '@ongrid/floorplan/geometry'
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import { openProject } from '../../fs/projectFiles'
import { GRID_TOOLS } from '../../mcp/serveTools'

/**
 * MOD-4: `grid_view kind=3d look=presentation` draws a picture of its own, for a floor cut away, a
 * camera and a saved view too, and a portrait saved view stands up at 800 by 1200. The looks the
 * tool refuses are in presentationView.test.ts.
 */

const fixtures = ['two-bed-flat', 'two-floor-house', 'tiny-loft', 'bathrooms-through-study', 'front-door-into-bedroom']
const FIXTURES = resolve(__dirname, '../../../fixtures')
const view = GRID_TOOLS.find((t) => t.name === 'grid_view')!
let dir: string

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'grid-draw-look-'))
  for (const name of fixtures) writeFileSync(join(dir, `${name}.json`), readFileSync(join(FIXTURES, `${name}.json`)))
  // A plan with a saved view, for --view.
  const plan = parseFloorPlan(JSON.parse(readFileSync(join(FIXTURES, 'two-floor-house.json'), 'utf8')))
  const saved = storedView('Garden corner', cameraRecord(plan, { target: { room: null, point: [4, 3, 1.3] }, bearing: 200, tilt: 25, distance: 14, focalLength: 35, cut: null }))
  // And one framed in portrait, for the size a portrait still is drawn at.
  const upright = storedView('Tall corner', cameraRecord(plan, { target: { room: null, point: [4, 3, 1.3] }, bearing: 200, tilt: 25, distance: 14, focalLength: 35, cut: null, aspectRatio: 0.6 }))
  writeFileSync(join(dir, 'viewed.json'), JSON.stringify({ ...JSON.parse(readFileSync(join(FIXTURES, 'two-floor-house.json'), 'utf8')), views: [saved, upright] }))
})
afterAll(() => rmSync(dir, { recursive: true, force: true }))

const tool = async (args: Record<string, unknown>): Promise<Buffer> => {
  const answer = await view.run(args, { project: openProject(dir, dir) })
  return Buffer.from(answer.image!.data)
}

describe('grid_view kind=3d look=presentation', () => {
  it.each(fixtures)('draws a picture other than the working model, on %s', async (name) => {
    const shown = await tool({ plan: `${name}.json`, kind: '3d', look: 'presentation' })
    expect(shown.subarray(1, 4).toString('latin1')).toBe('PNG')
    expect(shown.equals(await tool({ plan: `${name}.json`, kind: '3d' }))).toBe(false)
  })

  it('draws a floor as a cutaway with floor, other than the whole building', async () => {
    const cut = await tool({ plan: 'two-floor-house.json', kind: '3d', look: 'presentation', floor: 'ground' })
    expect(cut.equals(await tool({ plan: 'two-floor-house.json', kind: '3d', look: 'presentation' }))).toBe(false)
  })

  it('takes the camera options with it', async () => {
    const turned = await tool({ plan: 'two-floor-house.json', kind: '3d', look: 'presentation', from: 'north-west', tilt: 40 })
    expect(turned.equals(await tool({ plan: 'two-floor-house.json', kind: '3d', look: 'presentation' }))).toBe(false)
    expect(turned.equals(await tool({ plan: 'two-floor-house.json', kind: '3d', look: 'presentation', from: 'north-west', tilt: 40 }))).toBe(true)
  })

  it('draws a saved view in the presentation look, other than in the working look', async () => {
    const saved = await tool({ plan: 'viewed.json', kind: '3d', view: 'Garden corner', look: 'presentation' })
    expect(saved.equals(await tool({ plan: 'viewed.json', kind: '3d', view: 'Garden corner' }))).toBe(false)
  })

  it('draws a portrait saved view standing up', async () => {
    const png = await tool({ plan: 'viewed.json', kind: '3d', view: 'Tall corner', look: 'presentation' })
    // A PNG's size is in its header: 800 wide, 1200 high.
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([800, 1200])
  })
})
