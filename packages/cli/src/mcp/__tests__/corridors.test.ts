/**
 * CMD-113: each corridor's narrowest width against one figure, in one short answer.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { compileRoomsText } from '@ongrid/floorplan/rooms'
import { bench, type Bench } from './replay/harness'

const ROOMS = `walls outside 0.3 inside 0.1 height 2.6
room living "Living" living 4.4 x 4.2
room hall "Hall" corridor 1.8 x 12 east of living
door d1 between hall and living, 0.5 from south, 0.9 wide`

const plan = (): Record<string, unknown> => {
  const result = compileRoomsText(ROOMS)
  expect(result.problems).toEqual([])
  return result.plan as unknown as Record<string, unknown>
}

let b: Bench | null = null
afterEach(() => {
  b?.close()
  b = null
})

interface Data { answer: { under: number | null; brief: string | null; corridors: { room: string; narrowest: number; figure: number | null; short: boolean | null }[] } }

const measure = async (args: Record<string, unknown>, files: Record<string, unknown> = { 'probe.json': plan() }) => {
  b = bench(files)
  return b.call('grid_measure', { plan: 'probe.json', ...args })
}

describe('corridors', () => {
  it('lists each corridor against under, as what=corridors and as what=narrow use=corridor', async () => {
    const a = await measure({ what: 'corridors', under: 2 })
    expect(a.isError, a.text).toBe(false)
    const data = (a.data as unknown as Data).answer
    expect(data.corridors).toHaveLength(1)
    expect(data.corridors[0]!.room).toBe('hall')
    expect(data.corridors[0]!.narrowest).toBeCloseTo(1.8, 2)
    expect(data.corridors[0]!.short).toBe(true)
    expect(a.text).toContain('under the figure you gave of 2.00 m')
    const n = await b!.call('grid_measure', { plan: 'probe.json', what: 'narrow', use: 'corridor', width: 2 })
    expect(n.text).toBe(a.text)
  })

  it('sets a corridor against the brief\'s corridor_width, and is far shorter than the access answer', async () => {
    b = bench({ 'probe.json': plan() })
    const written = await b.call('grid_write_brief', { plan: 'probe.json', brief: { figures: { corridor_width: { value: 1.2, level: 'must', source: 'given', quote: 'a hall 1.2 m wide' } } } })
    expect(written.isError, written.text).toBe(false)
    const a = await b.call('grid_measure', { plan: 'probe.json', what: 'corridors' })
    expect(a.isError, a.text).toBe(false)
    expect((a.data as unknown as Data).answer.corridors[0]!.short).toBe(false)
    expect(a.text).toContain('at least your figure of 1.20 m')
    const full = await b.call('grid_measure', { plan: 'probe.json', what: 'access' })
    expect(a.text.length).toBeLessThan(full.text.length / 2)
  })

  it('lists the widths and says no figure was given when there is none', async () => {
    const a = await measure({ what: 'corridors' })
    expect(a.text).toContain('set against no figure')
    expect((a.data as unknown as Data).answer.corridors[0]!.figure).toBeNull()
  })

  it('says so when no room is a corridor', async () => {
    const result = compileRoomsText('walls outside 0.3 inside 0.1 height 2.6\nroom living "Living" living 4.4 x 4.2')
    const a = await measure({ what: 'corridors' }, { 'probe.json': result.plan })
    expect(a.text).toContain('No room is used as a corridor.')
  })

  it('refuses use on other measures and use values other than corridor', async () => {
    const a = await measure({ what: 'room', room: 'hall', use: 'corridor' })
    expect(a.isError).toBe(true)
    const c = await b!.call('grid_measure', { plan: 'probe.json', what: 'narrow', under: 1, use: 'kitchen' })
    expect(c.isError).toBe(true)
  })

  it('keeps what=narrow without use as before', async () => {
    const a = await measure({ what: 'narrow', under: 1 })
    expect(a.text).toContain('Narrower than')
  })
})
