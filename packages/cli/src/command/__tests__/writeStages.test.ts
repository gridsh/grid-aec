import { readFileSync } from 'fs'
import { join } from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import { bench, type Bench } from '../../mcp/__tests__/replay/harness'

/**
 * WRT-122: a plan's stages go through rooms text both ways: `grid_describe as=rooms` writes
 * them, and that text written to another plan file gives them back. A text with no stage line
 * written over the same file keeps the file's; one with stage lines replaces them.
 */

const made: Bench[] = []
afterAll(() => {
  for (const b of made) b.close()
})

interface PlanFile {
  stages?: Array<{ id: string; name: string }>
}

const planOf = (b: Bench, file: string): PlanFile => JSON.parse(readFileSync(join(b.folder, file), 'utf8')) as PlanFile

const HOUSE = [
  'plan "Staged house"',
  'walls outside 0.3 inside 0.1 height 2.6',
  'room living "Living" living 5 x 4 at 0,0',
  'room bed "Bedroom" bedroom 3 x 4 east of living',
  'door d1 between living and bed, centred, 0.9 wide',
]
const LINES = ['stage strip "Strip out" start 2027-03-01 end 2027-03-12', 'stage build "Build" start 2027-03-15 builds d1']

function project(): Bench {
  const b = bench({})
  made.push(b)
  return b
}

describe('stages through rooms text (WRT-122)', () => {
  it('are written from the text, read back, and written again into another file the same', async () => {
    const b = project()
    const wrote = await b.call('grid_write_rooms', { plan: 'house.json', rooms: `${[...HOUSE, ...LINES].join('\n')}\n` })
    expect(wrote.isError, wrote.text).toBe(false)
    const plan = planOf(b, 'house.json')
    expect(plan.stages).toEqual([
      { id: 'strip', name: 'Strip out', start: '2027-03-01', end: '2027-03-12' },
      { id: 'build', name: 'Build', start: '2027-03-15', builds: ['d1'] },
    ])
    const back = await b.call('grid_describe', { plan: 'house.json', as: 'rooms' })
    expect(back.isError).toBe(false)
    expect(back.text).toContain('stage strip "Strip out" start 2027-03-01 end 2027-03-12')
    const copied = await b.call('grid_write_rooms', { plan: 'copy.json', rooms: back.text })
    expect(copied.isError, copied.text).toBe(false)
    expect(planOf(b, 'copy.json').stages).toEqual(plan.stages)
  })

  it('are kept when a text with no stage line is written over the same file, and replaced by one that writes some', async () => {
    const b = project()
    expect((await b.call('grid_write_rooms', { plan: 'house.json', rooms: `${[...HOUSE, ...LINES].join('\n')}\n` })).isError).toBe(false)
    const first = planOf(b, 'house.json').stages
    const plain = await b.call('grid_write_rooms', { plan: 'house.json', rooms: `${HOUSE.join('\n')}\n` })
    expect(plain.isError, plain.text).toBe(false)
    expect(planOf(b, 'house.json').stages).toEqual(first)
    const other = await b.call('grid_write_rooms', { plan: 'house.json', rooms: `${[...HOUSE, 'stage all "All the work"'].join('\n')}\n` })
    expect(other.isError, other.text).toBe(false)
    expect(planOf(b, 'house.json').stages).toEqual([{ id: 'all', name: 'All the work' }])
  })
})
