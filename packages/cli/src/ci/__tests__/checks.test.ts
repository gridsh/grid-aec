import { describe, expect, it } from 'vitest'
import { door, edit, exterior, flat, room, wall, window_ } from '@ongrid/floorplan/test-support/plans'
import type { FloorPlan, Item } from '@ongrid/floorplan/types/floorplan'
import { statedDisplay } from '@ongrid/floorplan/types/units'
import { ciPlan, type CiPlanOptions, type CiPlanResult } from '../../api'
import { totalFindings, totalSums } from '../checks/areas'
import { CI_CHECKS } from '../checks'
import { sheetGap } from '../checks/sheetList'
import { SET_FAMILIES } from '../../sheet/set/families'

/**
 * QAR-22: each check of `grid ci`, on a set that contradicts itself and on one that does not,
 * through `ciPlan`, the library's call, which reads the plan as `grid ci` and `grid_ci` do.
 */

function ci(plan: FloorPlan, options: CiPlanOptions = {}): CiPlanResult {
  const result = ciPlan(plan, options)
  if (!result.ok) throw new Error(`ciPlan refused: ${JSON.stringify(result)}`)
  return result
}

const lastLine = (result: CiPlanResult): string => result.text.split('\n').at(-1)!
const codes = (result: CiPlanResult): string[] => result.findings.map((f) => String(f['code']))
const only = (result: CiPlanResult, code: string): Readonly<Record<string, unknown>>[] => result.findings.filter((f) => f['code'] === code)

/** One room, "Bed 1", 3.40 × 3.40 inside walls 0.20 thick on a 3.60 square of centre lines. */
function bedroom(area?: number | string): FloorPlan {
  return {
    version: '1',
    units: 'm',
    walls: [exterior('s', [0, 0], [3.6, 0]), exterior('e', [3.6, 0], [3.6, 3.6]), exterior('n', [3.6, 3.6], [0, 3.6]), exterior('w', [0, 3.6], [0, 0])],
    rooms: [{ ...room('bed1', 'Bed 1', ['s', 'e', 'n', 'w']), ...(area === undefined ? {} : { properties: { 'area stated': area } }) }],
    openings: [door('d', 's', 1.2)],
  }
}

describe('the checks', () => {
  it('are the eight the ticket names, then the four of QAR-23, then QAR-26\'s glass, SHT-95\'s ways to the ground, SHT-96\'s eaves and SHT-97\'s rooms in use, then the five of QAR-24 on the sheets, SHT-91\'s one tag one meaning, SHT-88\'s sheets filled, SHT-94\'s drawings agreeing and SHT-98\'s sheets kept through a change, then QAR-25\'s lock, then the three of SHT-83 on a composed set, in order', () => {
    expect(CI_CHECKS.map((check) => check.name)).toEqual([
      'rooms closed',
      'areas add up',
      'schedules match the tags',
      'quantities match the walls',
      'openings fit their walls',
      'items clear of the walls',
      'rooms of the brief in the plan',
      'the sheets the firm lists',
      'the building inside its set-backs',
      'dimension chains close',
      'wall junctions closed',
      'every room reached from an entrance',
      // QAR-26: glass meeting a solid wall (ci/checks/glassJoints.ts).
      'glass meets solid walls at a face or a post',
      // SHT-95: raised doors reach the ground, open edges guarded (ci/checks/groundReach.ts).
      'doors and edges above the ground reach it or are guarded',
      // SHT-96: doors and windows clear of the roof's edge (ci/checks/eaves.ts).
      "doors and windows clear of the roof's edge",
      // SHT-97: ways past the fixtures, the floor at each fixture, the fixtures a room's use needs (ci/checks/roomsInUse.ts).
      'rooms that can be used',
      'the construction set made',
      'the sheets\' tags in their schedules',
      // SHT-91: each tag one part, wall tags in no mark's letters (ci/checks/sheetTagMeaning.ts).
      'each tag on the sheets naming one part, in letters no mark uses',
      'one unit on each sheet',
      'no software trace on a sheet',
      'the sheets\' text clear of the drawing and large enough to read',
      // SHT-99: no text cut short, and every total counting its rows (ci/checks/sheetClipped.ts, sheetRows.ts).
      'the sheets\' text whole, inside its drawing\'s frame and on the sheet',
      'every total of the sheets\' tables counting the rows it closes',
      'the drawing sheets full, on no larger a paper than their drawings need',
      // SHT-94: Grid's own drawings against the plan and each other (ci/checks/drawingsAgree.ts).
      'Grid\'s elevations, sections, structure plans and roof plan agreeing with the plan and with each other',
      // SHT-98: run only with the set of the version since names (ci/checks/sheetSince.ts).
      'Grid\'s own sheets kept through the change, at their scales',
      // QAR-25: run only with a lock (ci/checks/lock.ts).
      'everything outside the parts named kept its place and size',
      // SHT-83: run only with a composed set (ci/checks/pagesParts.ts, pagesMarks.ts, pagesText.ts).
      'the composed set\'s parts drawn from the plan now, at the scale written',
      'the composed set\'s marks naming its own sheets',
      'the composed set\'s text clear of its lines and large enough to read',
      // SHT-99: run only with a composed set (ci/checks/pagesClipped.ts).
      'the composed set\'s text whole, inside its part\'s frame and on the page',
      // SHT-84: run only with a composed set (ci/checks/pagesTags.ts, pagesFigures.ts).
      'the composed set\'s tags in its tables, and its tables\' marks drawn',
      // SHT-91: run only with a composed set (ci/checks/pagesTagMeaning.ts).
      'each wall tag of the composed set naming one wall, in letters no mark of its tables uses',
      'the composed set\'s areas, levels and counts written as the plan has them',
      // SHT-89: run only with a composed set (ci/checks/pagesWhole.ts, pagesFill.ts).
      'the composed set holding every kind of drawing its plan needs, a drawing list that is the set, and a mark for each section',
      'the composed set\'s pages filled, each drawing at the largest usual scale its page allows, and the floors\' plans registered',
      // SHT-90: run only with a composed set (ci/checks/pagesKeyFigures.ts).
      'the figures the composed set\'s words write as the plan\'s key figures and its schedule have them',
      'the composed set\'s words in the plan\'s units, and clear of software traces',
      // SHT-94: run only with a composed set (ci/checks/drawingsAgree.ts).
      'the composed set\'s elevations, sections, structure plans and roof plan agreeing with the plan and with each other',
      // SHT-98: run only with the composed set before the change (ci/checks/pagesSince.ts).
      'the composed set\'s pages kept through the change, at their scales, each page that changed carrying its revision',
    ])
  })

  it('pass a plan that agrees with itself, with ci: pass last', () => {
    const result = ci(flat())
    expect(result.pass).toBe(true)
    expect([result.fails, result.warns]).toEqual([0, 0])
    expect(result.text).toBe('ci: pass')
  })
})

describe('areas add up', () => {
  it('fails a room that states 12.00 m² and measures 11.56 m² (3.40 × 3.40)', () => {
    const result = ci(bedroom(12))
    expect(codes(result)).toEqual(['set/area-mismatch'])
    const [f] = only(result, 'set/area-mismatch')
    expect(f!['severity']).toBe('fail')
    expect(f!['where']).toEqual(['bed1'])
    expect(f!['found']).toBe('11.56 m², stated 12.00 m²')
    expect(f!['fits']).toBe('11.56 m² fits')
    expect(f!['line']).toBe('fail set/area-mismatch Room "Bed 1": 11.56 m², stated 12.00 m²; 11.56 m² fits')
    expect(lastLine(result)).toBe('ci: fail (1)')
  })

  it('passes a room that states the area it measures, as a number or with its unit', () => {
    expect(ci(bedroom(11.56)).pass).toBe(true)
    expect(ci(bedroom('11.56 m²')).pass).toBe(true)
    // 124.4 sq ft is 11.557 m², within 0.005 m² of 11.56 m².
    expect(ci(bedroom('124.4 sq ft')).pass).toBe(true)
    expect(ci(bedroom()).pass).toBe(true)
  })

  it('reads an area written in the file as the fact area, as it reads area stated', () => {
    const written = edit(bedroom(), (plan) => void (plan.rooms[0]!.properties = { area: 12 }))
    expect(only(ci(written), 'set/area-mismatch')[0]!['found']).toBe('11.56 m², stated 12.00 m²')
  })

  it('fails a total that is not the sum of its parts, and passes one that is', () => {
    const floor = { floor: 'ground', rooms: [{ net: 10 }, { net: 5 }], net: 16, grossInternal: 18, grossExternal: 20 }
    const areas = { floors: [floor], net: 16, grossInternal: 18, grossExternal: 20 } as unknown as Parameters<typeof totalSums>[0]
    const context = { display: statedDisplay({}), floor: (id: string) => `Floor "${id}"` }
    const found = totalFindings(context, totalSums(areas))
    expect(found.map((f) => [f.code, f.where, f.found, f.fits])).toEqual([['set/total-mismatch', ['ground'], '16.00 m², its parts 15.00 m²', '15.00 m² fits']])
    const even = { floors: [{ ...floor, net: 15 }], net: 15, grossInternal: 18, grossExternal: 20 } as unknown as Parameters<typeof totalSums>[0]
    expect(totalFindings(context, totalSums(even))).toEqual([])
  })
})

describe('schedules match the tags', () => {
  const typed = (types: string[], named: string[]): FloorPlan =>
    edit(flat(), (plan) => {
      plan.types = { doors: types.map((id) => ({ id, name: `Door ${id}` })) }
      plan.openings.filter((o) => o.type === 'door').forEach((o, i) => (o.doorType = named[i]))
    })

  it('fails a door that names type D4 when the types hold D1 to D3', () => {
    const result = ci(typed(['D1', 'D2', 'D3'], ['D1', 'D2', 'D3', 'D4']))
    expect(codes(result)).toEqual(['type/unknown'])
    const [f] = only(result, 'type/unknown')
    expect(f!['where']).toEqual(['d_bb'])
    expect(f!['found']).toBe('names type "D4", which the plan\'s types do not hold')
    expect(f!['fits']).toBe('a type the plan\'s types hold: "D1", "D2" and "D3"')
    expect(lastLine(result)).toBe('ci: fail (1)')
  })

  it('passes doors that each name a type the types hold', () => {
    expect(ci(typed(['D1', 'D2', 'D3'], ['D1', 'D2', 'D3', 'D3'])).pass).toBe(true)
  })

  it('warns of a type no door names, and still passes', () => {
    const result = ci(typed(['D1', 'D2', 'D3', 'D5'], ['D1', 'D2', 'D3', 'D3']))
    expect(result.pass).toBe(true)
    expect(result.findings.map((f) => [f['code'], f['severity'], f['where']])).toEqual([['set/type-unused', 'warn', ['D5']]])
    expect(result.text.split('\n')).toEqual(['warn set/type-unused Door type "D5": named by no door; name it on a door, or take it out', 'ci: pass'])
  })

  it('fails a door tagged D1 on the plan when another holds D1 first, with the tag the schedule gives', () => {
    const tagged = edit(flat(), (plan) => {
      for (const o of plan.openings) if (o.type === 'door') o.properties = { mark: 'D1' }
    })
    const result = ci(tagged)
    expect(codes(result)).toEqual(['set/tag-mismatch', 'set/tag-mismatch', 'set/tag-mismatch'])
    const marks = result.findings.map((f) => f['fits'])
    expect(new Set(marks).size).toBe(3)
    // The schedule gives "D1" to one of the four; each of the other three is tagged "D1" and listed as another.
    const holder = ['front', 'd_hk', 'd_hb', 'd_bb'].find((id) => !result.findings.some((f) => (f['where'] as string[])[0] === id))!
    for (const f of result.findings) expect(String(f['found'])).toMatch(new RegExp(`^tagged "D1", scheduled as "D[2-4]": Door "${holder}" holds "D1"$`))
    const distinct = edit(flat(), (plan) => {
      plan.openings.filter((o) => o.type === 'door').forEach((o, i) => (o.properties = { mark: `D${i + 1}` }))
    })
    expect(ci(distinct).pass).toBe(true)
  })

  it('fails a door on a floor the plan does not have, which the schedule counts in no row', () => {
    const lost = edit(flat(), (plan) => {
      plan.floors = [{ id: 'ground', name: 'Ground', level: 0 }]
      plan.walls.push(wall('loft-w', [1, 1], [3, 1], { floor: 'loft' }))
      plan.openings.push(door('d_loft', 'loft-w', 0.5))
    })
    const result = ci(lost)
    const [f] = only(result, 'set/count-mismatch')
    expect(f!['where']).toEqual(['d_loft'])
    expect(f!['found']).toBe('5 in the plan, 4 in the schedule; in no row: "d_loft"')
    expect(f!['fits']).toBe('5 in the schedule')
  })
})

describe('quantities match the walls', () => {
  it('fails a wall on a floor the plan does not have, which the take-off leaves out', () => {
    const lost = edit(flat(), (plan) => {
      plan.floors = [{ id: 'ground', name: 'Ground', level: 0 }]
      plan.walls.push(wall('loft-w', [1, 1], [3, 1], { floor: 'loft' }))
    })
    const result = ci(lost)
    const [f] = only(result, 'set/takeoff-mismatch')
    expect(f!['where']).toEqual(['loft-w'])
    // The flat's inside walls are 4 + 4 + 1 + 5 + 4 = 18.00 m; the loft's 2.00 m more.
    expect(f!['found']).toBe('18.00 m of inside wall taken off, 20.00 m in the plan; left out: "loft-w"')
    expect(f!['fits']).toBe('20.00 m fits')
  })

  it('passes a plan whose take-off holds every wall', () => {
    expect(codes(ci(flat()))).not.toContain('set/takeoff-mismatch')
  })
})

describe('rooms closed', () => {
  it('fails a room whose walls do not close round it', () => {
    const open = edit(flat(), (plan) => {
      plan.rooms.find((r) => r.id === 'bathroom')!.boundary = ['kb2', 'e2', 'n1']
    })
    const result = ci(open)
    const [f] = only(result, 'room/unclosed')
    expect(f!['where']).toEqual(['bathroom'])
    expect(f!['line']).toBe('fail room/unclosed Room "Bathroom": its walls do not close round it; walls that meet round it, each touching the next')
  })

  it('passes rooms that close', () => {
    expect(codes(ci(flat())).filter((code) => code.startsWith('room/'))).toEqual([])
  })
})

describe('openings fit their walls', () => {
  /** A 6 m wall with partitions 0.10 m thick at x 1.00 and 3.38: a clear run of 2.28 m between them. */
  const strip = (width: number, offset = 1.0): FloorPlan => ({
    version: '1',
    units: 'm',
    walls: [
      exterior('s', [0, 0], [6, 0]),
      exterior('e', [6, 0], [6, 4]),
      exterior('n', [6, 4], [0, 4]),
      exterior('w', [0, 4], [0, 0]),
      wall('p1', [1, 0], [1, 4]),
      wall('p2', [3.38, 0], [3.38, 4]),
    ],
    rooms: [],
    openings: [window_('win', 's', offset, width)],
  })

  it('fails a 2.40 m window on a 2.28 m stretch, and says 2.28 m fits', () => {
    const result = ci(strip(2.4))
    const fits = result.findings.filter((f) => f['where'] instanceof Array && (f['where'] as string[])[0] === 'win')
    expect(fits).toHaveLength(1)
    expect(fits[0]!['severity']).toBe('fail')
    expect(fits[0]!['found']).toBe('2.40 m wide, on a stretch of wall "s" 2.28 m long between the walls that meet it')
    expect(fits[0]!['fits']).toBe('2.28 m fits')
  })

  it('passes a 2.00 m window that stands on the stretch', () => {
    expect(ci(strip(2.0, 1.15)).findings.filter((f) => (f['where'] as string[])[0] === 'win')).toEqual([])
  })

  it('fails a window that runs past its wall\'s end, with the offsets that fit', () => {
    const result = ci(edit(flat(), (plan) => void (plan.openings.find((o) => o.id === 'win_b')!.offset = 4.5)))
    const [f] = only(result, 'opening/out-of-wall')
    expect(f!['where']).toEqual(['win_b', 'n1'])
    expect(f!['found']).toBe('1.20 m wide at an offset of 4.50 m on wall "n1", which is 5.00 m long')
    expect(f!['fits']).toBe('an offset up to 3.80 m fits')
  })
})

describe('items clear of the walls', () => {
  /** The flat's kitchen run, 0.60 m deep: its back at y 0.07, the wall's face at 0.10. */
  const run = (y: number): Item => ({ id: 'run', kind: 'kitchen-run', at: [8.4, y], size: [2.4, 0.6], height: 0.9 })

  it('fails an item 0.03 m into a wall, and says move 0.03 m', () => {
    const result = ci({ ...flat(), items: [run(0.37)] })
    const [f] = only(result, 'item/into-wall')
    expect(f!['where']).toEqual(['run', 's2'])
    expect(f!['found']).toBe('into wall "s2" by 0.03 m')
    expect(f!['fits']).toBe('move 0.03 m')
  })

  it('passes an item against the wall\'s face', () => {
    expect(ci({ ...flat(), items: [run(0.4)] }).pass).toBe(true)
  })
})

describe('rooms of the brief in the plan', () => {
  const brief = (name: string, level: 'must' | 'should' = 'must') => ({ version: '1', rooms: [{ name, level, source: 'given', quote: `a ${name.toLowerCase()}` }] })

  it('fails a brief that names a Study the plan does not draw', () => {
    const result = ci(flat(), { brief: brief('Study') })
    expect(codes(result)).toEqual(['brief/room-missing'])
    const [f] = only(result, 'brief/room-missing')
    expect(f!['severity']).toBe('fail')
    expect(f!['line']).toBe('fail brief/room-missing The brief: "Study": asked for 1, drawn 0; "Study" drawn, 1 in all')
    expect(lastLine(result)).toBe('ci: fail (1)')
  })

  it('passes a brief whose rooms are drawn', () => {
    expect(ci(flat(), { brief: brief('Kitchen') }).pass).toBe(true)
  })

  it('warns of a room the brief only wishes for, and of a brief it cannot read', () => {
    const should = ci(flat(), { brief: brief('Study', 'should') })
    expect([should.pass, codes(should)]).toEqual([true, ['brief/room-missing']])
    expect(only(should, 'brief/room-missing')[0]!['severity']).toBe('warn')
    const unread = ci(flat(), { brief: '{"rooms": 3' })
    expect([unread.pass, codes(unread)]).toEqual([true, ['brief/not-read']])
  })
})

describe('the sheets the firm lists', () => {
  const firm = (list: unknown) => ({ project: { firmStandards: { version: '1', sheets: { template: 'us', list } } } })

  it('passes a list of the families the set makes of the plan', () => {
    expect(ci(flat(), firm(['cover', 'plans', 'elevations', 'sections', 'schedules'])).pass).toBe(true)
    // No list: the set prints every family Grid draws, and is held to none.
    expect(ci(flat(), { project: { firmStandards: { version: '1', sheets: { template: 'us' } } } }).pass).toBe(true)
  })

  it('fails a family Grid draws no sheet of, which the set would leave out', () => {
    // SHT-70: with the types, the details and the take-off drawn, every family has its sheet; one
    // whose slot were empty would fail "Grid draws no sheet of this kind from a plan".
    expect(SET_FAMILIES.filter((slot) => slot.family === null)).toEqual([])
    expect(sheetGap(flat(), 'take-off')).toBeNull()
    expect(codes(ci(flat(), firm(['cover', 'plans', 'take-off'])))).toEqual([])
  })

  it('fails the types and the details of a plan that states no type and no build-up (SHT-70)', () => {
    const found = only(ci(flat(), firm(['plans', 'wall-types', 'details'])), 'set/sheet-missing').map((f) => f!['found'])
    expect(found).toEqual(['the wall types: the plan holds nothing it shows', 'the details: the plan holds nothing it shows'])
  })

  it('fails a family the plan holds nothing for: elevations of a plan with no outside wall', () => {
    const inside = edit(flat(), (plan) => {
      for (const w of plan.walls) w.kind = 'interior'
    })
    const [f] = only(ci(inside, firm(['plans', 'elevations'])), 'set/sheet-missing')
    expect(f!['found']).toBe('the elevations: the plan holds nothing it shows')
  })

  it('warns of a sheet list it cannot read, as the construction set refuses it', () => {
    const result = ci(flat(), firm(['cover', 'floor plans']))
    expect([result.pass, codes(result)]).toEqual([true, ['set/sheets-not-read']])
    expect(String(result.findings[0]!['found'])).toContain('sheets.list')
  })
})
