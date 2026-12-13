import { readFileSync } from 'fs'
import { join } from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import { compileRooms, describePlan } from '../../api/index'
import { bench, type Bench } from '../../mcp/__tests__/replay/harness'

/**
 * FIX-13: the library's `compileRooms` writes the plan file `grid_write_rooms` writes from the same
 * text, whole: colours (palettes), stages, build-ups and the rest of what a rooms text states.
 */

const made: Bench[] = []
afterAll(() => {
  for (const b of made) b.close()
})

const TEXT = `${[
  'plan "Keeps all"',
  'walls outside 0.3 inside 0.1 height 2.6',
  'floor ground "Ground" slab 0.3',
  'room living "Living" living 5 x 4 at 0,0',
  'room bed "Bedroom" bedroom 3 x 4 east of living',
  'wall living south id s-wall',
  'door d1 between living and bed, centred, 0.9 wide',
  'buildup ext-wall "External wall" walls s-wall layers "Brick" 0.1, "Studs" 0.14 solid',
  'colours use living "#c0392b", bedroom "#2E86C1"',
  'stage s1 "Build" start 2027-03-01 end 2027-03-12 builds s-wall d1',
  'stage s2 "Fit out" start 2027-03-13',
].join('\n')}\n`

describe('the library writes the plan the tool writes (FIX-13)', () => {
  it('holds the same palettes, stages and build-ups, and the whole plan file is equal', async () => {
    const b = bench({})
    made.push(b)
    const wrote = await b.call('grid_write_rooms', { plan: 'house.json', rooms: TEXT })
    expect(wrote.isError, wrote.text).toBe(false)
    const tool = JSON.parse(readFileSync(join(b.folder, 'house.json'), 'utf8')) as Record<string, unknown>
    const library = compileRooms(TEXT)
    if (!library.ok) throw new Error(library.error.message)
    expect((library.file['palettes'] as unknown[]).length).toBe(1)
    expect((library.file['stages'] as Array<{ id: string }>).map((s) => s.id)).toEqual(['s1', 's2'])
    expect((library.file['buildUps'] as Array<{ layers: unknown[] }>)[0]!.layers.length).toBe(2)
    expect(library.file['palettes']).toEqual(tool['palettes'])
    expect(library.file['stages']).toEqual(tool['stages'])
    expect(library.file).toEqual(tool)
  })

  it('gives the rooms text back unchanged through describePlan', async () => {
    const library = compileRooms(TEXT)
    if (!library.ok) throw new Error(library.error.message)
    const described = await describePlan(library.file, { as: 'rooms' })
    if (!described.ok) throw new Error('describe refused')
    for (const line of TEXT.trim().split('\n').slice(7)) expect(described.text).toContain(line)
  })
})
