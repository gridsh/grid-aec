/**
 * CMD-94: a facility manager's questions about the plan's facts, each one call: area per
 * department per floor, square metres per workstation and per person, a sum that meets text,
 * dates compared as dates, the people the occupancy file seats, two rooms numbered alike, and
 * the plan coloured by any fact, numbers on an ordered ramp.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { compileRoomsText } from '@ongrid/floorplan/rooms'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { runGrid } from '../../command/main'
import { RAMP_COLOURS } from '../../quantities/colourBy'
import { bench, type Bench, type Reply } from './replay/harness'

const FACTS: Record<string, Record<string, string | number>> = {
  a: { department: 'Sales', workstations: 4, 'head count': 4, 'moved in': '2026-03-15' },
  b: { department: 'Sales', workstations: 6, 'head count': 'TBC', 'moved in': '2026-07-01' },
  c: { department: 'Finance', workstations: 5, 'head count': 5, 'moved in': '2025-12-31' },
  d: { department: 'Sales', workstations: 2, 'head count': 'TBC', 'moved in': 'soon' },
  e: { department: 'Finance', workstations: 0, 'head count': 3 },
}

function office(): FloorPlan {
  const out = compileRoomsText([
    'plan "Office"',
    'walls outside 0.3 inside 0.15 height 3',
    'floor ground "Ground" level 0',
    'room a "Sales A" office 4 x 5',
    'room b "Sales B" office 4 x 5 east of a',
    'room c "Finance A" office 4 x 5 east of b',
    'floor first "First" level 1',
    'room d "Sales C" office 4 x 5',
    'room e "Finance B" office 4 x 5 east of d',
    'room f "Store" storage 4 x 5 east of e',
    '',
  ].join('\n'))
  expect(out.problems).toEqual([])
  const plan = parseFloorPlan(out.plan)
  return {
    ...plan,
    rooms: plan.rooms.map((room) => ({
      ...room,
      ...(room.id === 'a' || room.id === 'b' ? { number: '2.01' } : {}),
      ...(FACTS[room.id] === undefined ? {} : { properties: FACTS[room.id] }),
    })),
  }
}

const NAMES = ['Ada Example', 'Ben Example', 'Cy Example', 'Di Example', 'Ed Example']

let b: Bench
beforeAll(() => {
  b = bench({ 'plan.json': office(), 'alone.json': office() })
  b.write('plan.occupancy.json', { version: '1', seats: [
    { room: 'a', occupants: NAMES.slice(0, 2) },
    { room: 'a', desk: 'Desk 2', occupants: [NAMES[2]] },
    { room: 'd', occupants: NAMES.slice(3) },
    { room: 'gone', occupants: ['Nobody Example'] },
  ] })
})
afterAll(() => b.close())

async function ok(tool: string, args: Record<string, unknown>): Promise<Reply> {
  const reply = await b.call(tool, args)
  expect(reply.isError, reply.text).toBe(false)
  return reply
}

type Cell = { value: unknown; count: number; sums: Record<string, number>; ratios?: Record<string, number | null>; ids: string[] }
type Row = Cell & { split?: Cell[] }

describe('grid_count by two fields', () => {
  it('splits each department by floor, each cell counted and summed', async () => {
    const reply = await ok('grid_count', { plan: 'plan.json', kind: ['room'], by: 'department', then_by: 'floor', sum: ['area'] })
    const groups = reply.data!['groups'] as Row[]
    expect(groups.map((g) => [g.value, g.split!.map((c) => [c.value, c.count])])).toEqual([
      ['Sales', [['ground', 2], ['first', 1]]],
      ['Finance', [['first', 1], ['ground', 1]]],
      [null, [['first', 1]]],
    ])
    const sales = groups[0]!
    expect(sales.split!.reduce((sum, c) => sum + c.sums['area']!, 0)).toBeCloseTo(sales.sums['area']!, 3)
    expect(reply.data!['thenBy']).toBe('floor')
    expect(reply.text).toContain('By "department", then by "floor":')
    expect(reply.text).toMatch(/\n {4}"ground": 2 rooms, "area" /)
  })

  it('refuses then_by without by', async () => {
    const reply = await b.call('grid_count', { plan: 'plan.json', then_by: 'floor' })
    expect(reply.isError).toBe(true)
    expect(reply.text).toContain('then_by splits each group of by')
  })
})

describe('grid_count per a field', () => {
  it('gives square metres per workstation in each group and in all, none where the total is 0', async () => {
    const reply = await ok('grid_count', { plan: 'plan.json', kind: ['room'], where: ['department is set'], by: 'department', sum: ['area'], per: 'workstations' })
    const groups = reply.data!['groups'] as Row[]
    const sales = groups.find((g) => g.value === 'Sales')!
    expect(sales.ratios!['area']).toBeCloseTo(sales.sums['area']! / 12, 2)
    const total = reply.data!['total'] as Cell
    expect(total.ratios!['area']).toBeCloseTo(total.sums['area']! / 17, 2)
    expect(reply.data!['per']).toBe('workstations')
    expect(reply.text).toMatch(/m² per "workstations"/)
    const empty = await ok('grid_count', { plan: 'plan.json', kind: ['room'], where: ['department = Finance', 'floor = first'], sum: ['area'], per: 'workstations' })
    expect((empty.data!['total'] as Cell).ratios!['area']).toBeNull()
  })

  it('refuses per without sum, and per of text', async () => {
    expect((await b.call('grid_count', { plan: 'plan.json', per: 'workstations' })).text).toContain('per divides each sum')
    expect((await b.call('grid_count', { plan: 'plan.json', sum: ['area'], per: 'department' })).text).toContain('holds no numbers')
  })
})

describe('a sum that meets text', () => {
  it('names the text values it did not add, with how many parts give each', async () => {
    const reply = await ok('grid_count', { plan: 'plan.json', kind: ['room'], sum: ['head count'] })
    expect((reply.data!['total'] as Cell).sums['head count']).toBe(12)
    expect(reply.data!['notNumbers']).toEqual({ 'head count': [{ value: 'TBC', count: 2 }] })
    expect(reply.text).toContain('Not added to "head count", as text: "TBC" (2).')
  })
})

describe('dates compared as dates', () => {
  it('finds the rooms moved in before a day, and leaves out a value that is no date', async () => {
    const before = await ok('grid_find', { plan: 'plan.json', kind: ['room'], where: ['moved in < 2026-06-01'] })
    expect(before.data!['ids']).toEqual(['a', 'c'])
    const after = await ok('grid_find', { plan: 'plan.json', kind: ['room'], where: ['moved in >= 2026-03-15T00:00'] })
    expect(after.data!['ids']).toEqual(['a', 'b'])
    const same = await ok('grid_find', { plan: 'plan.json', kind: ['room'], where: ['moved in = 2026-03-15 00:00'] })
    expect(same.data!['ids']).toEqual(['a'])
  })

  it('still refuses an ordering test on text with something that is no date', async () => {
    const reply = await b.call('grid_find', { plan: 'plan.json', where: ['department < Sales'] })
    expect(reply.isError).toBe(true)
    expect(reply.text).toContain('compares "department" as a number')
  })
})

describe('the people the occupancy file seats', () => {
  it('counts them per room and per floor, and never names them', async () => {
    const reply = await ok('grid_count', { plan: 'plan.json', kind: ['room'], by: 'floor', sum: ['occupants'] })
    const groups = reply.data!['groups'] as Row[]
    expect(Object.fromEntries(groups.map((g) => [g.value, g.sums['occupants']]))).toEqual({ ground: 3, first: 2 })
    const rows = await ok('grid_find', { plan: 'plan.json', kind: ['room', 'floor'], fields: ['occupants'] })
    expect(Object.fromEntries((rows.data!['rows'] as { id: string; occupants: number }[]).map((r) => [r.id, r.occupants]))).toEqual({ ground: 3, first: 2, a: 3, b: 0, c: 0, d: 2, e: 0, f: 0 })
    const perPerson = await ok('grid_count', { plan: 'plan.json', kind: ['room'], sum: ['area'], per: 'occupants' })
    const total = perPerson.data!['total'] as Cell
    expect(total.ratios!['area']).toBeCloseTo(total.sums['area']! / 5, 2)
    for (const answer of [reply, rows, perPerson]) {
      for (const name of [...NAMES, 'Nobody Example']) expect(JSON.stringify(answer)).not.toContain(name)
    }
  })

  it('is not stated for a plan with no occupancy file', async () => {
    const reply = await ok('grid_count', { plan: 'alone.json', kind: ['room'], sum: ['occupants'] })
    expect((reply.data!['total'] as Cell & { missing: Record<string, number> }).missing['occupants']).toBe(6)
  })
})

describe('two rooms numbered alike', () => {
  it('is a note of grid_check, naming both rooms', async () => {
    const reply = await ok('grid_check', { plan: 'plan.json' })
    expect(reply.text).toContain('room/number-twice')
    expect(JSON.stringify(reply.data)).toContain('states number \\"2.01\\", which room \\"a\\" states too')
  })
})

describe('coloured by any fact', () => {
  it('grid_view colour=finish tints rooms by their floor finish instead of refusing', async () => {
    await ok('grid_view', { plan: 'plan.json', kind: 'plan', colour: 'finish' })
  })

  it('grid_view colours a fact of numbers on the ramp, its key in value order', async () => {
    const reply = await ok('grid_view', { plan: 'plan.json', kind: 'plan', colour: 'workstations' })
    expect(reply.text).toContain(`Coloured by "workstations" on a ramp, lightest for the lowest, in value order: "4" 1 (${RAMP_COLOURS[0]}), "5" 1 (${RAMP_COLOURS[3]}), "6" 1 (${RAMP_COLOURS[6]})`)
  })

  it('grid draw --colour names any fact, and refuses a name the plan has none of', async () => {
    const svg = await drawn(['--colour', 'department'])
    expect(svg.status).toBe(0)
    expect(svg.text).toContain('department: Sales')
    expect(svg.text).toContain('department: Finance')
    const ramp = await drawn(['--colour', 'workstations'])
    expect(ramp.text.indexOf('workstations: 4')).toBeLessThan(ramp.text.indexOf('workstations: 6'))
    const wrong = await drawn(['--colour', 'departmnt'])
    expect(wrong.status).not.toBe(0)
    expect(wrong.err).toContain('--colour names no field of the plan')
    expect(wrong.err).toContain('"department"')
  })
})

async function drawn(extra: string[]): Promise<{ status: number; text: string; err: string }> {
  const dir = mkdtempSync(join(tmpdir(), 'grid-colour-'))
  try {
    writeFileSync(join(dir, 'plan.json'), JSON.stringify(office()))
    let err = ''
    const status = await runGrid(['draw', 'plan.json', '--out', 'plan.svg', ...extra], { stdout: () => undefined, stderr: (text) => (err += text), stdoutIsTerminal: true, cwd: dir })
    return { status, err, text: status === 0 ? readFileSync(join(dir, 'plan.svg'), 'utf8') : '' }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}
