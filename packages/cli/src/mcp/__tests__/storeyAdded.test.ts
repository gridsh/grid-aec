/**
 * LVL-52: a storey added on top of a five-storey block of flats, written again as rooms text with a
 * floor copied from the ground floor, takes the stair, the lift and the building with it, and the
 * write and grid_diff say first that a storey was added.
 */
import { readFileSync } from 'fs'
import { join } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { compileRoomsText } from '@ongrid/floorplan/rooms'
import { safeParseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { raiseCores, storeysLines } from '../../command/storeysRaised'
import { english } from '@ongrid/floorplan/messages'
import { bench, type Bench, type Reply } from './replay/harness'

const BLOCK = [
  'walls outside 0.3 inside 0.1 height 2.7',
  'unit home flat "Two bedroom" "Flat {n}"',
  '  room liv "Living" living 8 x 8 at 0,0',
  'end',
  'building block "Block A"',
  'floor l0 "Ground" level 0 height 2.7',
  'room lobby "Lobby" corridor 4 x 8 at 0,0',
  'room st "Stair" stair 3 x 6 east of lobby through l4',
  'room lift "Lift" lift 2 x 2 north of st through l4',
  'place home as {level}01 west of lobby',
  'door d1 in lobby south, centred, 0.9 wide',
  'door d2 between lobby and st, centred, 0.9 wide',
  'door d3 between lobby and liv-001, centred, 0.9 wide',
  'floor l1 "First" level 1 copy l0 with openings',
  'floor l2 "Second" level 2 copy l0 with openings',
  'floor l3 "Third" level 3 copy l0 with openings',
  'floor l4 "Fourth" level 4 copy l0 with openings',
  'end',
  'stair s1 from l0 to l1 in st, 1.2 wide, U, runs north',
  'stair s2 from l1 to l2 in l1-st, 1.2 wide, U, runs north',
  'stair s3 from l2 to l3 in l2-st, 1.2 wide, U, runs north',
  'stair s4 from l3 to l4 in l3-st, 1.2 wide, U, runs north',
]
const FIFTH = 'floor l5 "Fifth" level 5 copy l0 with openings'
/** The block with a fifth storey written inside its building block, or after its end. */
const inside = (): string => [...BLOCK.slice(0, 17), FIFTH, ...BLOCK.slice(17)].join('\n')
const after = (): string => [...BLOCK, FIFTH].join('\n')

const compiled = (text: string): FloorPlan => {
  const plan = compileRoomsText(text).plan
  expect(plan).not.toBeNull()
  return safeParseFloorPlan(plan)!
}

let b: Bench
type Part = Record<string, unknown>
const file = (name: string): Record<string, unknown> => JSON.parse(readFileSync(join(b.folder, name), 'utf8')) as Record<string, unknown>
const list = (plan: Record<string, unknown>, key: string): Part[] => (plan[key] as Part[] | undefined) ?? []
async function call(tool: string, args: Record<string, unknown>): Promise<Reply> {
  const reply = await b.call(tool, args)
  expect(reply.isError, reply.text).toBe(false)
  return reply
}

beforeAll(() => {
  b = bench({})
})
afterAll(() => b.close())

describe('the rooms text raised to a storey added on top', () => {
  const before = (): FloorPlan => compiled(BLOCK.join('\n'))

  it('takes the stair, the lift, a flight and the building up to the new floor', () => {
    for (const text of [inside(), after()]) {
      const raised = raiseCores(text, before())
      expect(raised.text).toContain('room st "Stair" stair 3 x 6 east of lobby through l5')
      expect(raised.text).toContain('room lift "Lift" lift 2 x 2 north of st through l5')
      expect(raised.text).toContain('stair s4-l5 from l4 to l5 in l4-st, 1.2 wide, U, runs north')
      const plan = compiled(raised.text)
      expect(plan.buildings?.[0]?.floors).toEqual(['l0', 'l1', 'l2', 'l3', 'l4', 'l5'])
      // The new floor holds one stair room and one lift, the risen ones.
      const on5 = plan.rooms.filter((r) => r.floor === 'l5')
      expect(on5.filter((r) => r.use === 'stair')).toHaveLength(1)
      expect(on5.filter((r) => r.use === 'lift')).toHaveLength(1)
      expect(plan.stairs?.find((s) => s.to === 'l5')).toMatchObject({ id: 's4-l5', from: 'l4' })
      const said = raised.said.map(english)
      expect(said[0]).toContain('now rise through "l5"')
      expect(said.join('\n')).toContain('flight "s4-l5" from "l4" to "l5"')
    }
    // Written after the block's end, the block is written in the floors form, its levels stated.
    const raised = raiseCores(after(), before())
    expect(raised.text).toContain('building block "Block A" floors l0 l1 l2 l3 l4 l5')
    expect(raised.said.map(english).join('\n')).toContain('Floor "l5" joins building "block"')
  })

  it('leaves a text that adds no floor on top as it came', () => {
    const text = BLOCK.join('\n')
    expect(raiseCores(text, before())).toEqual({ text, said: [] })
  })

  it('says the storeys, the height and the homes before and after', () => {
    const lines = storeysLines(before(), compiled(raiseCores(inside(), before()).text)).map(english)
    expect(lines).toHaveLength(1)
    expect(lines[0]).toMatch(/^Storeys added: building "block" 5 → 6 storeys \(new: "l5"\), height [\d.]+ → [\d.]+ m, homes 5 → 6\.$/)
    expect(storeysLines(before(), before())).toEqual([])
  })
})

describe('grid_write_rooms and grid_diff with a storey added on top', () => {
  it('writes the risen cores, leads the answer with the storeys and the diff says it first', async () => {
    await call('grid_write_rooms', { plan: 'block.json', rooms: BLOCK.join('\n') })
    await call('grid_mark_start', { plan: 'block.json' })
    const text = (await call('grid_describe', { plan: 'block.json', as: 'rooms' })).text
    const reply = await call('grid_write_rooms', { plan: 'block.json', rooms: `${text}\n${FIFTH}` })
    const lines = reply.text.split('\n')
    const wrote = lines.findIndex((l) => l.startsWith('Wrote '))
    expect(lines[wrote + 1]).toMatch(/^Storeys added: building "block" 5 → 6 storeys \(new: "l5"\)/)
    expect(reply.text).toContain('flight "s4-l5" from "l4" to "l5"')
    const plan = file('block.json')
    expect((plan['buildings'] as Part[])[0]?.['floors']).toEqual(['l0', 'l1', 'l2', 'l3', 'l4', 'l5'])
    expect(list(plan, 'stairs').find((s) => s['to'] === 'l5')).toMatchObject({ from: 'l4' })
    // The read-back gives the raised text.
    expect((await call('grid_describe', { plan: 'block.json', as: 'rooms' })).text).toContain('through l5')
    const diff = await call('grid_diff', { plan: 'block.json', picture: false })
    const told = diff.text.split('\n')
    expect(told[told.findIndex((l) => l.startsWith('Compared with')) + 1]).toMatch(/^Storeys added: building "block" 5 → 6 storeys/)
  })
})

describe('grid_add_storey laid out like a floor with a wall through the top', () => {
  it('copies no second wall where one rises through the new floor', async () => {
    // The core's wall between the lift and the stair stands on the ground floor and rises through the old top.
    const plan = compiled(BLOCK.join('\n')) as unknown as Record<string, unknown>
    const walls = list(plan, 'walls').map((w) => (w['id'] === 'l0-w-lift-st' ? { ...w, through: 'l4' } : w))
    b.write('core.json', { ...plan, walls })
    const reply = await call('grid_add_storey', { plan: 'core.json', building: 'block', like: 'l0', out: 'core6.json' })
    expect(reply.text).toContain('1 wall')
    const raised = file('core6.json')
    expect(list(raised, 'walls').find((w) => w['id'] === 'l0-w-lift-st')).toMatchObject({ through: 'l5' })
    expect(list(raised, 'walls').filter((w) => w['floor'] === 'l5' && /w-lift-st/.test(w['id'] as string))).toEqual([])
  })
})
