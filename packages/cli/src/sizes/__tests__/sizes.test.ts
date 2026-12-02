/**
 * CMD-90: one design held in several sizes. Three sizes of a cabin written in one call, one
 * window type changed for all three in one call, one take-off table across them with what changed,
 * and a size changed by another tool never written over unseen.
 */
import { existsSync, readFileSync } from 'fs'
import { join } from 'path'
import { afterEach, describe, expect, it } from 'vitest'
import { bench, type Bench } from '../../mcp/__tests__/replay/harness'
import { checkFigures, figuresOf, sizeFileOf, textForSize } from '../design'

let b: Bench | undefined
afterEach(() => b?.close())

const call = (name: string, args: Record<string, unknown>): ReturnType<Bench['call']> => b!.call(name, args)
const json = (file: string): Record<string, unknown> => JSON.parse(readFileSync(join(b!.folder, file), 'utf8')) as Record<string, unknown>
const there = (file: string): boolean => existsSync(join(b!.folder, file))

const CABIN = [
  'walls outside 0.2 inside 0.1 height 2.6',
  'room living "Living" living $width x $depth at 0,0',
  'room bed "Bedroom" bedroom 3 x $depth east of living',
  'door front in living south, 0.5 from west, 0.9 wide, opens in',
  'door bed-door between living and bed, centred, 0.8 wide',
  'window w1 in living south, 2.0 from west, 1.2 wide, sill 0.9, height 1.2',
  'window w2 in bed east, centred, 1.2 wide, sill 0.9, height 1.2',
  'window w3 in living west, centred, 1.2 wide, sill 0.9, height 1.2',
].join('\n')

const SIZES = [
  { name: 'small', values: { width: 4, depth: 4 } },
  { name: 'medium', values: { width: 5, depth: 5 } },
  { name: 'large', values: { width: 6, depth: 6 } },
]

const TYPES = { windows: [{ id: 'W1', name: 'Cabin window', width: 1.2, height: 1.2, sill: 0.9 }] }
const PARTS = { w1: 'W1', w2: 'W1', w3: 'W1' }

const opening = (file: string, id: string): Record<string, unknown> => (json(file)['openings'] as Record<string, unknown>[]).find((o) => o['id'] === id)!

async function writeCabin(): Promise<Awaited<ReturnType<Bench['call']>>> {
  b = bench({})
  const done = await call('grid_write_sizes', { design: 'cabin.sizes.json', rooms: CABIN, sizes: SIZES, types: TYPES, parts: PARTS })
  expect(done.isError, done.text).toBe(false)
  return done
}

describe('the design and its figures (CMD-90)', () => {
  it('names each size\'s plan beside the design and puts its figures into the text', () => {
    expect(sizeFileOf('cabin.sizes.json', 'small')).toBe('cabin-small.json')
    expect(sizeFileOf('kits/cabin.sizes.json', 'large')).toBe('kits/cabin-large.json')
    expect(figuresOf(CABIN)).toEqual(['width', 'depth'])
    expect(textForSize('room a "A" - $width x $depth at 0,0', { name: 's', file: 's.json', values: { width: 4.5, depth: 3 } })).toBe('room a "A" - 4.5 x 3 at 0,0')
  })

  it('leaves a unit\'s own settings to the unit', () => {
    const text = 'unit bay w=3\nroom r "R" - $w x 4 at 0,0\nend\nroom hall "Hall" corridor $length x 1.2 at 0,-2'
    expect(figuresOf(text)).toEqual(['length'])
    expect(textForSize(text, { name: 's', file: 's.json', values: { length: 9 } })).toContain('room r "R" - $w x 4')
    expect(() => checkFigures(text, [{ name: 's', file: 's.json', values: { length: 9, w: 2 } }])).toThrow(/units take as their own settings/)
  })

  it('refuses a size that misses a figure the text uses, or gives one it never uses', () => {
    expect(() => checkFigures(CABIN, [{ name: 'small', file: 'a.json', values: { width: 4 } }])).toThrow(/gives no \$depth/)
    expect(() => checkFigures(CABIN, [{ name: 'small', file: 'a.json', values: { width: 4, depth: 4, height: 3 } }])).toThrow(/gives \$height, which the text never uses/)
  })
})

describe('grid_write_sizes (CMD-90)', () => {
  it('writes every size in one call, each with the design\'s types and its own figures', async () => {
    const done = await writeCabin()
    expect(done.text).toContain('Made the design "cabin.sizes.json" and its 3 sizes')
    for (const [size, width] of [['small', 4], ['medium', 5], ['large', 6]] as const) {
      const plan = json(`cabin-${size}.json`)
      expect(plan['types']).toEqual(TYPES)
      const living = (plan['rooms'] as Record<string, unknown>[]).find((r) => r['id'] === 'living')!
      expect(living).toBeDefined()
      // A window given the type takes its size from it: the file leaves the width to the type.
      expect(opening(`cabin-${size}.json`, 'w1')).toMatchObject({ windowType: 'W1' })
      expect(opening(`cabin-${size}.json`, 'w1')['width']).toBeUndefined()
      const table = done.data!['table'] as { columns: string[]; rows: { key: string; values: number[] }[] }
      expect(table.columns).toEqual(['small', 'medium', 'large'])
      expect(table.rows.find((r) => r.key === 'window-type:W1:1.20 x 1.20, sill 0.90')!.values).toEqual([3, 3, 3])
      void width
    }
    const floors = (done.data!['table'] as { rows: { key: string; values: number[] }[] }).rows.find((r) => r.key === 'floor')!.values
    expect(floors[0]!).toBeLessThan(floors[1]!)
    expect(floors[1]!).toBeLessThan(floors[2]!)
    expect(done.data!['difference']).toBeNull()
    const design = json('cabin.sizes.json')
    expect(design).toMatchObject({ version: 1, rooms: CABIN, parts: PARTS, types: TYPES })
    expect(Object.keys(design['written'] as object)).toEqual(['small', 'medium', 'large'])
    // Each size's change log has the write.
    const log = readFileSync(join(b!.folder, 'cabin-small.history.jsonl'), 'utf8').trim().split('\n')
    expect(JSON.parse(log[log.length - 1]!)).toMatchObject({ tool: 'grid_write_sizes', before: null })
  })

  it('changes one window type in every size in one call, and says what changed in the table', async () => {
    await writeCabin()
    const done = await call('grid_write_sizes', { design: 'cabin.sizes.json', types: { windows: [{ id: 'W1', width: 1.4 }] } })
    expect(done.isError, done.text).toBe(false)
    expect(done.text).toContain('window type "W1": width 1.2 → 1.4')
    for (const size of ['small', 'medium', 'large']) expect((json(`cabin-${size}.json`)['types'] as typeof TYPES).windows[0]!.width).toBe(1.4)
    const difference = done.data!['difference'] as { key: string; column: string; before: number; after: number }[]
    expect(difference.length).toBeGreaterThan(0)
    // The wall net of openings is shorter in every size: three windows each 0.2 m wider.
    for (const size of ['small', 'medium', 'large']) {
      const net = difference.find((c) => c.key === 'walls:exterior:net' && c.column === size)!
      expect(net.after - net.before).toBeCloseTo(-0.6, 5)
    }
    expect(done.text).toContain('What changed from the plans before this call:')
    // The window rows are keyed by the type and its size, so the three move from the old size to the new.
    const wide = 'window-type:W1:1.40 x 1.20, sill 0.90'
    const narrow = 'window-type:W1:1.20 x 1.20, sill 0.90'
    expect(difference.filter((c) => c.key.startsWith('window-type:W1:')).map((c) => [c.key, c.column, c.before, c.after])).toEqual([
      [wide, 'small', 0, 3], [wide, 'medium', 0, 3], [wide, 'large', 0, 3],
      [narrow, 'small', 3, 0], [narrow, 'medium', 3, 0], [narrow, 'large', 3, 0],
    ])
    // grid_undo on one size puts back the plan before the change.
    const undone = await call('grid_undo', { plan: 'cabin-small.json' })
    expect(undone.isError, undone.text).toBe(false)
    expect((json('cabin-small.json')['types'] as typeof TYPES).windows[0]!.width).toBe(1.2)
  })

  it('refuses to write over a size changed since the design wrote it, and names it', async () => {
    await writeCabin()
    const renamed = await call('grid_rename_room', { plan: 'cabin-medium.json', room: 'bed', name: 'Sleeping' })
    expect(renamed.isError, renamed.text).toBe(false)
    const small = readFileSync(join(b!.folder, 'cabin-small.json'), 'utf8')
    const refused = await call('grid_write_sizes', { design: 'cabin.sizes.json', types: { windows: [{ id: 'W1', width: 1.0 }] } })
    expect(refused.isError).toBe(true)
    expect(refused.text).toContain('"cabin-medium.json" (size "medium") was changed since the design last wrote it')
    expect(refused.text).toContain('Nothing was written.')
    expect(readFileSync(join(b!.folder, 'cabin-small.json'), 'utf8')).toBe(small)
    expect((json('cabin.sizes.json')['types'] as typeof TYPES).windows[0]!.width).toBe(1.2)
    const read = await call('grid_sizes', { design: 'cabin.sizes.json' })
    expect(read.isError, read.text).toBe(false)
    expect(read.text).toContain('medium → "cabin-medium.json": changed since written')
    expect(read.text).toContain('small → "cabin-small.json": as written')
    const replaced = await call('grid_write_sizes', { design: 'cabin.sizes.json', types: { windows: [{ id: 'W1', width: 1.0 }] }, replace: true })
    expect(replaced.isError, replaced.text).toBe(false)
  })

  it('refuses a size whose text fails before any size is written', async () => {
    b = bench({})
    const refused = await call('grid_write_sizes', { design: 'cabin.sizes.json', rooms: CABIN, sizes: [...SIZES, { name: 'tiny', values: { width: 0, depth: 4 } }] })
    expect(refused.isError).toBe(true)
    expect(refused.text).toContain('Size "tiny":')
    for (const size of ['small', 'medium', 'large', 'tiny']) expect(there(`cabin-${size}.json`)).toBe(false)
    expect(there('cabin.sizes.json')).toBe(false)
  })

  it('refuses a plan already at a size\'s file that the design did not write', async () => {
    b = bench({ 'cabin-small.json': { version: '1', units: 'm', walls: [], rooms: [], openings: [] } })
    const refused = await call('grid_write_sizes', { design: 'cabin.sizes.json', rooms: CABIN, sizes: SIZES })
    expect(refused.isError).toBe(true)
    expect(refused.text).toContain('"cabin-small.json" holds a plan the design did not write.')
  })

  it('refuses parts the sizes do not hold, and a type the design does not hold', async () => {
    b = bench({})
    const noPart = await call('grid_write_sizes', { design: 'cabin.sizes.json', rooms: CABIN, sizes: SIZES, types: TYPES, parts: { w9: 'W1' } })
    expect(noPart.isError).toBe(true)
    expect(noPart.text).toContain('no size has window "w9"')
    const noType = await call('grid_write_sizes', { design: 'cabin.sizes.json', rooms: CABIN, sizes: SIZES, types: TYPES, parts: { w1: 'W9' } })
    expect(noType.isError).toBe(true)
    expect(noType.text).toContain('names type "W9", which the design\'s types do not hold')
    expect(there('cabin-small.json')).toBe(false)
  })
})

describe('grid_sizes (CMD-90)', () => {
  it('gives the table across any plans named', async () => {
    await writeCabin()
    const read = await call('grid_sizes', { plans: ['cabin-small.json', 'cabin-large.json'] })
    expect(read.isError, read.text).toBe(false)
    expect((read.data!['table'] as { columns: string[] }).columns).toEqual(['cabin-small.json', 'cabin-large.json'])
    expect(read.text).toContain('Floor area (net) (m²)')
  })

  it('says what changed in a size changed since the design wrote it', async () => {
    await writeCabin()
    expect((await call('grid_move_room_side', { plan: 'cabin-large.json', room: 'bed', side: 'east', by: 1 })).isError).toBe(false)
    const read = await call('grid_sizes', { design: 'cabin.sizes.json' })
    expect(read.isError, read.text).toBe(false)
    const changed = read.data!['changed'] as { key: string; column: string }[]
    expect(changed.some((c) => c.key === 'floor' && c.column === 'large')).toBe(true)
    expect(changed.every((c) => c.column === 'large')).toBe(true)
  })

  it('refuses a call with neither or both of design and plans', async () => {
    b = bench({})
    expect((await call('grid_sizes', {})).text).toContain('Give design (a design file) or plans')
  })
})
