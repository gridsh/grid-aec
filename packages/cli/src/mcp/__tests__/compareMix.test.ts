/** CMD-89: grid_compare gives the change in the mix and the lettable area, and pairs rooms by place. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench } from './replay/harness'
import { lockersPlan, unitsPlan } from '../../quantities/__tests__/storePlans'

let b: Bench
beforeAll(() => {
  b = bench({ 'store.json': lockersPlan(), 'units.json': unitsPlan() })
})
afterAll(() => b.close())

type Row = { name: string; before: number | null; after: number | null; notSameRoom?: true }
type Data = {
  options: { net: number; lettable: number }[]
  comparisons: { netBefore: number; netAfter: number; rooms: Row[]; mixChange: { types: { type: string; change: number }[]; rooms: { change: number }; lettable: { before: number; after: number } } }[]
}

describe('grid_compare', () => {
  it('gives the mix by type and the lettable area, and lists a swapped room as out and new', async () => {
    const reply = await b.call('grid_compare', { plans: ['store.json', 'units.json'] })
    expect(reply.isError, reply.text).toBe(false)
    const data = reply.data as Data
    const [one] = data.comparisons
    expect(one!.mixChange.types.map((t) => t.change)).toEqual([-8, 2])
    expect(one!.mixChange.rooms.change).toBe(-6)
    expect(one!.mixChange.lettable.before).toBeCloseTo(data.options[0]!.lettable, 6)
    expect(one!.mixChange.lettable.after).toBeCloseTo(data.options[1]!.lettable, 6)
    // The verdict's net is the options table's.
    expect(one!.netBefore).toBeCloseTo(data.options[0]!.net, 6)
    expect(one!.rooms.filter((r) => r.name === 'Unit R1').map((r) => r.notSameRoom)).toEqual([true, true])
    expect(reply.text).toMatch(/Mix of the lettable rooms by type: storage [\d.]+ × [\d.]+ m 8 → 0 \(-8\); storage [\d.]+ × [\d.]+ m 0 → 2 \(\+2\); 8 → 2 rooms in all \(-6\)\. Lettable /)
    expect(reply.text).toMatch(/"Unit R1" [\d.]+ out, [\d.]+ new/)
    expect(reply.text).not.toMatch(/"Unit R1" [\d.]+ → [\d.]+/)
  })
})
