import { readFileSync } from 'fs'
import { join, resolve } from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import { bench, type Bench } from '../../mcp/__tests__/replay/harness'

/**
 * WRT-87: `grid_write_rooms` keeps the rooms text it wrote the plan from and the language its
 * display line names, and `grid_describe as=rooms` gives that text back; written to another plan
 * file and read again, the name, the language and the repeats are all still there.
 */

const HOTEL = readFileSync(resolve(__dirname, '../../../../floorplan/fixtures/rooms/hotel.rooms'), 'utf8')
const SPOKEN = HOTEL.replace(/^(plan .*)$/m, '$1\ndisplay language es')

const made: Bench[] = []
afterAll(() => {
  for (const b of made) b.close()
})

function project(): Bench {
  const b = bench({})
  made.push(b)
  return b
}

interface PlanFile {
  name?: string
  display?: { language?: string }
  written?: { text?: string }
  rooms: unknown[]
}

const planOf = (b: Bench, file: string): PlanFile => JSON.parse(readFileSync(join(b.folder, file), 'utf8')) as PlanFile

describe('the rooms text a plan was written from (WRT-87)', () => {
  it('is kept in the plan, with the language its display line names', async () => {
    const b = project()
    const wrote = await b.call('grid_write_rooms', { plan: 'hotel.json', rooms: SPOKEN })
    expect(wrote.isError, wrote.text).toBe(false)
    const plan = planOf(b, 'hotel.json')
    expect(plan.written?.text).toBe(SPOKEN)
    expect(plan.display?.language).toBe('es')
  })

  it('reads back as written, and written to another file and read again it keeps the name, the language and the repeats', async () => {
    const b = project()
    expect((await b.call('grid_write_rooms', { plan: 'hotel.json', rooms: SPOKEN })).isError).toBe(false)
    const back = await b.call('grid_describe', { plan: 'hotel.json', as: 'rooms' })
    expect(back.isError).toBe(false)
    expect(back.text.match(/^repeat guest 6 east/gm)).toHaveLength(2)
    expect(back.text).toMatch(/^display language es$/m)
    expect(back.text.split('\n').length).toBeLessThan(SPOKEN.split('\n').length + 4)
    // The rooms text is the answer's data: its text also carries Grid's note on the language, which is no part of it.
    const roomsOf = (reply: { data: Record<string, unknown> | undefined }): string => reply.data!['text'] as string
    const wrote = await b.call('grid_write_rooms', { plan: 'copy.json', rooms: roomsOf(back) })
    expect(wrote.isError, wrote.text).toBe(false)
    const copy = planOf(b, 'copy.json')
    const plan = planOf(b, 'hotel.json')
    expect(copy.name).toBe(plan.name)
    expect(copy.display?.language).toBe('es')
    expect(copy.rooms).toEqual(plan.rooms)
    const again = await b.call('grid_describe', { plan: 'copy.json', as: 'rooms' })
    expect(again.text.match(/^repeat guest 6 east/gm)).toHaveLength(2)
    // No comment line is added by a reading, so none grows with each one.
    expect(roomsOf(again).split('\n').filter((line) => line.startsWith('# '))).toEqual(roomsOf(back).split('\n').filter((line) => line.startsWith('# ')))
    expect(back.text).not.toContain('General guidance')
  })
})
