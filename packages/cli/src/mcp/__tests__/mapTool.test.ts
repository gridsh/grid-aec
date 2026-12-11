import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import { runGrid } from '../../command/main'
import { bench } from './replay/harness'

/**
 * VEW-103: grid_map writes a robot map, an occupancy grid: an image and its YAML per floor, every
 * floor in one frame, into exports/ beside the plan or to out; grid_export format=map writes the
 * same.
 */

const house = JSON.parse(readFileSync(resolve(__dirname, '../../../fixtures/two-floor-house.json'), 'utf8')) as Record<string, unknown>
const flat = JSON.parse(readFileSync(resolve(__dirname, '../../../fixtures/two-bed-flat.json'), 'utf8')) as Record<string, unknown>

describe('grid_map (VEW-103)', () => {
  const b = bench({ 'house.json': house, 'flat.json': flat, 'empty.json': { version: '1', units: 'm', walls: [], rooms: [], openings: [] } })
  afterAll(() => b.close())

  it('writes a PGM and its YAML per floor into exports/, every floor in one frame', async () => {
    const reply = await b.call('grid_map', { plan: 'house.json' })
    expect(reply.isError).toBe(false)
    const data = reply.data as { written: string; format: string; image: string; resolution: number; origin: number[]; widthCells: number; heightCells: number; maps: { floor: string; yaml: string; image: string }[] }
    expect(data).toMatchObject({ written: 'exports/house-map-ground-floor.yaml', format: 'map', image: 'pgm', resolution: 0.05, obstacles: 'fixtures', doors: 'stated' })
    expect(data.maps.map((map) => [map.floor, map.yaml, map.image])).toEqual([
      ['ground', 'exports/house-map-ground-floor.yaml', 'exports/house-map-ground-floor.pgm'],
      ['first', 'exports/house-map-first-floor.yaml', 'exports/house-map-first-floor.pgm'],
    ])
    const yamls = data.maps.map((map) => readFileSync(join(b.folder, map.yaml), 'utf8'))
    const origin = `origin: [${data.origin[0]}, ${data.origin[1]}, 0.0]`
    for (const yaml of yamls) expect(yaml).toContain(origin)
    expect(yamls[0]).toContain('image: "house-map-ground-floor.pgm"')
    const pgm = readFileSync(join(b.folder, data.maps[1]!.image))
    expect(pgm.subarray(0, 3).toString('latin1')).toBe('P5\n')
    expect(pgm.toString('latin1')).toContain(`\n${data.widthCells} ${data.heightCells}\n255\n`)
    expect(reply.text).toContain('An occupancy grid for a robot\'s map')
    expect(reply.text).toContain('every floor in this one frame')
  })

  it('writes one floor as a PNG to out, at the resolution and origin asked', async () => {
    const reply = await b.call('grid_map', { plan: 'house.json', floor: 'first', format: 'png', resolution: 0.1, origin: '-1,-1', obstacles: 'walls', doors: 'closed', out: 'maps/first.yaml' })
    expect(reply.isError).toBe(false)
    expect(reply.data).toMatchObject({ written: 'maps/first.yaml', image: 'png', resolution: 0.1, origin: [-1, -1], obstacles: 'walls', doors: 'closed' })
    const yaml = readFileSync(join(b.folder, 'maps', 'first.yaml'), 'utf8')
    expect(yaml).toContain('image: "first.png"')
    expect(yaml).toContain('resolution: 0.1')
    expect(readFileSync(join(b.folder, 'maps', 'first.png')).subarray(1, 4).toString('latin1')).toBe('PNG')
    expect(reply.text).toContain('Floors not in this map: "ground".')
  })

  it('writes a PNG of one floor into exports/ by default, at the resolution asked', async () => {
    const reply = await b.call('grid_map', { plan: 'house.json', floor: 'ground', format: 'png', resolution: 0.1 })
    expect(reply.isError, reply.text).toBe(false)
    expect(reply.data).toMatchObject({ written: 'exports/house-map-ground-floor.yaml', image: 'png', resolution: 0.1 })
    expect(readFileSync(join(b.folder, 'exports', 'house-map-ground-floor.yaml'), 'utf8')).toContain('resolution: 0.1')
    expect(readFileSync(join(b.folder, 'exports', 'house-map-ground-floor.png')).subarray(1, 4).toString('latin1')).toBe('PNG')
  })

  it('names a plan of one floor without a floor', async () => {
    const reply = await b.call('grid_map', { plan: 'flat.json' })
    expect(reply.data).toMatchObject({ written: 'exports/flat-map.yaml' })
    expect(existsSync(join(b.folder, 'exports', 'flat-map.pgm'))).toBe(true)
  })

  it('refuses a resolution out of range, an origin that is no point or cuts the building, out for every floor and a plan with nothing', async () => {
    expect(await b.call('grid_map', { plan: 'house.json', resolution: 5 })).toMatchObject({ isError: true })
    expect((await b.call('grid_map', { plan: 'house.json', origin: 'here' })).text).toContain('origin "here" is not a point')
    expect((await b.call('grid_map', { plan: 'house.json', origin: '3,3' })).text).toContain('would cut the building off')
    expect((await b.call('grid_map', { plan: 'house.json', obstacles: 'trees' })).text).toContain('obstacles takes one of walls, fixtures')
    expect((await b.call('grid_map', { plan: 'house.json', out: 'maps/all.yaml' })).text).toContain('name one floor')
    expect((await b.call('grid_map', { plan: 'house.json', floor: 'first', out: 'maps/first.pgm' })).text).toContain('does not end in .yaml')
    expect((await b.call('grid_map', { plan: 'empty.json' })).text).toContain('Nothing to map')
  })

  it('is grid_export format=map with its defaults, doors open or closed', async () => {
    const reply = await b.call('grid_export', { plan: 'house.json', format: 'map', doors: 'open' })
    expect(reply.isError).toBe(false)
    expect(reply.data).toMatchObject({ written: 'exports/house-map-ground-floor.yaml', format: 'map', floors: [{ id: 'ground' }, { id: 'first' }] })
    expect((reply.data as { map: { doors: string } }).map.doors).toBe('open')
    expect((await b.call('grid_export', { plan: 'house.json', format: 'map', doors: 'gaps' })).text).toContain('not for a map')
    expect((await b.call('grid_export', { plan: 'house.json', format: 'map', scale: 100 })).text).toContain('scale is not for a map')
  })
})

describe('grid seats (VEW-103)', () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'grid-map-')))
  writeFileSync(join(root, 'house.json'), JSON.stringify(house))
  afterAll(() => rmSync(root, { recursive: true, force: true }))
  async function run(args: string[]): Promise<{ code: number; out: string; err: string }> {
    let out = ''
    let err = ''
    const code = await runGrid(args, { stdout: (data) => { out += String(data) }, stderr: (text) => { err += text }, stdoutIsTerminal: false, cwd: root })
    return { code, out, err }
  }

  it('lists who sits where, and says so when no occupancy file is kept', async () => {
    const done = await run(['seats', 'house.json'])
    expect(done.code).toBe(1)
    expect(done.err).toContain('There is no house.occupancy.json')
    expect((await run(['seats', '--help'])).out).toContain('For a robot map, an occupancy grid, use grid_export with format map.')
  })
})
