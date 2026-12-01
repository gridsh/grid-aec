/**
 * CMD-83: the first change of a plan that existed keeps the plan as it was as the marker start,
 * so grid_diff has a baseline although nobody set one; a marker the person set is never replaced
 * or rolled off for it; `first` and `previous` name versions; a refusal for want of a baseline
 * says what can be done now.
 */
import { existsSync, readFileSync } from 'fs'
import { join } from 'path'
import { afterEach, describe, expect, it } from 'vitest'
import { bench, type Bench } from './replay/harness'
import { twoBedFlat } from './replay/plans'

let b: Bench | undefined
afterEach(() => b?.close())

const call = (name: string, args: Record<string, unknown> = {}): ReturnType<Bench['call']> => b!.call(name, args)
const markers = (): { name: string; text: string; by?: string; note?: string }[] => {
  const file = join(b!.folder, 'plan.markers.json')
  return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as { markers: { name: string; text: string; by?: string; note?: string }[] }).markers : []
}
const rename = (name: string, who?: string): ReturnType<Bench['call']> => call('grid_rename_room', { room: 'bed2', name, ...(who === undefined ? {} : { who }) })

describe('the start marker kept at the first change', () => {
  it('keeps the plan as it was, once, and grid_diff with no since compares with it', async () => {
    b = bench({ 'plan.json': twoBedFlat() })
    const original = readFileSync(join(b.folder, 'plan.json'), 'utf8')
    expect(markers()).toEqual([])
    expect((await rename('Study', 'agent-1')).isError).toBe(false)
    const kept = markers()
    expect(kept.map((m) => m.name)).toEqual(['start'])
    expect(kept[0]!.text).toBe(original)
    expect(kept[0]).toMatchObject({ by: 'agent-1', note: expect.stringContaining('kept by Grid') })
    expect((await rename('Library')).isError).toBe(false)
    expect(markers()[0]!.text).toBe(original)
    const diff = await call('grid_diff', { picture: false })
    expect(diff.isError, diff.text).toBe(false)
    expect(diff.text).toContain('marker "start"')
    expect(diff.text).toContain('Library')
  })

  it('writes no marker when a plan is first written, only at the change after it', async () => {
    b = bench({})
    const written = await call('grid_write_rooms', { rooms: readFileSync(join(__dirname, '../../../../floorplan/fixtures/rooms/flat.rooms'), 'utf8') })
    expect(written.isError, written.text).toBe(false)
    expect(markers()).toEqual([])
  })

  it('never replaces a start marker the person set, whatever the first change is', async () => {
    b = bench({ 'plan.json': twoBedFlat() })
    const original = readFileSync(join(b.folder, 'plan.json'), 'utf8')
    expect((await call('grid_mark_start', { who: 'lead', note: 'mine' })).isError).toBe(false)
    expect((await rename('Study')).isError).toBe(false)
    expect((await rename('Library')).isError).toBe(false)
    const kept = markers()
    expect(kept).toHaveLength(1)
    expect(kept[0]).toMatchObject({ name: 'start', by: 'lead', note: 'mine', text: original })
  })

  it('keeps a marker the person set under another name, and still keeps start', async () => {
    b = bench({ 'plan.json': twoBedFlat() })
    expect((await call('grid_mark_start', { name: 'before-kitchen' })).isError).toBe(false)
    expect((await rename('Study')).isError).toBe(false)
    expect(markers().map((m) => m.name)).toEqual(['before-kitchen', 'start'])
  })

  it('rolls nothing off a plan that keeps the most markers', async () => {
    b = bench({ 'plan.json': twoBedFlat() })
    for (let i = 1; i <= 20; i++) expect((await call('grid_mark_start', { name: `m${i}` })).isError).toBe(false)
    expect((await rename('Study')).isError).toBe(false)
    expect(markers().map((m) => m.name)).toEqual(Array.from({ length: 20 }, (_, i) => `m${i + 1}`))
  })

  it('does not come back after the person takes start off', async () => {
    b = bench({ 'plan.json': twoBedFlat() })
    await rename('Study')
    expect((await call('grid_mark_start', { remove: true })).isError).toBe(false)
    await rename('Library')
    expect(markers()).toEqual([])
  })
})

describe('first and previous', () => {
  it('first is the plan before the first change and previous the plan before the last', async () => {
    b = bench({ 'plan.json': twoBedFlat() })
    await rename('Study')
    await rename('Library')
    const first = await call('grid_diff', { since: 'first', picture: false })
    expect(first.isError, first.text).toBe(false)
    expect(first.text).toContain('before the first change')
    expect(first.text).toContain('Library')
    const previous = await call('grid_diff', { since: 'previous', picture: false })
    const last = await call('grid_diff', { since: 'last', picture: false })
    expect(previous.isError, previous.text).toBe(false)
    expect(previous.text).toBe(last.text)
    expect(previous.text).toContain('Study')
  })

  it('says there is no first version before any change', async () => {
    b = bench({ 'plan.json': twoBedFlat() })
    const none = await call('grid_diff', { since: 'first', picture: false })
    expect(none.isError).toBe(true)
    expect(none.text).toContain('no change of it in its log yet')
  })
})

describe('a refusal with nothing to compare with', () => {
  it('says what can be done now', async () => {
    b = bench({ 'plan.json': twoBedFlat() })
    const none = await call('grid_diff', { picture: false })
    expect(none.isError).toBe(true)
    expect(none.text).toContain('The first change Grid makes keeps the plan as it was as the marker start')
    expect(none.text).toContain('grid_mark_start')
  })
})
