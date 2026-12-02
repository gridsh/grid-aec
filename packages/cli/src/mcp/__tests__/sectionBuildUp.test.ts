/**
 * SHT-62: `grid_view kind=section` says what it drew inside and under the cut, and gives it in its
 * data (`section.buildUp`). The house is 9 × 10 m to its outside faces, its outside walls 0.3 m,
 * one storey on the ground under a flat roof Grid takes.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench, type Reply } from './replay/harness'

const HOUSE = ['walls outside 0.3 inside 0.1 height 2.7', 'room living "Living" living 8.4 x 9.4 at 0.3,0.3', 'door front in living south, centred, 0.9 wide, opens in']
const CUT = { from: [-1, 3], to: [10, 3] }

let b: Bench
async function ok(tool: string, args: Record<string, unknown>): Promise<Reply> {
  const reply = await b.call(tool, args)
  expect(reply.isError, reply.text).toBe(false)
  return reply
}

beforeAll(async () => {
  b = bench({})
  await ok('grid_write_rooms', { plan: 'house.json', rooms: HOUSE.join('\n') })
})
afterAll(() => b.close())

interface BuildUpData {
  readonly parts: readonly { readonly part: string; readonly id: string; readonly layers: readonly { readonly kind: string; readonly thickness: number }[] }[]
  readonly footings: readonly { readonly kind: string; readonly under: string; readonly bottom: number }[]
  readonly falls: readonly { readonly floor: string; readonly fall: number }[]
  readonly notes: readonly { readonly kind: string }[]
}

describe('a section answer with its build-ups', () => {
  it('counts what it drew, lists what it took and gives each part, footing and fall in its data', async () => {
    const reply = await ok('grid_view', { plan: 'house.json', kind: 'section', cut: CUT })
    expect(reply.text).toMatch(/Drawn inside and under the cut: \d+ layers and \d+ membranes, 2 footings and ground beams, 0 ceiling voids/)
    expect(reply.text).toContain("listed: The layers in the walls, slabs and roofs cut are Grid's typical build-up")
    const built = (reply.data as { section: { buildUp: BuildUpData } }).section.buildUp
    const walls = built.parts.filter((p) => p.part === 'wall')
    expect(walls).toHaveLength(2)
    for (const wall of walls) expect(wall.layers.map((l) => l.kind)).toEqual(['solid', 'cavity', 'insulation', 'solid'])
    expect(built.parts.some((p) => p.part === 'slab' && p.layers[0]!.kind === 'screed')).toBe(true)
    expect(built.footings.map((f) => `${f.kind} ${f.under}`)).toEqual(['strip wall', 'strip wall'])
    expect(built.falls).toHaveLength(1)
    expect(built.notes.map((n) => n.kind)).toEqual(['build-up', 'footing', 'fall'])
  })
})
