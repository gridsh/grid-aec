/**
 * SHT-45, as an agent meets it: `grid_view kind=stack` draws the stacking diagram of a mixed-use
 * tower, every floor a band with its area and keys or units, the lift banks beside it, coloured by
 * kind, zone or use; `kind=section` and `kind=facade` take `colour use`; `grid draw --stack` and
 * `--colour use` with `--section` and `--facade` draw the same as files.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { stackTower } from '@ongrid/floorplan/test-support/stackTower'
import { runGrid } from '../../command/main'
import { bench, type Bench, type Reply } from './replay/harness'

let b: Bench
beforeAll(() => {
  b = bench({ 'tower.json': stackTower(), 'empty.json': { version: '1', units: 'm', walls: [], rooms: [], openings: [] } })
})
afterAll(() => b.close())

async function ok(tool: string, args: Record<string, unknown>): Promise<Reply> {
  const reply = await b.call(tool, args)
  expect(reply.isError, reply.text).toBe(false)
  return reply
}

async function grid(...args: string[]): Promise<{ status: number; out: string; err: string }> {
  let out = ''
  let err = ''
  const status = await runGrid(args, { stdout: (text) => (out += text), stderr: (text) => (err += text), stdoutIsTerminal: false, cwd: b.folder })
  return { status, out, err }
}

interface StackData {
  colour: string
  columns: { bands: { floor: string; bottom: number; top: number; count: { what: string; n: number } | null; parts: { key: string }[] }[] }[]
  banks: { lifts: number; floors: string[] }[]
  totals: { keys: number; units: number }
}

describe('grid_view kind=stack', () => {
  it('draws every floor as a band with its area and keys or units, and the lift banks', async () => {
    const reply = await ok('grid_view', { plan: 'tower.json', kind: 'stack' })
    expect(reply.image).toBe(true)
    expect(reply.data!['kind']).toBe('stack')
    const stack = reply.data!['stack'] as StackData
    expect(stack.colour).toBe('kind')
    expect(stack.columns[0]!.bands.map((band) => band.floor)).toEqual(['b1', 'gf', 'h1', 'h2', 'h3', 'f1', 'f2'])
    expect(stack.columns[0]!.bands.map((band) => band.parts[0]?.key)).toEqual(['parking', 'shop', 'hotel', 'hotel', 'hotel', 'flats', 'flats'])
    expect(stack.banks.map((bank) => bank.lifts)).toEqual([2, 1])
    expect(stack.totals).toMatchObject({ keys: 12, units: 4 })
    expect(reply.text).toContain('Stacking diagram, working')
    expect(reply.text).toContain('"Hotel 1" (h1) at +3.250, 3.25 m floor to floor')
    expect(reply.text).toContain('4 keys')
    expect(reply.text).toContain('Lift bank of 2 lifts, from "b1" to "f2"')
  })

  it('colours by zone and by use, and writes an svg', async () => {
    const zone = await ok('grid_view', { plan: 'tower.json', kind: 'stack', colour: 'zone', out: 'stack.svg' })
    expect((zone.data!['stack'] as StackData).columns[0]!.bands.find((band) => band.floor === 'f1')!.parts.map((p) => p.key)).toEqual(['Residential', ''])
    const svg = readFileSync(join(b.folder, 'exports', 'stack.svg'), 'utf8')
    expect(svg).toContain('data-part="stack-band"')
    expect(svg).toContain('Zone: Residential')
    const use = await ok('grid_view', { plan: 'tower.json', kind: 'stack', colour: 'use' })
    expect(use.text).toContain("coloured by each room's use")
  })

  it('refuses a colour it does not draw, another kind\'s arguments, and a plan with nothing drawn', async () => {
    const colour = await b.call('grid_view', { plan: 'tower.json', kind: 'stack', colour: 'department' })
    expect(colour.isError).toBe(true)
    expect(colour.text).toContain('kind=stack takes colour kind, zone, use')
    const floor = await b.call('grid_view', { plan: 'tower.json', kind: 'stack', floor: 'h1' })
    expect(floor.isError).toBe(true)
    expect(floor.text).toContain('kind=stack takes look, colour, not floor')
    const empty = await b.call('grid_view', { plan: 'empty.json', kind: 'stack' })
    expect(empty.isError).toBe(true)
  })
})

describe('colour use on a section and a facade', () => {
  it('fills a section\'s rooms and a facade\'s faces by use, and refuses any other colour', async () => {
    const section = await ok('grid_view', { plan: 'tower.json', kind: 'section', cut: { from: [6, -2], to: [6, 12] }, colour: 'use', out: 'section-use-view.svg' })
    expect(section.text).toContain('Each room cut is filled by its use')
    expect(readFileSync(join(b.folder, 'exports', 'section-use-view.svg'), 'utf8')).toContain('section-room-use')
    const facade = await ok('grid_view', { plan: 'tower.json', kind: 'facade', side: 'south', colour: 'use' })
    expect(facade.text).toContain('Each face is tinted by the use of the room behind its wall')
    const other = await b.call('grid_view', { plan: 'tower.json', kind: 'facade', side: 'south', colour: 'department' })
    expect(other.isError).toBe(true)
    expect(other.text).toContain('kind=facade takes colour use')
  })
})

describe('grid draw --stack, and --colour use with --section and --facade', () => {
  it('draws the stacking diagram as a file, by the colour asked', async () => {
    const drawn = await grid('draw', 'tower.json', '--stack', '--colour', 'zone', '--out', 'stack-zone.svg')
    expect(drawn.status, drawn.err).toBe(0)
    const svg = readFileSync(join(b.folder, 'stack-zone.svg'), 'utf8')
    expect(svg).toContain('Stacking diagram by zone')
    expect(svg).toContain('data-part="stack-lifts"')
  })

  it('refuses what does not go with a stack, and a colour it does not draw', async () => {
    const floor = await grid('draw', 'tower.json', '--stack', '--floor', 'h1')
    expect(floor.status).not.toBe(0)
    expect(floor.err).toContain('--floor does not go with --stack')
    const colour = await grid('draw', 'tower.json', '--stack', '--colour', 'finish')
    expect(colour.status).not.toBe(0)
    expect(colour.err).toContain('use kind, zone or use')
  })

  it('fills a section and a facade by use, where --colour was refused before', async () => {
    const section = await grid('draw', 'tower.json', '--section', '6,-2:6,12', '--colour', 'use', '--out', 'section-use.svg')
    expect(section.status, section.err).toBe(0)
    expect(readFileSync(join(b.folder, 'section-use.svg'), 'utf8')).toContain('data-part="section-room-use"')
    const facade = await grid('draw', 'tower.json', '--facade', 'south', '--colour', 'use', '--out', 'facade-use.svg')
    expect(facade.status, facade.err).toBe(0)
    expect(readFileSync(join(b.folder, 'facade-use.svg'), 'utf8')).toContain('Room: retail')
    const finish = await grid('draw', 'tower.json', '--facade', 'south', '--colour', 'finish')
    expect(finish.status).not.toBe(0)
    expect(finish.err).toContain('is not a way Grid colours a section or a facade')
  })
})
