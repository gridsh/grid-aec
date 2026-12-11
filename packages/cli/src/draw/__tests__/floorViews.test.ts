/**
 * VEW-122: floor views: a named view of one floor with its own annotations and a turn, saved
 * beside the plan by grid_save_view, drawn by drawFile and printed by grid sheet --view.
 */
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { deepFreeze } from '@ongrid/floorplan/geometry/kept'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { drawFile } from '../../command/draw'
import { runGrid } from '../../command/main'
import { loadPlan } from '../../command/plan'
import { openProject } from '../../fs/projectFiles'
import { bench, type Bench } from '../../mcp/__tests__/replay/harness'
import { checkFloorViewDraw, findFloorView, floorViewOf, floorViewProblem, floorViewsFileOf, readFloorViews, turnedTransform, viewedPlan, writeFloorViews } from '../floorViews'

const house = (): FloorPlan => ({
  ...(JSON.parse(readFileSync(resolve(__dirname, '../../../fixtures/two-floor-house.json'), 'utf8')) as FloorPlan),
  north: 20,
  annotations: [
    { id: 'here-a', kind: 'tag', text: 'You are here A', at: [1, 1] },
    { id: 'here-b', kind: 'tag', text: 'You are here B', at: [2, 2] },
  ],
  sketch: [{ id: 'exit-route', kind: 'line', category: 'route', points: [[1, 1], [3, 1]] }],
})

const made: string[] = []
afterAll(() => {
  for (const path of made) rmSync(path, { recursive: true, force: true })
})

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'grid-floor-views-'))
  made.push(dir)
  writeFileSync(join(dir, 'house.json'), `${JSON.stringify(house())}\n`)
  return dir
}

async function grid(dir: string, ...args: string[]): Promise<{ status: number; out: string; err: string }> {
  let out = ''
  let err = ''
  const status = await runGrid(args, { stdout: (data) => (out += typeof data === 'string' ? data : `<${data.length} bytes>`), stderr: (text) => (err += text), stdoutIsTerminal: false, cwd: dir })
  return { status, out, err }
}

describe('the file of floor views beside the plan', () => {
  it('is named after the plan', () => {
    expect(floorViewsFileOf('plans/house.json')).toBe(join('plans', 'house.floor-views.json'))
  })

  it('reads a view, its turn from 0 up to 360, and drops what is not one', () => {
    expect(floorViewOf({ name: ' Stair A ', floor: 'ground', turn: -90 })).toEqual({ name: 'Stair A', floor: 'ground', turn: 270 })
    expect(floorViewOf({ name: 'A', floor: 'ground', annotations: ['x', 'x'] })).toEqual({ name: 'A', floor: 'ground', annotations: ['x'], turn: 0 })
    expect(floorViewOf({ name: '', floor: 'ground' })).toBeNull()
    expect(floorViewOf({ name: 'A', floor: 'ground', turn: 'up' })).toBeNull()
    expect(floorViewOf({ name: 'A', floor: 'ground', annotations: [3] })).toBeNull()
  })

  it('writes the views and reads them back, and takes the file away when none is left', () => {
    const dir = folder()
    const project = openProject(dir, dir, 'project')
    writeFloorViews(project, 'house.json', [{ name: 'Stair A', floor: 'ground', annotations: ['here-a'], turn: 90 }])
    expect(readFloorViews(project, 'house.json')).toEqual({ file: 'house.floor-views.json', views: [{ name: 'Stair A', floor: 'ground', annotations: ['here-a'], turn: 90 }], problem: null })
    writeFloorViews(project, 'house.json', [])
    expect(existsSync(join(dir, 'house.floor-views.json'))).toBe(false)
  })

  it('reads a broken file as holding none, and says why without quoting it', () => {
    const dir = folder()
    writeFileSync(join(dir, 'house.floor-views.json'), '{ not json')
    const read = readFloorViews(openProject(dir, dir, 'project'), 'house.json')
    expect(read.views).toEqual([])
    expect(read.problem).toBe('house.floor-views.json is not JSON')
  })
})

describe('the plan a floor view draws', () => {
  it('keeps only the annotations and sketch items named, and never changes the plan', () => {
    const plan = deepFreeze(house())
    const viewed = viewedPlan(plan, { annotations: ['here-a'] })
    expect(viewed.annotations?.map((note) => note.id)).toEqual(['here-a'])
    expect(viewed.sketch).toBeUndefined()
    expect(plan.annotations).toHaveLength(2)
    expect(viewedPlan(plan, {})).toBe(plan)
    expect(viewedPlan(plan, { annotations: [] }).annotations).toBeUndefined()
  })

  it('names a floor or an id the plan does not have', () => {
    const plan = house()
    expect(floorViewProblem(plan, { floor: 'ground', annotations: ['here-a', 'exit-route'] }, ['ground', 'first'])).toBeNull()
    expect(floorViewProblem(plan, { floor: 'roof' }, ['ground', 'first'])).toContain('"roof" is not a floor')
    expect(floorViewProblem(plan, { floor: 'ground', annotations: ['nope'] }, ['ground', 'first'])).toContain('"nope"')
  })

  it('turns a picture\'s pixels back to plan metres', () => {
    const plain = { space: 'plan' as const, coefficients: [0.01, 0, 0, -0.01, 0, 10] as const, area: { x: 0, y: 0, width: 1000, height: 1000 } }
    const turned = turnedTransform(plain, { x: 5, y: 5 }, 90)
    // The pixel at the turned picture's top left reads, turned back a quarter, as the plan's top right.
    const [a, b, c, d, e, f] = turned.coefficients
    const at = (px: number, py: number): [number, number] => [a * px + b * py + e, c * px + d * py + f]
    expect(at(0, 0)[0]).toBeCloseTo(10, 6)
    expect(at(0, 0)[1]).toBeCloseTo(10, 6)
  })
})

describe('grid_save_view with floor', () => {
  let b: Bench
  beforeAll(() => {
    b = bench({ 'house.json': house() })
  })
  afterAll(() => b.close())

  it('saves a floor view beside the plan, never in it, and takes it out', async () => {
    const before = readFileSync(join(b.folder, 'house.json'), 'utf8')
    const saved = await b.call('grid_save_view', { plan: 'house.json', name: 'Stair A', floor: 'ground', annotations: ['here-a', 'exit-route'], turn: 90 })
    expect(saved.isError, saved.text).toBe(false)
    expect(saved.data!['floorView']).toEqual({ name: 'Stair A', floor: 'ground', annotations: ['here-a', 'exit-route'], turn: 90 })
    expect(readFileSync(join(b.folder, 'house.json'), 'utf8')).toBe(before)
    const file = JSON.parse(readFileSync(join(b.folder, 'house.floor-views.json'), 'utf8')) as { views: unknown[] }
    expect(file.views).toHaveLength(1)

    const again = await b.call('grid_save_view', { plan: 'house.json', name: 'stair a', floor: 'ground' })
    expect(again.isError).toBe(true)
    expect(again.text).toContain('replace=true')

    const gone = await b.call('grid_save_view', { plan: 'house.json', name: 'Stair A', remove: true })
    expect(gone.isError, gone.text).toBe(false)
    expect(gone.data!['removed']).toBe(true)
    expect(existsSync(join(b.folder, 'house.floor-views.json'))).toBe(false)
  })

  it('refuses an id or a floor the plan does not have, and annotations without a floor', async () => {
    const unknown = await b.call('grid_save_view', { plan: 'house.json', name: 'X', floor: 'ground', annotations: ['nope'] })
    expect(unknown.isError).toBe(true)
    expect(unknown.text).toContain('"nope"')
    const noFloor = await b.call('grid_save_view', { plan: 'house.json', name: 'X', turn: 90 })
    expect(noFloor.isError).toBe(true)
    expect(noFloor.text).toContain('pass floor')
    const both = await b.call('grid_save_view', { plan: 'house.json', name: 'X', floor: 'ground', camera: {} })
    expect(both.isError).toBe(true)
  })
})

describe('drawing a floor view, and grid sheet --view with one', () => {
  let dir: string
  beforeEach(() => {
    dir = folder()
    writeFileSync(join(dir, 'house.floor-views.json'), JSON.stringify({ version: '1', views: [{ name: 'Stair A', floor: 'ground', annotations: ['here-a'], turn: 90 }, { name: 'Flat', floor: 'first', turn: 0 }] }))
  })

  /** Draws the floor view of a name, as the drawing of a saved floor view does. */
  async function drawn(name: string, png = false) {
    const project = openProject(dir, dir)
    const view = findFloorView(readFloorViews(project, 'house.json').views, name)!
    return drawFile(loadPlan(project, 'house.json'), { png, floorView: view }, 1, 'working', project)
  }

  it('draws the floor turned, with only its annotations, its text upright', async () => {
    const svg = (await drawn('stair a')).file as string
    expect(svg).toContain('<svg')
    expect(svg).toContain('data-part="turned" transform="rotate(-90 ')
    expect(svg).toContain('You are here A')
    expect(svg).not.toContain('You are here B')
    expect(svg).toMatch(/<text [^>]*transform="[^"]*rotate\(90 /)
  })

  it('draws a view of no turn as the floor it names, and gives a turned pixel map for a PNG', async () => {
    expect((await drawn('Flat')).file as string).not.toContain('data-part="turned"')
    const png = await drawn('Stair A', true)
    expect(Buffer.from(png.file as Uint8Array).subarray(1, 4).toString('latin1')).toBe('PNG')
    const [a, , c] = png.pixelToMetres!.coefficients
    // A quarter turn: the pixel's x runs along the plan's y.
    expect(Math.abs(a!)).toBeLessThan(1e-9)
    expect(Math.abs(c!)).toBeGreaterThan(0)
  })

  it('refuses a floor beside a floor view', () => {
    expect(() => checkFloorViewDraw({ png: false, floor: 'first' })).toThrow('leave --floor out')
  })

  it('prints the floor view at a true scale, turned, with north turned with it', async () => {
    const printed = await grid(dir, 'sheet', 'house.json', '--view', 'Stair A', '--out', 'stair.pdf', '--date', '2026-01-31')
    expect(printed.status, printed.err).toBe(0)
    const svg = readFileSync(join(dir, 'stair.svg'), 'utf8')
    expect(svg).toContain('data-part="turned"')
    expect(svg).toContain('You are here A')
    expect(svg).not.toContain('You are here B')
    const refused = await grid(dir, 'sheet', 'house.json', '--view', 'Nowhere', '--out', 'x.pdf')
    expect(refused.status).not.toBe(0)
    expect(refused.err).toContain('"Stair A"')
  })
})
