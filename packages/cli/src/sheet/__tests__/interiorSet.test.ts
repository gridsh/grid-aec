import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import type { SheetWords } from '@ongrid/floorplan/types/sheet'
import type { SvgChild, SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import type { LoadedPlan } from '../../command/plan'
import { roomSchedule, roomScheduleCsv } from '../../quantities/schedule'
import { surveyPlan } from '../../quantities/survey'
import { sheetMeasure } from '../drawingFiles'
import { constructionSet } from '../set/build'
import { interiorViews } from '../set/interiors'
import type { SetPage } from '../set/page'

/**
 * SHT-72: the construction set draws every wall of each kitchen, bathroom, toilet and utility
 * room from inside, one view a wall, and marks them on the plans; and its room schedule gives
 * each room's floor, walls, ceiling and skirting finishes beside its area.
 */

const wall = (id: string, start: number[], end: number[]) => ({ id, start, end, thickness: 0.2, height: 2.7 })

/**
 * A bathroom 2.40 m by 1.80 m inside (2.60 by 2.00 on its walls' centre lines) and 2.50 m high,
 * north the top of the drawing: a 1.70 m bath along the south wall, the long one, and a door
 * 0.80 m wide and 2.10 m high in the east wall, a short one.
 */
function bathroom(extra: Record<string, unknown> = {}): FloorPlan {
  return parseFloorPlan({
    walls: [wall('s', [0, 0], [2.6, 0]), wall('e', [2.6, 0], [2.6, 2]), wall('n', [2.6, 2], [0, 2]), wall('w', [0, 2], [0, 0])],
    rooms: [{ id: 'bath', name: 'Bathroom', use: 'bathroom', boundary: ['s', 'e', 'n', 'w'], height: 2.5 }],
    openings: [{ id: 'd1', wall: 'e', type: 'door', offset: 0.5, width: 0.8, height: 2.1 }],
    items: [{ id: 'tub', kind: 'bath', at: [0.95, 0.45], size: [1.7, 0.7], height: 0.55 }],
    ...extra,
  })
}

/** Four rooms 3 m square on their walls' centre lines in a row: two bathrooms, a kitchen and a bedroom. */
function row(): FloorPlan {
  const uses = [['b1', 'Bathroom', 'bathroom'], ['b2', 'Shower room', 'bathroom'], ['k', 'Kitchen', 'kitchen'], ['bed', 'Bedroom', 'bedroom']] as const
  return parseFloorPlan({
    walls: [
      ...uses.map((_, i) => wall(`s${i}`, [3 * i, 0], [3 * i + 3, 0])),
      ...uses.map((_, i) => wall(`n${i}`, [3 * i + 3, 3], [3 * i, 3])),
      ...[0, 1, 2, 3, 4].map((i) => wall(`v${i}`, [3 * i, 0], [3 * i, 3])),
    ],
    rooms: uses.map(([id, name, use], i) => ({ id, name, use, boundary: [`s${i}`, `v${i + 1}`, `n${i}`, `v${i}`] })),
    openings: [],
  })
}

const loaded = (plan: FloorPlan): LoadedPlan => ({ file: 'plan.json', plan, issues: [], broken: new Set() })

/** SHT-87: the interior elevations are printed only on request, so the set names them (and the plans that carry their marks) in its list. */
const LISTED: SheetWords = { version: '1', sheets: { list: ['plans', 'interior-elevations'] } }

async function setOf(plan: FloorPlan, words: SheetWords | null = LISTED): Promise<readonly SetPage[]> {
  const set = await constructionSet(loaded(plan), { name: 'House', words, firm: null, language: 'en', date: new Date('2026-12-01T00:00:00Z'), measure: await sheetMeasure() })
  return set.pages
}

function nodesWhere(nodes: readonly SvgChild[], test: (node: SvgNode) => boolean): SvgNode[] {
  return nodes.flatMap((node) => (typeof node === 'string' ? [] : [...(test(node) ? [node] : []), ...nodesWhere(node.children, test)]))
}
const textsOf = (nodes: readonly SvgChild[]): string[] => nodes.flatMap((node) => (typeof node === 'string' ? [node] : textsOf(node.children)))
const part = (name: string) => (node: SvgNode): boolean => node.attrs['data-part'] === name

describe('interior elevations in the construction set (SHT-72)', () => {
  it('draws the bathroom\'s four walls: the bath wall 2.40 m wide and 2.50 m high with the bath 1.70 m long, the door wall with its door 0.80 by 2.10 m', () => {
    const views = interiorViews(bathroom())
    expect(views.map((v) => [v.number, v.faces])).toEqual([[1, 'north'], [2, 'east'], [3, 'south'], [4, 'west']])
    const bathWall = views.find((v) => v.faces === 'south')!.elevation
    expect(bathWall.width).toBeCloseTo(2.4, 9)
    expect(bathWall.height).toBe(2.5)
    const tub = bathWall.items.find((item) => item.id === 'tub')!
    expect(tub.u1 - tub.u0).toBeCloseTo(1.7, 9)
    const doorWall = views.find((v) => v.faces === 'east')!.elevation
    expect(doorWall.width).toBeCloseTo(1.8, 9)
    const door = doorWall.openings.find((o) => o.id === 'd1')!
    expect(door.u1 - door.u0).toBeCloseTo(0.8, 9)
    expect(door.top - door.bottom).toBeCloseTo(2.1, 9)
  })

  // On A3 the four views of the bathroom fit one sheet at 1:50 and not at 1:25; on A1 they fit at 1:20.
  it.each([
    ['A3', undefined, 50],
    ['A1', 'A1', 20],
  ] as const)('puts them on one %s sheet of their own at the largest scale they fit, each titled by its number, room and wall, the bath drawn 1.70 m long to scale', async (_paper, paper, scale) => {
    const pages = await setOf(paper === undefined ? bathroom() : bathroom({ sheets: { paper } }))
    const interior = pages.filter((page) => page.family === 'interior-elevations')
    expect(interior).toHaveLength(1)
    const sheet = interior[0]!
    expect(sheet.title).toBe('Interior elevations: Bathroom')
    expect(sheet.scale).toBe(`1:${scale}`)
    expect(nodesWhere(sheet.nodes, part('view-title')).map((node) => textsOf([node]).join(''))).toEqual([
      '1. Bathroom, north wall', '2. Bathroom, east wall', '3. Bathroom, south wall', '4. Bathroom, west wall',
    ])
    // The bath wall's drawing: its picture in metres, laid on paper at 1000/N mm a metre: 20 mm at
    // 1:50, so the bath is 34 mm long; 50 mm at 1:20, so it is 85 mm.
    const drawings = nodesWhere(sheet.nodes, part('side-drawing'))
    expect(drawings).toHaveLength(4)
    const bathDrawing = drawings[2]!
    const [, , viewWidth] = String(bathDrawing.attrs['viewBox']).split(' ').map(Number)
    const millimetresPerMetre = Number(bathDrawing.attrs['width']) / viewWidth!
    expect(millimetresPerMetre).toBeCloseTo(1000 / scale, 3)
    const tub = nodesWhere([bathDrawing], (node) => node.attrs['data-part'] === 'interior-item' && node.attrs['data-id'] === 'tub')[0]!
    const blocks = nodesWhere([tub], (node) => node.tag === 'rect')
    const left = Math.min(...blocks.map((b) => Number(b.attrs['x'])))
    const right = Math.max(...blocks.map((b) => Number(b.attrs['x']) + Number(b.attrs['width'])))
    expect((right - left) * millimetresPerMetre).toBeCloseTo(scale === 50 ? 34 : 85, 3)
    // The face's outline 2.40 by 2.50 m, the floor and ceiling levels beside it.
    const outline = nodesWhere([bathDrawing], part('interior-outline'))[0]!
    expect(Number(outline.attrs['width'])).toBeCloseTo(2.4, 3)
    expect(Number(outline.attrs['height'])).toBeCloseTo(2.5, 3)
    expect(textsOf([bathDrawing])).toEqual(expect.arrayContaining(['Floor ±0.000', 'Ceiling +2.500']))
    // The door wall's drawing: the door 0.80 by 2.10 m.
    const door = nodesWhere([drawings[1]!], (node) => node.attrs['data-part'] === 'interior-opening' && node.attrs['data-id'] === 'd1')[0]!
    expect(Number(door.attrs['width'])).toBeCloseTo(0.8, 3)
    expect(Number(door.attrs['height'])).toBeCloseTo(2.1, 3)
  }, 120_000)

  // SHT-87: with no list the set prints no interior elevation, and its plans carry no mark for one.
  it('prints no interior elevation and marks none on the plans when the set has no list of sheets', async () => {
    const pages = await setOf(bathroom(), null)
    expect(pages.filter((page) => page.family === 'interior-elevations')).toHaveLength(0)
    expect(pages.filter((page) => page.number.startsWith('A-4'))).toHaveLength(0)
    const plan = pages.find((page) => page.family === 'plans')!
    expect(nodesWhere(plan.nodes, part('interior-mark'))).toHaveLength(0)
    const cover = pages.find((page) => page.family === 'cover')!
    expect(textsOf(cover.nodes).some((text) => text.startsWith('Interior elevation mark'))).toBe(false)
    // Naming the family in the list brings back the one interior sheet of the bathroom, and the marks.
    const listed = await setOf(bathroom(), { version: '1', sheets: { list: ['cover', 'site', 'setting-out', 'plans', 'roof', 'services', 'elevations', 'sections', 'interior-elevations', 'wall-types', 'details', 'structure', 'schedules', 'take-off'] } })
    expect(listed.length - pages.length).toBe(1)
    expect(listed.filter((page) => page.family === 'interior-elevations')).toHaveLength(1)
  }, 120_000)

  it('marks the views on the plan, an arrow a wall numbered as its view, and lists the mark on the cover', async () => {
    const pages = await setOf(bathroom())
    const plan = pages.find((page) => page.family === 'plans')!
    const marks = nodesWhere(plan.nodes, part('interior-mark'))
    expect(marks).toHaveLength(1)
    expect(nodesWhere(marks, part('interior-mark-view')).map((node) => textsOf([node]).join(''))).toEqual(['1', '2', '3', '4'])
    const cover = pages.find((page) => page.family === 'cover')!
    expect(textsOf(cover.nodes).some((text) => text.startsWith('Interior elevation mark'))).toBe(true)
    expect(textsOf(cover.nodes)).toContain('Interior elevations: Bathroom')
  }, 120_000)

  it('draws exactly the views of the two bathrooms and the kitchen, and none of the bedroom', async () => {
    const views = interiorViews(row())
    expect([...new Set(views.map((v) => v.room.id))]).toEqual(['b1', 'b2', 'k'])
    expect(views).toHaveLength(12)
    expect(views.map((v) => v.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])
    const pages = await setOf(row())
    const titles = pages.filter((page) => page.family === 'interior-elevations').flatMap((page) => nodesWhere(page.nodes, part('view-title')).map((node) => textsOf([node]).join('')))
    expect(titles).toHaveLength(12)
    expect(titles.filter((title) => title.includes('Bedroom'))).toEqual([])
    expect(titles.slice(4, 8)).toEqual(['5. Shower room, north wall', '6. Shower room, east wall', '7. Shower room, south wall', '8. Shower room, west wall'])
    const plan = pages.find((page) => page.family === 'plans')!
    expect(nodesWhere(plan.nodes, part('interior-mark')).map((node) => node.attrs['data-id'])).toEqual(['b1', 'b2', 'k'])
  }, 120_000)

  it('draws no interior sheet and no mark for a plan with no such room, nor when the firm\'s list leaves the family out', async () => {
    const plain = parseFloorPlan({ ...JSON.parse(JSON.stringify(bathroom())), rooms: [{ id: 'bath', name: 'Study', use: 'study', boundary: ['s', 'e', 'n', 'w'], height: 2.5 }] })
    const pages = await setOf(plain)
    expect(pages.filter((page) => page.family === 'interior-elevations')).toEqual([])
    expect(nodesWhere(pages.find((page) => page.family === 'plans')!.nodes, part('interior-mark'))).toEqual([])
    const listed = await constructionSet(loaded(bathroom()), { name: 'House', words: null, firm: { list: ['cover', 'plans', 'schedules'] }, language: 'en', date: new Date('2026-12-01T00:00:00Z'), measure: await sheetMeasure() })
    expect(listed.pages.filter((page) => page.family === 'interior-elevations')).toEqual([])
    expect(nodesWhere(listed.pages.find((page) => page.family === 'plans')!.nodes, part('interior-mark'))).toEqual([])
  }, 120_000)
})

describe('finishes in the room schedule (SHT-72)', () => {
  const finished = (): FloorPlan => bathroom({ rooms: [{ id: 'bath', name: 'Bathroom', use: 'bathroom', boundary: ['s', 'e', 'n', 'w'], height: 2.5, finishes: { floor: 'oak boards' } }] })

  it('gives a room its four finishes as it states them, null where it states none, and false for no skirting', () => {
    expect(roomSchedule(surveyPlan(finished())).rows[0]!.finishes).toEqual({ floor: 'oak boards', walls: null, ceiling: null, skirting: null })
    const none = bathroom({ rooms: [{ id: 'bath', name: 'Bathroom', use: 'bathroom', boundary: ['s', 'e', 'n', 'w'], finishes: { walls: 'tiles', skirting: false } }] })
    expect(roomSchedule(surveyPlan(none)).rows[0]!.finishes).toEqual({ floor: null, walls: 'tiles', ceiling: null, skirting: false })
    // A plan where no room states a finish has no finishes in its rows, as before.
    expect(roomSchedule(surveyPlan(bathroom())).rows[0]!.finishes).toBeUndefined()
  })

  it('puts them in the spreadsheet only on a plan that states one', () => {
    const csv = roomScheduleCsv(roomSchedule(surveyPlan(finished())))
    const [head, first] = csv.split(/\r?\n/)
    expect(head).toContain('floor finish,wall finish,ceiling finish,skirting')
    expect(first).toContain('oak boards,,,')
    expect(roomScheduleCsv(roomSchedule(surveyPlan(bathroom())))).not.toContain('floor finish')
  })

  it('shows "oak boards" for the floor and a dash for the walls, ceiling and skirting in the set\'s room schedule', async () => {
    const pages = await setOf(finished(), null)
    const schedule = pages.find((page) => page.family === 'schedules' && page.title === 'Room schedule')!
    const texts = textsOf(nodesWhere(schedule.nodes, (node) => node.tag === 'text'))
    const heads = texts.indexOf('No.')
    expect(texts.slice(heads, heads + 9)).toEqual(['No.', 'Room', 'Use', 'Area (m²)', 'Height', 'Floor', 'Walls', 'Ceiling', 'Skirting'])
    const name = texts.indexOf('Bathroom')
    // The bathroom's row: 4.32 m² net (2.40 × 1.80), 2.50 m high, then its four finishes.
    expect(texts.slice(name, name + 8)).toEqual(['Bathroom', 'Bathroom', '4.3', '2.50 m', 'oak boards', '—', '—', '—'])
  }, 120_000)

  it('leaves the finish columns out of the set\'s room schedule of a plan that states none', async () => {
    const pages = await setOf(bathroom(), null)
    const schedule = pages.find((page) => page.family === 'schedules' && page.title === 'Room schedule')!
    expect(textsOf(schedule.nodes)).not.toContain('Skirting')
  }, 120_000)
})
