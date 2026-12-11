/**
 * WRT-112: a first layout from the brief inside a stated outline, through grid_write_rooms: the
 * brief's own footprint, an outline and a planning module asked with the call, and the plot less
 * its set-backs, each room's area asked and drawn in the answer.
 */
import { readFileSync } from 'fs'
import { join } from 'path'
import { afterEach, describe, expect, it } from 'vitest'
import { layoutBench as bench, type Bench } from '../../mcp/__tests__/replay/harness'

let b: Bench | null = null
afterEach(() => {
  b?.close()
  b = null
})

const FLAT = [
  { name: 'Living room', use: 'living', area: 22, level: 'must', source: 'assumed' },
  { name: 'Kitchen', use: 'kitchen', area: 9, level: 'must', source: 'assumed' },
  { name: 'Bedroom 1', use: 'bedroom', area: 12, level: 'must', source: 'assumed' },
  { name: 'Bedroom 2', use: 'bedroom', area: 9, level: 'must', source: 'assumed' },
  { name: 'Bathroom', use: 'bathroom', area: 4.5, level: 'must', source: 'assumed' },
]

type Layout = { rooms: string; outline: number[]; added: string | null; addedRooms: Array<{ id: string; kind: string }> }
const layoutOf = (data: Record<string, unknown> | undefined): Layout => data?.['layout'] as Layout

/** The box round the outside faces of the plan's walls, east-west by north-south, and its south-west corner. */
function outsideBox(folder: string, file: string): { size: [number, number]; corner: [number, number] } {
  const plan = JSON.parse(readFileSync(join(folder, file), 'utf8')) as { walls: Array<{ start: number[]; end: number[]; thickness: number }> }
  const xs = plan.walls.flatMap((w) => [w.start[0]!, w.end[0]!])
  const ys = plan.walls.flatMap((w) => [w.start[1]!, w.end[1]!])
  const t = Math.max(...plan.walls.map((w) => w.thickness))
  return { size: [Math.max(...xs) - Math.min(...xs) + t, Math.max(...ys) - Math.min(...ys) + t], corner: [Math.min(...xs) - t / 2, Math.min(...ys) - t / 2] }
}

describe('a first layout in an outline through grid_write_rooms', () => {
  it('fills the brief\'s own footprint: a 3 m wide townhouse, room behind room', async () => {
    b = bench({})
    const rooms = [
      { name: 'Living room', use: 'living', area: 12, level: 'must', source: 'assumed' },
      { name: 'Kitchen', use: 'kitchen', area: 7, level: 'must', source: 'assumed' },
      { name: 'Bedroom', use: 'bedroom', area: 8, level: 'must', source: 'assumed' },
      { name: 'Bathroom', use: 'bathroom', area: 3.5, level: 'must', source: 'assumed' },
    ]
    const brief = await b.call('grid_write_brief', { plan: 'plan.json', brief: { rooms, footprint: { width: 3, depth: 14, level: 'must', source: 'assumed' } } })
    expect(brief.isError, brief.text).toBe(false)
    const done = await b.call('grid_write_rooms', { plan: 'plan.json', layout: 'tidy' })
    expect(done.isError, done.text).toBe(false)
    expect(done.text).toContain('First layout from the brief ("plan.brief.json"), in its footprint in an outline of 3.00 x 14.00 m to the outside faces')
    expect(done.text).toContain('in one row through its depth, with no hall')
    expect(done.text).toMatch(/Living room.*asked 12\.00 m², drawn/)
    const box = outsideBox(b.folder, 'plan.json')
    expect(box.size[0]).toBeCloseTo(3, 4)
    expect(box.size[1]).toBeCloseTo(14, 4)
    expect(layoutOf(done.data).outline).toEqual([2.4, 13.4])
  })

  it('fills an outline and stands its walls on a planning module asked with the call, the hall two modules wide', async () => {
    b = bench({})
    expect((await b.call('grid_write_brief', { plan: 'plan.json', brief: { rooms: FLAT } })).isError).toBe(false)
    const done = await b.call('grid_write_rooms', { plan: 'plan.json', layout: 'tidy', outline: '9.4 x 7.58', module: 0.91 })
    expect(done.isError, done.text).toBe(false)
    const layout = layoutOf(done.data)
    expect(layout.rooms).toMatch(/^module 0\.91 at -0\.15,-0\.15$/m)
    expect(layout.added).toBe('Hall')
    // One 910 mm module is 0.81 m clear of its walls, under the hall's 1.1 m: two modules, 1.72 m.
    expect(layout.rooms).toMatch(/^room hall "Hall" corridor (\S+ x 1\.72|1\.72 x \S+) at /m)
    expect(done.text).toContain('Every wall between two rooms stands on a line of the 0.91 m module')
    expect(done.text).not.toContain('not a whole number of modules')
    const box = outsideBox(b.folder, 'plan.json')
    expect(box.size[0]).toBeCloseTo(9.4, 4)
    expect(box.size[1]).toBeCloseTo(7.58, 4)
  })

  it('fills a flat given as an area alone, measured inside its outside walls', async () => {
    b = bench({})
    expect((await b.call('grid_write_brief', { plan: 'plan.json', brief: { rooms: FLAT } })).isError).toBe(false)
    const done = await b.call('grid_write_rooms', { plan: 'plan.json', layout: 'tidy', outline: '64 m2 inside' })
    expect(done.isError, done.text).toBe(false)
    const [w, d] = layoutOf(done.data).outline
    expect(w! * d!).toBeCloseTo(64, 1)
    expect(done.text).toContain('The outline is given as an area alone')
  })

  it('fills the plot less its set-backs, where the plot stands', async () => {
    b = bench({})
    await b.call('grid_write_rooms', { plan: 'plan.json', rooms: 'room a "A" - 3 x 3' })
    const site = await b.call('grid_set_site', { plan: 'plan.json', boundary: ['0,0', '14,0', '14,20', '0,20'], streets: ['1'], setbacks: ['street 5', 'all 2'] })
    expect(site.isError, site.text).toBe(false)
    expect((await b.call('grid_write_brief', { plan: 'plan.json', brief: { rooms: FLAT } })).isError).toBe(false)
    const done = await b.call('grid_write_rooms', { plan: 'plan.json', layout: 'tidy', outline: 'plot', replace: true })
    expect(done.isError, done.text).toBe(false)
    expect(done.text).toContain('on the plot less its set-backs')
    const box = outsideBox(b.folder, 'plan.json')
    expect(box.size[0]).toBeCloseTo(10, 4)
    expect(box.size[1]).toBeCloseTo(13, 4)
    expect(box.corner[0]).toBeCloseTo(2, 4)
    expect(box.corner[1]).toBeCloseTo(5, 4)
  })

  it('refuses an outline it cannot read, a module or outline with no layout, and a module with no outline', async () => {
    b = bench({})
    expect((await b.call('grid_write_brief', { plan: 'plan.json', brief: { rooms: FLAT } })).isError).toBe(false)
    const form = await b.call('grid_write_rooms', { plan: 'plan.json', layout: 'tidy', outline: 'nine by seven' })
    expect(form.isError).toBe(true)
    expect(form.text).toContain("outline is '<width> x <depth> [inside]', '<area> m2 [inside]' or 'plot'")
    const alone = await b.call('grid_write_rooms', { plan: 'plan.json', rooms: 'room a "A" - 3 x 3', module: 0.91 })
    expect(alone.isError).toBe(true)
    expect(alone.text).toContain('module goes with layout')
    const noOutline = await b.call('grid_write_rooms', { plan: 'plan.json', layout: 'tidy', module: 0.91 })
    expect(noOutline.isError).toBe(true)
    expect(noOutline.text).toContain('module goes with layout and an outline')
    const plot = await b.call('grid_write_rooms', { plan: 'plan.json', layout: 'tidy', outline: 'plot' })
    expect(plot.isError).toBe(true)
    expect(plot.text).toContain('the plan states no plot')
  })
})
