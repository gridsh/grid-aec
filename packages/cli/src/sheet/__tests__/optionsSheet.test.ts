/**
 * CMD-72: options of one brief printed side by side on one A3 page at one scale, each against the
 * brief, floors alike drawn once, with the site's name and address in the title block.
 */
import { existsSync, readFileSync } from 'fs'
import { join } from 'path'
import { afterEach, describe, expect, it } from 'vitest'
import { layoutBench as bench, type Bench } from '../../mcp/__tests__/replay/harness'
import { SCHOOL } from '../../brief/__tests__/school'

let b: Bench | null = null
afterEach(() => {
  b?.close()
  b = null
})

interface Printed { label: string; file: string; drawn: Array<{ floor: string; title: string; count: number }>; met: number; missed: number; notPrinted: number }

/** A hotel floor of guest rooms, the same on every floor, and a figure of the person's own. */
const HOTEL = {
  rooms: [{ use: 'bedroom', count: 48, inside: [3.6, 7.5], level: 'must', source: 'given', quote: 'forty-eight guest rooms, 3.6 by 7.5 m' }],
  figures: { storeys: { value: 4, level: 'must', source: 'given', quote: 'four storeys' } },
}

describe('an options sheet', () => {
  it('prints two options of a school side by side at one scale, with the brief and the address', async () => {
    b = bench({})
    await b.call('grid_write_brief', { plan: 'plan.json', brief: SCHOOL })
    const laid = await b.call('grid_write_rooms', { plan: 'plan.json', layout: 'tidy', options: 2 })
    expect(laid.isError, laid.text).toBe(false)
    const named = await b.call('grid_set_plan', { plan: 'plan-option-a.json', name: 'Hillside School', address: '1 Example Lane, Testville' })
    expect(named.isError, named.text).toBe(false)

    const done = await b.call('grid_sheet', { plan: 'plan.json', layout: 'options', date: '2026-11-30' })
    expect(done.isError, done.text).toBe(false)
    expect(done.data?.['paper']).toBe('A3')
    expect([20, 25, 50, 100, 200, 250, 500, 1000]).toContain(done.data?.['scale'])
    const printed = done.data?.['options'] as Printed[]
    expect(printed.map((p) => [p.label, p.file])).toEqual([['A', 'plan-option-a.json'], ['B', 'plan-option-b.json']])
    for (const p of printed) expect(p.met + p.missed).toBeGreaterThan(0)
    expect(done.image).toBe(true)
    for (const file of ['written', 'svg', 'png'] as const) expect(existsSync(join(b.folder, done.data?.[file] as string)), file).toBe(true)
    const svg = readFileSync(join(b.folder, done.data?.['svg'] as string), 'utf8')
    expect(svg).toContain('Option A: plan-option-a.json')
    expect(svg).toContain('Option B: plan-option-b.json')
    expect(svg).toContain('The brief: ')
    expect(svg).toContain('Hillside School, 1 Example Lane, Testville')
    expect(svg).not.toContain('General guidance, not your local rules')
    expect(svg.match(/data-part="floor-drawing"/g)).toHaveLength(2)
  }, 120_000)

  it('draws floors alike once, as a typical floor, and prints the person\'s figures', async () => {
    b = bench({})
    const brief = await b.call('grid_write_brief', { plan: 'plan.json', brief: HOTEL })
    expect(brief.isError, brief.text).toBe(false)
    const laid = await b.call('grid_write_rooms', { plan: 'plan.json', layout: 'tidy', arrangement: 'rows', floors: 4 })
    expect(laid.isError, laid.text).toBe(false)
    const done = await b.call('grid_sheet', { plan: 'plan.json', layout: 'options', options: ['plan.json'], date: '2026-11-30' })
    expect(done.isError, done.text).toBe(false)
    const [p] = done.data?.['options'] as Printed[]
    // Four floors of twelve rooms each, alike: drawn once.
    expect(p!.drawn.map((d) => d.count)).toEqual([4])
    expect(done.text).toContain('4 floors alike, drawn once')
    const svg = readFileSync(join(b.folder, done.data?.['svg'] as string), 'utf8')
    expect(svg).toContain('Your own figures:')
    expect(p!.met).toBeGreaterThan(0)
  }, 120_000)

  it('is refused with no option to print, and options with another layout', async () => {
    b = bench({})
    const none = await b.call('grid_sheet', { plan: 'plan.json', layout: 'options' })
    expect(none.isError).toBe(true)
    expect(none.text).toContain('No options to print')
    const other = await b.call('grid_sheet', { plan: 'plan.json', layout: 'check', options: ['a.json'] })
    expect(other.isError).toBe(true)
    expect(other.text).toContain('options is for layout options')
  })
})
