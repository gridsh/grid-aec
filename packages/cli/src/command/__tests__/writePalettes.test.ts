import { readFileSync } from 'fs'
import { join } from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import { bench, type Bench } from '../../mcp/__tests__/replay/harness'

/**
 * WRT-121: a plan's own colours for a field go through rooms text both ways: `grid_describe
 * as=rooms` writes them, and that text written to another plan file gives them back. A text with no
 * colours line written over the same file keeps the file's; one with colours lines replaces them.
 */

const made: Bench[] = []
afterAll(() => {
  for (const b of made) b.close()
})

interface PlanFile {
  palettes?: Array<{ field: string; colours: Record<string, string> }>
}

const planOf = (b: Bench, file: string): PlanFile => JSON.parse(readFileSync(join(b.folder, file), 'utf8')) as PlanFile

const HOUSE = [
  'plan "Colour house"',
  'walls outside 0.3 inside 0.1 height 2.6',
  'floor ground "Ground" slab 0.3',
  'room living "Living" living 5 x 4 at 0,0',
  'room bed "Bedroom" bedroom 3 x 4 east of living',
  'door d1 between living and bed, centred, 0.9 wide',
]
const LINES = ['colours use living "#c0392b", bedroom "#2e86c1"', 'colours "Fire zone" "Zone A" "#112233"']

function project(): Bench {
  const b = bench({})
  made.push(b)
  return b
}

describe('a field\'s colours through rooms text (WRT-121)', () => {
  it('are written from the text, read back, and written again into another file the same', async () => {
    const b = project()
    const wrote = await b.call('grid_write_rooms', { plan: 'house.json', rooms: `${[...HOUSE, ...LINES].join('\n')}\n` })
    expect(wrote.isError, wrote.text).toBe(false)
    const plan = planOf(b, 'house.json')
    expect(plan.palettes).toEqual([
      { field: 'use', colours: { living: '#c0392b', bedroom: '#2e86c1' } },
      { field: 'Fire zone', colours: { 'Zone A': '#112233' } },
    ])
    const back = await b.call('grid_describe', { plan: 'house.json', as: 'rooms' })
    expect(back.isError).toBe(false)
    expect(back.text).toContain('colours use living "#c0392b"')
    const copied = await b.call('grid_write_rooms', { plan: 'copy.json', rooms: back.text })
    expect(copied.isError, copied.text).toBe(false)
    expect(planOf(b, 'copy.json').palettes).toEqual(plan.palettes)
  })

  it('are kept when a text with no colours line is written over the same file, and replaced by one that writes some', async () => {
    const b = project()
    expect((await b.call('grid_write_rooms', { plan: 'house.json', rooms: `${[...HOUSE, ...LINES].join('\n')}\n` })).isError).toBe(false)
    const first = planOf(b, 'house.json').palettes
    const plain = await b.call('grid_write_rooms', { plan: 'house.json', rooms: `${HOUSE.join('\n')}\n` })
    expect(plain.isError, plain.text).toBe(false)
    expect(planOf(b, 'house.json').palettes).toEqual(first)
    const other = await b.call('grid_write_rooms', { plan: 'house.json', rooms: `${[...HOUSE, 'colours use living 000000'].join('\n')}\n` })
    expect(other.isError, other.text).toBe(false)
    expect(planOf(b, 'house.json').palettes).toEqual([{ field: 'use', colours: { living: '#000000' } }])
  })
})
