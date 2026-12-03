/**
 * ARE-132: a route across the site through grid_measure what=route: out of a villa by its door,
 * along the site's path, to the pool, the lodge or a room in the lodge, in the display unit with
 * a walking time; and between two rooms of one building that only the yard joins.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench, type Reply } from './replay/harness'

const PLAN = [
  'walls outside 0.3 inside 0.1 height 2.7',
  'floor vg "Villa ground" level 0',
  'room liv "Living" living 8 x 6 at 0,0',
  'room bed "Bedroom" bedroom 4 x 6 east of liv',
  'door dv in liv south, centred, 0.9 wide',
  'door db between liv and bed, centred, 0.9 wide',
  'room ward "Isolation" bedroom 4 x 4 at -20,0',
  'door dw in ward south, centred, 0.9 wide',
  'floor lg "Lodge ground" level 0',
  'room hall "Lodge hall" living 10 x 8 at 60,0',
  'door dl in hall south, centred, 1.2 wide',
  'plot 200 x 100 at -50,-60',
  'site path main -25,-5 75,-5 width 2 "Main walk"',
  'site pool pool 70,-20 80,-20 80,-10 70,-10 "Pool"',
]

let b: Bench
async function ok(tool: string, args: Record<string, unknown>): Promise<Reply> {
  const reply = await b.call(tool, args)
  expect(reply.isError, reply.text).toBe(false)
  return reply
}
async function refused(args: Record<string, unknown>): Promise<string> {
  const reply = await b.call('grid_measure', { plan: 'resort.json', what: 'route', ...args })
  expect(reply.isError, reply.text).toBe(true)
  return reply.text
}
interface Leg { door: string; room: string | null; building: string | null; rooms: string[]; length: number }
interface Across {
  found: boolean
  across: string
  length: number
  seconds: number
  speed: number
  speedFrom: string
  leave: Leg
  site: { length: number; offWays: number; ways: string[]; straight: boolean }
  arrive: Leg | { thing: string }
}
async function route(args: Record<string, unknown>): Promise<{ text: string; answer: Across }> {
  const reply = await ok('grid_measure', { plan: 'resort.json', what: 'route', ...args })
  return { text: reply.text, answer: (reply.data as { answer: Across }).answer }
}

beforeAll(async () => {
  b = bench({})
  await ok('grid_write_rooms', { plan: 'resort.json', rooms: PLAN.join('\n') })
  await ok('grid_set_building', { plan: 'resort.json', id: 'villa', name: 'Villa 3', floors: ['vg'] })
  await ok('grid_set_building', { plan: 'resort.json', id: 'lodge', name: 'Lodge', floors: ['lg'] })
})
afterAll(() => b.close())

describe('a route across the site (ARE-132)', () => {
  it('walks from a room out of its door, along the path, to the pool, with a time at Grid\'s own speed', async () => {
    const { text, answer } = await route({ room: 'liv', to: 'pool' })
    expect(answer).toMatchObject({ found: true, across: 'site', speedFrom: 'grid', speed: 1.2 })
    expect(answer.leave).toMatchObject({ door: 'dv', room: 'liv', building: 'villa' })
    expect(answer.site.ways).toEqual(['main'])
    expect(answer.site.straight).toBe(false)
    // About 5 m from the door to the path, 66 m along it, 5 m from it to the pool's edge.
    expect(answer.site.length).toBeGreaterThan(75)
    expect(answer.site.length).toBeLessThan(77)
    expect(answer.length).toBeCloseTo(answer.leave.length + answer.site.length, 2)
    expect(answer.seconds).toBe(Math.round(answer.length / 1.2))
    expect(text).toContain('From "Living" to "Pool (pool)": ')
    expect(text).toContain('m walked, about ')
    expect(text).toContain('at 1.2 m/s')
    expect(text).toContain('Inside: 3.30 m from "Living" to the outside face of the door "dv".')
    expect(text).toContain('Grid\'s own walking speed')
    expect(text).toContain('along "Main walk (main)"')
    expect(text).toMatch(/about 1 min \d+ s/)
  })

  it('gives the lengths in the display unit and the time at the person\'s own speed', async () => {
    const { text, answer } = await route({ room: 'liv', to: 'Pool', units: 'ft', speed: 0.8 })
    expect(answer).toMatchObject({ speedFrom: 'asked', speed: 0.8 })
    expect(answer.seconds).toBe(Math.round(answer.length / 0.8))
    expect(text).toMatch(/\d+'-\d+" walked/)
    expect(text).toContain('your speed')
  })

  it('walks from one building to another, door to door, by their nearest doors', async () => {
    const { text, answer } = await route({ from: 'villa', to: 'lodge' })
    expect(answer.leave).toMatchObject({ door: 'dv', building: 'villa', length: 0 })
    expect(answer.arrive).toMatchObject({ door: 'dl', building: 'lodge', length: 0 })
    expect(answer.site.length).toBeGreaterThan(69)
    expect(answer.site.length).toBeLessThan(72)
    expect(text).toContain('It leaves "Villa 3" by the door "dv".')
    expect(text).toContain('It reaches "Lodge" at the door "dl".')
  })

  it('walks into a room of another building at the end', async () => {
    const { text, answer } = await route({ room: 'bed', to: 'hall' })
    expect(answer.leave).toMatchObject({ door: 'dv', room: 'bed', rooms: ['bed', 'liv'] })
    expect(answer.arrive).toMatchObject({ door: 'dl', room: 'hall', rooms: ['hall'] })
    const arrive = answer.arrive as Leg
    expect(arrive.length).toBeGreaterThan(3)
    expect(answer.length).toBeCloseTo(answer.leave.length + answer.site.length + arrive.length, 2)
    expect(text).toContain('through "Living" to the outside face of the door "dv"')
    expect(text).toContain('Inside again:')
  })

  it('takes two rooms of one building that no way joins inside out across the yard', async () => {
    const { text, answer } = await route({ room: 'ward', to: 'bed' })
    expect(answer.found).toBe(true)
    expect(answer.leave).toMatchObject({ door: 'dw', room: 'ward' })
    expect(answer.arrive).toMatchObject({ door: 'dv', room: 'bed' })
    expect(text).toContain('No way joins them inside the building')
  })

  it('answers a route the plan joins inside exactly as before', async () => {
    const { answer } = await route({ room: 'liv', to: 'bed' })
    expect(answer.across).toBeUndefined()
    expect((answer as unknown as { rooms: string[] }).rooms).toEqual(['liv', 'bed'])
  })

  it('refuses a building and a room in it, the walk arguments it does not take and speed elsewhere', async () => {
    expect(await refused({ room: 'liv', to: 'villa' })).toContain('are in the same building, "Villa 3"')
    expect(await refused({ room: 'liv', to: 'pool', width: 0.7 })).toContain('not "width"')
    const reply = await b.call('grid_measure', { plan: 'resort.json', what: 'room', room: 'liv', speed: 1 })
    expect(reply.isError).toBe(true)
    expect(reply.text).toContain('speed is for a route across the site only')
  })
})
