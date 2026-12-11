/**
 * CMD-72: a first layout of a big brief through grid_write_rooms: a school of twenty rooms, once
 * refused at ten, laid out in bars, and three options of it written side by side.
 */
import { existsSync, readFileSync } from 'fs'
import { join } from 'path'
import { afterEach, describe, expect, it } from 'vitest'
import { layoutBench as bench, type Bench } from '../../mcp/__tests__/replay/harness'
import { SCHOOL } from './school'

let b: Bench | null = null
afterEach(() => {
  b?.close()
  b = null
})

interface LayoutAnswer {
  arrangement: string | null
  floors: number
  rooms: string
  addedRooms: Array<{ id: string; name: string; kind: string }>
  notKept: Array<{ room: string; text: string; by: number }>
  options: Array<{ file: string; arrangement: string; shape: string; met: number; missed: number; missedLines: string[] }> | null
}

describe('a first layout of a big brief', () => {
  it('lays out a school of twenty rooms in rows, once refused at ten', async () => {
    b = bench({})
    const brief = await b.call('grid_write_brief', { plan: 'plan.json', brief: SCHOOL })
    expect(brief.isError, brief.text).toBe(false)
    const done = await b.call('grid_write_rooms', { plan: 'plan.json', layout: 'tidy' })
    expect(done.isError, done.text).toBe(false)
    const layout = done.data?.['layout'] as LayoutAnswer
    expect(layout.arrangement).toBe('rows')
    expect(layout.options).toBeNull()
    expect(layout.addedRooms.some((room) => room.kind === 'corridor')).toBe(true)
    expect(done.text).toContain('First layout from the brief')
    expect(done.text).toContain('It places no door, window or stair')
    const plan = JSON.parse(readFileSync(join(b.folder, 'plan.json'), 'utf8')) as { rooms: Array<{ name: string }> }
    expect(plan.rooms.filter((room) => /^Classroom \d+$/.test(room.name))).toHaveLength(16)
    // The rows are as deep as a classroom's shorter side; in a rectangle, at most one room a row
    // takes up the row's short end, and is named with how much it grew.
    const rows = layout.addedRooms.filter((room) => room.kind === 'corridor').length * 2
    expect(layout.notKept.filter((x) => x.text.startsWith('"Classroom')).length).toBeLessThanOrEqual(rows)
    for (const x of layout.notKept) expect(x.text).toMatch(/^".+": asked .+, drawn .+ m, \d+\.\d\d m² (more|less)\.$/)

    // With every size kept, the rows end where their rooms end, and every classroom is as asked.
    const sizes = await b.call('grid_write_rooms', { plan: 'plan.json', layout: 'sizes' })
    expect(sizes.isError, sizes.text).toBe(false)
    expect((sizes.data?.['layout'] as LayoutAnswer).notKept.filter((x) => x.text.startsWith('"Classroom'))).toEqual([])
  }, 60_000)

  it('writes a court on two floors when asked', async () => {
    b = bench({})
    await b.call('grid_write_brief', { plan: 'plan.json', brief: SCHOOL })
    const done = await b.call('grid_write_rooms', { plan: 'plan.json', layout: 'tidy', arrangement: 'court', floors: 2 })
    expect(done.isError, done.text).toBe(false)
    const layout = done.data?.['layout'] as LayoutAnswer
    expect(layout.arrangement).toBe('court')
    expect(layout.floors).toBe(2)
    expect(layout.rooms).toContain('outdoor courtyard unroofed')
  }, 60_000)

  it('writes three options into their own files, each with the brief and its lines, and leaves the plan alone', async () => {
    b = bench({})
    await b.call('grid_write_brief', { plan: 'plan.json', brief: SCHOOL })
    const done = await b.call('grid_write_rooms', { plan: 'plan.json', layout: 'tidy', options: 3 })
    expect(done.isError, done.text).toBe(false)
    const options = (done.data?.['layout'] as LayoutAnswer).options!
    expect(options.map((o) => [o.file, o.arrangement])).toEqual([['plan-option-a.json', 'rows'], ['plan-option-b.json', 'wings'], ['plan-option-c.json', 'court']])
    expect(existsSync(join(b.folder, 'plan.json'))).toBe(false)
    for (const option of options) {
      expect(existsSync(join(b.folder, option.file))).toBe(true)
      expect(existsSync(join(b.folder, option.file.replace(/\.json$/, '.brief.json')))).toBe(true)
      expect(option.met + option.missed).toBeGreaterThan(0)
      // Each option's change is in its own log.
      expect(existsSync(join(b.folder, option.file.replace(/\.json$/, '.history.jsonl')))).toBe(true)
    }
    expect(done.text).toContain('3 options of the brief')
    expect(done.text).toContain('grid_sheet layout=options')

    // Written again, the options are refused until replace says so.
    const again = await b.call('grid_write_rooms', { plan: 'plan.json', layout: 'tidy', options: 3 })
    expect(again.isError).toBe(true)
    expect(again.text).toContain('holds a plan already')
    const replaced = await b.call('grid_write_rooms', { plan: 'plan.json', layout: 'tidy', options: 3, replace: true })
    expect(replaced.isError, replaced.text).toBe(false)
  }, 120_000)

  it('refuses arrangement, floors and options without layout', async () => {
    b = bench({})
    const done = await b.call('grid_write_rooms', { plan: 'plan.json', rooms: 'room a "A" - 3 x 3', options: 2 })
    expect(done.isError).toBe(true)
    expect(done.text).toContain('options goes with layout')
  })
})
