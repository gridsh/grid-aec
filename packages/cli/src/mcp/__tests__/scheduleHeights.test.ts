/**
 * FIX-14: grid_schedule's text says what the set's schedules say: each room's own height (a range
 * under a slope, one figure under a flat ceiling, none outdoors) and each opening's flat.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import { compileRooms } from '../../api'
import { roomSchedule } from '../../quantities/schedule'
import { surveyPlan } from '../../quantities/survey'
import { bench, type Bench } from './replay/harness'

/** A cabin under a duo-pitch roof at 50 degrees, eaves 2.40: its living room open to the roof, its bedroom under a flat 2.40 ceiling, and a deck. */
const CABIN = `plan "Cabin with a deck"
walls outside 0.2 inside 0.1 height 2.4
windows sill 0.9 height 1.2

floor ground "Ground floor" level 0
roof gable pitch 50 eaves 2.4 ridge runs north-south
room living "Living" living 4.0 x 7.2
room bed "Bedroom" bedroom 3.1 x 4.0 east of living height 2.4
room bath "Bathroom" bathroom 3.1 x * north of bed until living
room deck "Deck" - 7.2 x 2.0 south of living outdoor terrace
door front between living and deck, centred, 0.9 wide
door d-bed between living and bed, centred, 0.8 wide
door d-bath between living and bath, centred, 0.8 wide
window w-e in bed east, centred, 1.2 wide
`

/** Two flats side by side, with one door between them and one inside each. */
const TWO_FLATS = `plan "Two flats"
walls outside 0.3 inside 0.1 height 2.7
unit one flat "One bedroom" "Flat {n}"
  room living "Living room" living 5 x 4
  room bed    "Bedroom"     bedroom 3 x 4 east of living
  door d-bed between living and bed, 1 from south, 0.8 wide
end
repeat one 2 east as A at 0,0
door d-between between bed-A1 and living-A2, 1 from south, 0.9 wide
`

const lineOf = (text: string, id: string): string => text.split('\n').find((l) => l.includes(`"${id}"`))!

describe('FIX-14 grid_schedule says each room\'s own height and each opening\'s flat', () => {
  let b: Bench
  beforeAll(async () => {
    b = bench({})
    for (const [file, rooms] of [['cabin.json', CABIN], ['flats.json', TWO_FLATS]] as const) {
      const wrote = await b.call('grid_write_rooms', { plan: file, rooms })
      expect(wrote.isError, wrote.text).toBe(false)
    }
  })
  afterAll(() => b.close())

  it('gives the gable room its lowest to its highest, the flat-ceiling room one figure and the deck none', async () => {
    const out = compileRooms(CABIN)
    if (!out.ok) throw new Error(JSON.stringify(out))
    const rows = roomSchedule(surveyPlan(parseFloorPlan(out.file))).rows
    const living = rows.find((r) => r.name === 'Living')!
    const bed = rows.find((r) => r.name === 'Bedroom')!
    // 2.40 + 0.10 x tan 50 = 2.52 at the west face; 2.40 + 3.70 x tan 50 = 6.81 under the ridge.
    expect(living.heights!.lowest).toBeCloseTo(2.52, 2)
    expect(living.heights!.highest).toBeCloseTo(6.81, 2)
    const reply = await b.call('grid_schedule', { plan: 'cabin.json', of: 'rooms' })
    expect(reply.isError, reply.text).toBe(false)
    const lines = reply.text.split('\n')
    const of = (name: string): string => lines.find((l) => l.includes(`"${name}"`))!
    expect(of('Living')).toContain(`${living.heights!.lowest.toFixed(2)} m to ${living.heights!.highest.toFixed(2)} m high`)
    expect(of('Bedroom')).toContain(', 2.40 m high')
    expect(of('Bedroom')).not.toContain(' to ')
    expect(bed.heights).toBeUndefined()
    const deck = of('Deck')
    expect(deck).not.toMatch(/ high|height/)
    expect(deck).toContain('outdoor space')
  })

  it('names the flat on each opening line, and none where the door joins two flats', async () => {
    const reply = await b.call('grid_schedule', { plan: 'flats.json', of: 'openings' })
    expect(reply.isError, reply.text).toBe(false)
    const rows = reply.data!['rows'] as { id: string; flat?: string | null }[]
    expect(rows.length).toBeGreaterThan(0)
    // Flat A1's door to its bedroom is in Flat A1, A2's in Flat A2; the door across the party wall is in neither.
    expect(rows.map((r) => [r.id, r.flat])).toContainEqual(['d-between', null])
    for (const row of rows) {
      const text = lineOf(reply.text, row.id)
      if (row.flat === null) expect(text, row.id).not.toContain('flat')
      else expect(text, row.id).toContain(`, flat "Flat ${row.flat}"`)
    }
  })
})
