/**
 * CMD-146: every answer short by default, the details on request. The text of an answer is at most
 * five lines unless the call gives `detail: true` (`--detail` on the command line); the data is the
 * same either way, field for field. The closing line about the answer's language is said once a
 * session.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import { runRead } from '../../command/read'
import { GRID_TOOLS } from '../serveTools'
import { SHORT_LINES } from '../shortText'
import { allArgs, toolDefinition, type ArgSpec } from '../toolkit'
import { bench, type Bench } from './replay/harness'

const SAMPLES = resolve(__dirname, '../../../../../docs/samples')
const sample = (name: string): unknown => JSON.parse(readFileSync(resolve(SAMPLES, `${name}.json`), 'utf8'))
const lines = (text: string): string[] => text.split('\n')

/**
 * A loft with exactly two lines to look at, a wall whose kind differs from its floor's
 * (wall/kind-differs) and an upper floor no stair reaches (floor/no-stair), its window moved off its
 * door so no third note joins them.
 */
const LOFT = JSON.parse(
  readFileSync(resolve(__dirname, '../../../fixtures/tiny-loft.json'), 'utf8').replace('"id": "ground-w-l2", "wall": "ground-ext-south", "type": "window", "offset": 0.657', '"id": "ground-w-l2", "wall": "ground-ext-south", "type": "window", "offset": 0.257')
) as unknown

const benches: Bench[] = []
function shortBench(plans: Record<string, unknown>): Bench {
  const b = bench(plans, true, { short: true, layout: true })
  benches.push(b)
  return b
}
afterAll(() => {
  for (const b of benches) b.close()
})

/** Each tool's arguments: the plan, and its first example of each argument it needs. */
function argsFor(tool: (typeof GRID_TOOLS)[number]): Record<string, unknown> {
  const specs = allArgs(tool)
  const args: Record<string, unknown> = Object.hasOwn(specs, 'plan') ? { plan: 'plan.json' } : {}
  for (const [name, spec] of Object.entries(specs)) if (spec.required === true && name !== 'plan') args[name] = (spec as ArgSpec & { examples: readonly unknown[] }).examples[0]
  return args
}

describe('grid_areas on the sample house (CMD-146)', () => {
  it('gives the rooms counted and the totals in three lines, the net as the data holds it', async () => {
    const b = shortBench({ 'plan.json': sample('house') })
    const short = await b.call('grid_areas', { plan: 'plan.json' })
    expect(short.isError).toBe(false)
    // 6 rooms on each of its 2 floors; the net 113.06 m², gross 124.74 and 144.42 m² (docs/samples/house.rooms).
    expect(short.data?.['net']).toBe(113.06)
    expect(lines(short.text)).toEqual([
      'Rooms measured: 12, on 2 floor(s).',
      'Net: 113.06 m². Gross internal: 124.74 m². Gross external: 144.42 m².',
      "detail=true gives each room's line, each floor's figures and the rule each figure follows.",
    ])
  })

  it('gives every room its line with detail: true', async () => {
    const b = shortBench({ 'plan.json': sample('house') })
    const full = await b.call('grid_areas', { plan: 'plan.json', detail: true })
    expect(full.text).toContain('  "Living room" (living): 4.20 m × 4.60 m, 19.32 m²')
    expect(full.text).toContain('  "Study" (study): 2.00 m × 2.10 m, 4.20 m²')
    const floors = full.data?.['floors'] as { rooms: { name: string }[] }[]
    const rooms = floors.flatMap((floor) => floor.rooms)
    expect(rooms).toHaveLength(12)
    for (const room of rooms) expect(lines(full.text).some((line) => line.startsWith(`  "${room.name}" (`)), room.name).toBe(true)
  })
})

describe('grid_describe on the sample house (CMD-146)', () => {
  it('gives its PLAN line and its CHECKS line, the rooms with detail: true', async () => {
    const b = shortBench({ 'plan.json': sample('house') })
    const short = lines((await b.call('grid_describe', { plan: 'plan.json' })).text)
    const full = lines((await b.call('grid_describe', { plan: 'plan.json', detail: true })).text).filter((line) => line.trim() !== '')
    expect(short).toHaveLength(3)
    expect(short[0]).toMatch(/^PLAN 2 floors, 12 rooms \(2 bedrooms, 1 bathroom\), 119\.86 m2 inside/)
    expect(short[1]).toMatch(/^CHECKS /)
    expect(short[2]).toBe(`… and ${full.length - 2} more lines: detail=true gives them.`)
    expect(full.some((line) => line.startsWith('bed1 "Bedroom 1" bedroom 4.2x4.6'))).toBe(true)
  })
})

describe('grid_check on a plan with two lines to look at (CMD-146)', () => {
  it('says 2 in its first line and names the codes only with detail: true', async () => {
    const b = shortBench({ 'plan.json': LOFT })
    const short = await b.call('grid_check', { plan: 'plan.json' })
    expect(short.data?.['count']).toBe(2)
    const [first] = lines(short.text)
    expect(first).toBe('To look at: 2 (1 worth a look, 1 finding). Checks run: 4.')
    expect(lines(short.text)).toHaveLength(2)
    expect(short.text).not.toContain('wall/kind-differs')
    expect(short.text).not.toContain('floor/no-stair')
    const full = await b.call('grid_check', { plan: 'plan.json', detail: true })
    expect(full.text).toContain('wall/kind-differs')
    expect(full.text).toContain('floor/no-stair')
  })
})

describe('every tool short by default (CMD-146)', () => {
  it(`answers in at most ${SHORT_LINES} lines on the three sample plans`, async () => {
    let answered = 0
    for (const name of ['house', 'flat', 'open-plan']) {
      for (const tool of GRID_TOOLS) {
        const b = bench({ 'plan.json': sample(name) }, true, { short: true, layout: true })
        const reply = await b.call(tool.name, argsFor(tool))
        b.close()
        // A refusal says what to put right, every fault of the call: it is not an answer to shorten.
        if (reply.isError) continue
        answered++
        // grid_help is the guide itself, given whole on purpose: its text is the content asked for.
        if (tool.name === 'grid_help') continue
        expect(lines(reply.text).length, `${tool.name} on ${name}: ${reply.text}`).toBeLessThanOrEqual(SHORT_LINES)
      }
    }
    // 33 of the tools answer each sample with only their first examples (99 in all, measured).
    expect(answered).toBeGreaterThanOrEqual(90)
  }, 300_000)

  it('gives the same structured answer with and without detail on the sample house', async () => {
    for (const tool of GRID_TOOLS) {
      const args = argsFor(tool)
      const one = bench({ 'plan.json': sample('house') }, true, { short: true, layout: true })
      const two = bench({ 'plan.json': sample('house') }, true, { short: true, layout: true })
      const short = await one.call(tool.name, args)
      const full = await two.call(tool.name, { ...args, detail: true })
      one.close()
      two.close()
      expect(withoutTimes(full.data, two.folder), tool.name).toEqual(withoutTimes(short.data, one.folder))
    }
  }, 300_000)

  it('lists detail on every tool, one definition', () => {
    const described = new Set(GRID_TOOLS.map((tool) => JSON.stringify((toolDefinition(tool)['inputSchema'] as { properties: Record<string, unknown> }).properties['detail'])))
    expect(described.size).toBe(1)
    expect(JSON.parse([...described][0]!)).toMatchObject({ type: 'boolean' })
  })
})

/** The data with the moment a call was made and the folder it was made in taken out: two calls in two folders a moment apart differ there only. */
function withoutTimes(data: unknown, folder: string): unknown {
  return JSON.parse(JSON.stringify(data ?? {}).replaceAll(folder, 'folder').replace(/"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z"/g, '"time"'))
}

describe('the closing line about language (CMD-146)', () => {
  it('is said once a session, and again with detail: true', async () => {
    const b = shortBench({ 'plan.json': sample('house') })
    // Portuguese: a language tag Grid ships no words for, so the answer closes with a line saying so.
    const first = await b.call('grid_describe', { plan: 'plan.json', language: 'pt' })
    const again = await b.call('grid_describe', { plan: 'plan.json', language: 'pt' })
    const detailed = await b.call('grid_describe', { plan: 'plan.json', language: 'pt', detail: true })
    const closing = lines(first.text).at(-1)!
    expect(closing).toMatch(/^Grid has no words in "Portuguese"|in English/)
    expect(lines(first.text).length).toBeLessThanOrEqual(SHORT_LINES)
    expect(again.text).not.toContain(closing)
    expect(lines(detailed.text).at(-1)).toBe(closing)
  })
})

describe('the reading commands (CMD-146)', () => {
  const folder = mkdtempSync(join(tmpdir(), 'grid-short-'))
  writeFileSync(join(folder, 'grid.json'), '{"version":1}\n')
  writeFileSync(join(folder, 'plan.json'), JSON.stringify(sample('house')))
  afterAll(() => rmSync(folder, { recursive: true, force: true }))
  const run = async (args: string[]): Promise<string> => {
    let out = ''
    await runRead('areas', args, folder, (text) => (out += text))
    return out
  }

  it('print grid areas short, with --detail named, and in full with --detail', async () => {
    expect(await run(['plan.json'])).toBe(['Rooms measured: 12, on 2 floor(s).', 'Net: 113.06 m². Gross internal: 124.74 m². Gross external: 144.42 m².', "--detail gives each room's line, each floor's figures and the rule each figure follows.", ''].join('\n'))
    const full = await run(['plan.json', '--detail'])
    expect(full).toContain('  "Living room" (living): 4.20 m × 4.60 m, 19.32 m²')
    expect(lines(full).length).toBeGreaterThan(20)
  })
})
