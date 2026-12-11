import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { cameraRecord, storedView } from '@ongrid/floorplan/geometry'
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import { openProject } from '../../fs/projectFiles'
import { GRID_TOOLS } from '../../mcp/serveTools'
import { runGrid } from '../main'

/**
 * MOD-4: `grid draw --3d --look presentation` (and `--view`) gives the picture `grid_view kind=3d
 * look=presentation` gives, byte for byte; `--look light` is the look it always had; any other
 * look is refused in one sentence.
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

async function grid(...args: string[]): Promise<{ status: number; err: string }> {
  let err = ''
  const status = await runGrid(args, { stdout: () => undefined, stderr: (text) => (err += text), stdoutIsTerminal: true, cwd: dir })
  return { status, err }
}
const bytes = (name: string): Buffer => readFileSync(join(dir, name))
const tool = async (args: Record<string, unknown>): Promise<Buffer> => {
  const answer = await view.run(args, { project: openProject(dir, dir) })
  return Buffer.from(answer.image!.data)
}

describe('grid draw --3d --look', () => {
  it.each(fixtures)('gives the bytes grid_view kind=3d look=presentation gives, on %s', async (name) => {
    expect((await grid('draw', `${name}.json`, '--3d', '--look', 'presentation', '--out', `${name}.png`)).status).toBe(0)
    expect(bytes(`${name}.png`).equals(await tool({ plan: `${name}.json`, kind: '3d', look: 'presentation' }))).toBe(true)
  })

  it('draws a floor as a cutaway with --floor, as the tool does', async () => {
    expect((await grid('draw', 'two-floor-house.json', '--3d', '--look', 'presentation', '--floor', 'ground', '--out', 'cut.png')).status).toBe(0)
    expect(bytes('cut.png').equals(await tool({ plan: 'two-floor-house.json', kind: '3d', look: 'presentation', floor: 'ground' }))).toBe(true)
    // Not the same picture as the whole building.
    expect(bytes('cut.png').equals(bytes('two-floor-house.png'))).toBe(false)
  })

  it('takes the camera options with it, as the tool does', async () => {
    expect((await grid('draw', 'two-floor-house.json', '--3d', '--look', 'presentation', '--from', 'north-west', '--tilt', '40', '--out', 'cam.png')).status).toBe(0)
    expect(bytes('cam.png').equals(await tool({ plan: 'two-floor-house.json', kind: '3d', look: 'presentation', from: 'north-west', tilt: 40 }))).toBe(true)
  })

  it('draws a saved view in the presentation look with --view, as the tool does', async () => {
    expect((await grid('draw', 'viewed.json', '--view', 'Garden corner', '--look', 'presentation', '--out', 'saved.png')).status).toBe(0)
    expect(bytes('saved.png').equals(await tool({ plan: 'viewed.json', kind: '3d', view: 'Garden corner', look: 'presentation' }))).toBe(true)
    // A look changes the picture.
    expect((await grid('draw', 'viewed.json', '--view', 'Garden corner', '--out', 'plainsaved.png')).status).toBe(0)
    expect(bytes('saved.png').equals(bytes('plainsaved.png'))).toBe(false)
  })

  it('draws a portrait saved view standing up, as the tool does', async () => {
    expect((await grid('draw', 'viewed.json', '--view', 'Tall corner', '--look', 'presentation', '--out', 'tall.png')).status).toBe(0)
    const png = bytes('tall.png')
    // A PNG's size is in its header: 800 wide, 1200 high.
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([800, 1200])
    expect(png.equals(await tool({ plan: 'viewed.json', kind: '3d', view: 'Tall corner', look: 'presentation' }))).toBe(true)
  })

  it('draws light as it always has: the picture with no look', async () => {
    expect((await grid('draw', 'two-floor-house.json', '--3d', '--out', 'plain.png')).status).toBe(0)
    expect((await grid('draw', 'two-floor-house.json', '--3d', '--look', 'light', '--out', 'light.png')).status).toBe(0)
    expect(bytes('light.png').equals(bytes('plain.png'))).toBe(true)
    expect(bytes('light.png').equals(bytes('two-floor-house.png'))).toBe(false)
    expect((await grid('draw', 'viewed.json', '--view', 'Garden corner', '--look', 'light', '--out', 'savedlight.png')).status).toBe(0)
    expect(bytes('savedlight.png').equals(bytes('plainsaved.png'))).toBe(true)
  })

  it('refuses any other look with --3d, in one sentence', async () => {
    for (const look of ['technical', 'working', 'simple', 'large', 'dark', 'sketch']) {
      const run = await grid('draw', 'two-bed-flat.json', '--3d', '--look', look, '--out', 'no.png')
      expect(run.status, look).toBe(2)
      expect(run.err.trim(), look).toBe('grid: --look with --3d or --view takes light or presentation.')
    }
  })

  it('refuses any other look with --view too, in the same sentence', async () => {
    for (const look of ['technical', 'working', 'dark']) {
      const run = await grid('draw', 'viewed.json', '--view', 'Garden corner', '--look', look, '--out', 'no.png')
      expect(run.status, look).toBe(2)
      expect(run.err.trim(), look).toBe('grid: --look with --3d or --view takes light or presentation.')
    }
  })

  it('still refuses presentation for a plan, and says what looks a plan has', async () => {
    const run = await grid('draw', 'two-bed-flat.json', '--look', 'presentation')
    expect(run.status).toBe(2)
    expect(run.err).toContain('use one of working, technical, simple, large')
  })
})
