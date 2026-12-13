/**
 * SHT-99: the set's own tables and labels say what is so. Each figure is worked out by hand from
 * the plan's geometry and read back from the pages Grid prints.
 */
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { describe, expect, it } from 'vitest'
import { EXAMPLE_BUILD_UPS, validatePlan } from '@ongrid/floorplan/geometry'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import type { SvgChild, SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import { compileRooms } from '../../../api'
import { openingSchedule, roomSchedule, roomScheduleCsv } from '../../../quantities/schedule'
import { surveyPlan } from '../../../quantities/survey'
import { wallTakeoff } from '../../../quantities/takeoff'
import { sheetMeasure } from '../../drawingFiles'
import { constructionSet } from '../build'
import type { SetPage } from '../page'
import { OPENINGS_COUNT, ROOM_ROW_MARK, ROOMS_COUNT, SCHEDULE_ROW_MARK } from '../schedules'
import { segmentHeight, TAKEOFF_ROW_TAG, TAKEOFF_SEGMENTS_COUNT } from '../takeoff'
import { leadersCross } from '../types'

const date = new Date('2026-12-12T12:00:00Z')
const measure = await sheetMeasure()

const isNode = (child: SvgChild): child is SvgNode => typeof child !== 'string'
function all(nodes: readonly SvgChild[]): SvgNode[] {
  return nodes.filter(isNode).flatMap((node) => [node, ...all(node.children)])
}
const textOf = (node: SvgNode): string => node.children.filter((c): c is string => typeof c === 'string').join('')
const texts = (pages: readonly SetPage[]): SvgNode[] => pages.flatMap((page) => all(page.nodes)).filter((node) => node.tag === 'text')
const partTexts = (pages: readonly SetPage[], part: string): string[] => texts(pages).filter((node) => node.attrs['data-part'] === part).map(textOf)
const pagesOf = (pages: readonly SetPage[], family: string): SetPage[] => pages.filter((page) => page.family === family)

/** A table's rows as printed: each row's texts, left to right, by the line they stand on, on each page. */
function tableRows(page: SetPage): string[][] {
  const byLine = new Map<string, { x: number; text: string }[]>()
  for (const node of all(page.nodes).filter((n) => n.tag === 'text')) {
    const key = String(Math.round(Number(node.attrs['y']) * 10))
    const line = byLine.get(key) ?? []
    line.push({ x: Number(node.attrs['x']), text: textOf(node) })
    byLine.set(key, line)
  }
  return [...byLine.values()].map((line) => line.sort((a, b) => a.x - b.x).map((t) => t.text))
}

function written(text: string): FloorPlan {
  const out = compileRooms(text)
  if (!out.ok) throw new Error(JSON.stringify(out))
  return parseFloorPlan(out.file)
}

async function setOf(plan: FloorPlan): Promise<readonly SetPage[]> {
  return (await constructionSet({ file: 'plan.json', plan, ...validatePlan(plan) }, { name: 'Test', words: null, firm: null, language: 'en', date, measure })).pages
}

const SAMPLE = parseFloorPlan(JSON.parse(readFileSync(resolve(__dirname, '../../../../../../docs/samples/house.json'), 'utf8')))

/**
 * A cabin 7.20 by 7.20 inside walls 0.20 thick, under a duo-pitch roof at 50° with its eaves at
 * 2.40 and its ridge running north to south: its west and east walls are its eaves walls. Between
 * the walls' centre lines it is 7.40 wide, so the ridge stands 3.70 in from each, at
 * 2.40 + 3.70 × tan 50° = 2.40 + 3.70 × 1.19175 = 6.809. The living room, 4.00 wide on the west,
 * is open to the roof: lowest at its west face, 0.10 in from the centre line, at
 * 2.40 + 0.10 × 1.19175 = 2.519 (2.52); highest under the ridge, 3.70 from the west centre line,
 * inside the living room's 4.00, at 6.809 (6.81). The bedroom states a flat ceiling at 2.40. A deck
 * 7.20 by 2.00 lies south of the cabin, outdoor space under no ceiling.
 */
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

describe('the room schedule\'s total counts its rows (D23)', () => {
  it('prints the sample house\'s 12 rooms over its 12 rows, 11 in the area, and 20 openings over 20 rows', async () => {
    const pages = await setOf(SAMPLE)
    const schedules = pagesOf(pages, 'schedules')
    const rows = roomSchedule(surveyPlan(SAMPLE)).rows
    // 12 rows; one is a room no total area counts.
    expect(rows).toHaveLength(12)
    expect(rows.filter((r) => r.notCounted !== undefined)).toHaveLength(1)
    expect(partTexts(schedules, ROOM_ROW_MARK)).toHaveLength(12)
    expect(partTexts(schedules, ROOMS_COUNT)).toEqual(['12 rooms, 11 in the area'])
    // 10 doors, 8 windows and 2 openings: 20 rows.
    expect(openingSchedule(surveyPlan(SAMPLE)).rows).toHaveLength(20)
    expect(partTexts(schedules, SCHEDULE_ROW_MARK)).toHaveLength(20)
    expect(partTexts(schedules, OPENINGS_COUNT)).toEqual(['10 doors, 8 windows, 2 openings'])
  }, 60_000)

  it('counts the take-off\'s segments: one row each, the total the same', async () => {
    const pages = await setOf(SAMPLE)
    const takeoff = pagesOf(pages, 'take-off')
    const segments = wallTakeoff(surveyPlan(SAMPLE)).segments.length
    expect(partTexts(takeoff, TAKEOFF_ROW_TAG)).toHaveLength(segments)
    expect(partTexts(takeoff, TAKEOFF_SEGMENTS_COUNT)).toEqual([String(segments)])
  }, 60_000)

  it('says one room and one door in the singular', async () => {
    const one = written('plan "One room"\nwalls outside 0.2 height 2.4\nroom only "Room" living 3 x 3\ndoor d in only south, centred, 0.9 wide\n')
    const schedules = pagesOf(await setOf(one), 'schedules')
    expect(partTexts(schedules, ROOMS_COUNT)).toEqual(['1 room'])
    expect(partTexts(schedules, OPENINGS_COUNT)).toEqual(['1 door, 0 windows, 0 openings'])
  }, 60_000)
})

describe('heights are each room\'s own (D23)', () => {
  const plan = written(CABIN)
  const rows = roomSchedule(surveyPlan(plan)).rows
  const row = (name: string) => rows.find((r) => r.name === name)!

  it('gives the deck no height, the living room open to the roof 2.52 to 6.81, the bedroom 2.40', () => {
    expect(row('Deck').height).toBeNull()
    expect(row('Deck').heights).toBeUndefined()
    expect(row('Living').heights!.lowest).toBeCloseTo(2.4 + 0.1 * Math.tan((50 * Math.PI) / 180), 3)
    expect(row('Living').heights!.highest).toBeCloseTo(2.4 + 3.7 * Math.tan((50 * Math.PI) / 180), 3)
    expect(row('Living').heights!.lowest.toFixed(2)).toBe('2.52')
    expect(row('Living').heights!.highest.toFixed(2)).toBe('6.81')
    expect(row('Bedroom').height).toBe(2.4)
    expect(row('Bedroom').heights).toBeUndefined()
  })

  it('prints them so on the room schedule: an empty cell for the deck, the living room\'s two heights', async () => {
    const [schedule] = pagesOf(await setOf(plan), 'schedules').filter((p) => p.title === 'Room schedule')
    const printed = tableRows(schedule!)
    const of = (name: string): string[] => printed.find((cells) => cells.includes(name))!
    // Number, name, use, area, height: the deck's row has no height cell; 7.20 × 2.00 = 14.4 m².
    expect(of('Deck')).toEqual([expect.any(String), 'Deck', '14.4'])
    expect(of('Living').at(-1)).toBe('2.52 to 6.81 m')
    expect(of('Bedroom').at(-1)).toBe('2.40 m')
  }, 60_000)

  it('writes the lowest height in a column of its own in the CSV', () => {
    const csv = roomScheduleCsv(roomSchedule(surveyPlan(plan))).split('\n')
    expect(csv[0]).toContain('lowest height m')
    expect(csv.find((line) => line.includes('"Living"') || line.includes(',Living,'))).toContain('2.519')
  })
})

describe('the take-off by wall gives each wall its own height (D23)', () => {
  /** The cabin with every wall written 6.81 high, the ridge's, as the sets the readers saw did. */
  const plan = written(CABIN)
  const tall: FloorPlan = { ...plan, walls: plan.walls.map((w) => (w.height > 0 ? { ...w, height: 6.809 } : w)) }

  for (const [label, drawn] of [['as written', plan], ['with its walls written at the ridge\'s 6.81', tall]] as const) {
    it(`reads the west eaves wall 2.40 high and its face 7.20 × 2.40 = 17.28 m², ${label}`, () => {
      const segments = wallTakeoff(surveyPlan(drawn)).segments
      const west = segments.find((s) => s.faces.some((f) => f.rooms.includes('living') && Math.abs(f.length - 7.2) < 1e-6))!
      expect(segmentHeight(west).toFixed(2)).toBe('2.40')
      const face = west.faces.find((f) => f.rooms.includes('living'))!
      expect(face.gross.toFixed(2)).toBe('17.28')
    })
  }

  it('prints 2.40 on the sheet for that wall, never the 6.81 it states', async () => {
    const segments = wallTakeoff(surveyPlan(tall)).segments
    const west = segments.find((s) => s.faces.some((f) => f.rooms.includes('living') && Math.abs(f.length - 7.2) < 1e-6))!
    const printed = pagesOf(await setOf(tall), 'take-off').flatMap(tableRows)
    const line = printed.find((cells) => cells[0] === west.tag)!
    expect(line[2]).toBe('2.40 m')
    expect(printed.flat()).not.toContain('6.81 m')
  }, 60_000)
})

/** One flat type placed four times, two of them mirrored, its rooms named alike in every flat. */
const FOUR_FLATS = [
  'plan "Four flats"',
  'walls outside 0.3 inside 0.1 height 2.7',
  'unit one flat "One bedroom" "Flat {n}"',
  '  room living "Living room" living 5 x 4',
  '  room bed    "Bedroom"     bedroom 3 x 4 east of living',
  '  door d-bed between living and bed, 1 from south, 0.8 wide',
  'end',
  'repeat one 2 east as A at 0,0',
  'repeat one 2 east as B north of A1 mirror east-west',
].join('\n')

describe('a plan of four flats names each row\'s flat', () => {
  const plan = written(FOUR_FLATS)

  it('gives four flats of two rooms each, every room and opening in one', () => {
    expect((plan.flats ?? []).map((f) => f.id)).toHaveLength(4)
    const survey = surveyPlan(plan)
    expect(roomSchedule(survey).rows.every((r) => typeof r.flat === 'string')).toBe(true)
    expect(openingSchedule(survey).rows.every((r) => typeof r.flat === 'string')).toBe(true)
  })

  it('prints no two rows of the room schedule alike, past their numbers, each naming its flat', async () => {
    const flats = new Map((plan.flats ?? []).map((f) => [f.id, f.name ?? f.id]))
    const pages = pagesOf(await setOf(plan), 'schedules')
    const rooms = pages.filter((p) => p.title === 'Room schedule').flatMap(tableRows).filter((cells) => cells.includes('Living room') || cells.includes('Bedroom'))
    expect(rooms).toHaveLength(8)
    const read = rooms.map((cells) => cells.slice(1).join(' | '))
    expect(new Set(read).size).toBe(8)
    for (const cells of rooms) expect([...flats.values()].some((name) => cells.includes(name))).toBe(true)
    // The door and window schedule names the flat of each too: its four doors.
    const openings = pages.filter((p) => p.title === 'Door and window schedule').flatMap(tableRows).filter((cells) => /^D\d+$/.test(cells[0] ?? ''))
    expect(openings).toHaveLength(4)
    for (const cells of openings) expect([...flats.values()].some((name) => cells.includes(name))).toBe(true)
  }, 60_000)
})

describe('types print no layer of 0 mm, and their leaders do not cross (D19)', () => {
  /** A room 3.00 × 3.00 whose walls take a type of 12.5 mm board, a 0 mm vapour barrier and 90 mm studs. */
  function typed(): FloorPlan {
    const plan = written('plan "Typed"\nwalls outside 0.1025 height 2.4\nroom only "Room" living 3 x 3\ndoor d in only south, centred, 0.9 wide\n')
    return parseFloorPlan({
      ...plan,
      types: { walls: [{ id: 'stud', name: 'Stud wall', buildUp: 'stud-vcl' }] },
      buildUps: [...EXAMPLE_BUILD_UPS, { id: 'stud-vcl', name: 'Stud wall with a vapour barrier', layers: [{ material: 'Board', thickness: 0.0125 }, { material: 'Vapour barrier', thickness: 0, kind: 'membrane' }, { material: 'Timber stud', thickness: 0.09 }] }],
      walls: plan.walls.map((w) => ({ ...w, wallType: 'stud' })),
    })
  }

  it('draws the vapour barrier as a line, names it once by its material alone, and prints no 0 mm', async () => {
    const [types] = pagesOf(await setOf(typed()), 'wall-types')
    const words = texts([types!]).map(textOf)
    expect(words.filter((w) => /(^|\D)0 mm/.test(w))).toEqual([])
    expect(words.filter((w) => w.includes('Vapour barrier'))).toEqual(['Vapour barrier'])
    expect(all(types!.nodes).filter((n) => n.attrs['data-part'] === 'membrane')).toHaveLength(1)
    expect(words).toEqual(expect.arrayContaining(['12.5 mm Board', '90 mm Timber stud']))
  }, 60_000)

  it('finds two leaders that cross, and none among the set\'s own', async () => {
    expect(leadersCross([[{ x: 0, y: 0 }, { x: 10, y: 10 }], [{ x: 0, y: 10 }, { x: 10, y: 0 }]])).toBe(true)
    expect(leadersCross([[{ x: 0, y: 0 }, { x: 10, y: 5 }], [{ x: 0, y: 10 }, { x: 10, y: 12 }]])).toBe(false)
    const pages = await setOf(typed())
    const leaders = [...pagesOf(pages, 'wall-types'), ...pagesOf(pages, 'details')].map((page) => all(page.nodes).filter((n) => n.attrs['data-part'] === 'leader').map((n) => [...String(n.attrs['d']).matchAll(/[ML](-?[\d.]+),(-?[\d.]+)/g)].map((m) => ({ x: Number(m[1]), y: Number(m[2]) }))))
    expect(leaders.flat().length).toBeGreaterThan(0)
    for (const page of leaders) expect(leadersCross(page)).toBe(false)
  }, 60_000)
})
