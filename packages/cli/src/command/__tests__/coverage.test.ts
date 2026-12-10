/**
 * MSG-2: what each check looked at, and the state of every area, on the lab's own plans (read
 * from the scoreboard's data). CH-1: a report with nothing relevant checked no longer looks
 * clean. AC-9: a total that left a room out names it. COD-9: Grid applies no figure from a code,
 * so the checks listed are the checks on the drawing, and a use of a room or a kind of building
 * the plan states changes none of them.
 */
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { gunzipSync } from 'zlib'
import { describe, expect, it } from 'vitest'
import { planFloors, planForFloor, validatePlan } from '@ongrid/floorplan/geometry'
import { FloorPlanSchema, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { NUMBER_STATES } from '@ongrid/rules'
import { checkPlan, checkText } from '../check'
import type { LoadedPlan } from '../plan'
import { planAreas } from '../../quantities/areas'
import { stateText } from '../../quantities/state'
import { surveyPlan } from '../../quantities/survey'

const OFFICE = 'C/scenarios/office-known-uses.json'
const WORST = 'M/scenarios/worst-1-sleeping-floor-level4.json'
const WALLS_ONLY = 'M/scenarios/worst-2-walls-only.json'
const BLOCK = 'D/scenarios/d2-block-g+5.json'
const FAULTS = ['E/scenarios/faults/f05-boundary-missing-wall.json', 'E/scenarios/faults/f06-boundary-wrong-order.json', 'E/scenarios/faults/f07-room-two-walls.json']
/** CH-2: the café whose seating is marked "dining" for want of a better word. */
const CAFE = 'C/scenarios/cafe.json'
/** The hotel whose twelve rooms on the ground floor each got a sill note from a home's figure. */
const HOTEL = 'AU1/scenarios/MS-14/hotel-ground-fixed-glazing.json'
const SOUND = ['A/scenarios/townhouse.json', 'A/scenarios/basement-flat.json', 'AU2/scenarios/H-h06-lift-four-floors/plan.json']

function labPlans(names: readonly string[]): Map<string, LoadedPlan> {
  const repo = resolve(__dirname, '../../../../..')
  const lines = gunzipSync(readFileSync(resolve(repo, 'scoreboard/data/lab-plans.ndjson.gz'))).toString('utf8').split('\n')
  const found = new Map<string, LoadedPlan>()
  for (const line of lines) {
    if (!line) continue
    const row = JSON.parse(line) as { name: string; text: string }
    if (!names.includes(row.name)) continue
    const plan = FloorPlanSchema.parse(JSON.parse(row.text))
    const { issues, broken } = validatePlan(plan)
    found.set(row.name, { file: row.name, plan, issues, broken })
  }
  expect([...found.keys()].sort()).toEqual([...names].sort())
  return found
}

const plans = labPlans([OFFICE, WORST, WALLS_ONLY, BLOCK, CAFE, HOTEL, ...FAULTS, ...SOUND])
const plan = (name: string): LoadedPlan => plans.get(name)!
const key = (floor: string, id: string): string => `${floor}/${id}`

describe('every check says what it looked at (CH-1)', () => {
  it.each([OFFICE, WORST, BLOCK, ...SOUND])('%s: every room is under each room check, looked at or skipped with a reason, and the counts add up', (name) => {
    const loaded = plan(name)
    const rooms = planFloors(loaded.plan).flatMap((f) => planForFloor(loaded.plan, f.id).rooms.map((r) => key(f.id, r.id))).sort()
    const result = checkPlan(loaded, {})
    expect(result.result.coverage.map((c) => c.ruleId)).toEqual([
      // LVL-3: 'stairs-line-up' looks at the rooms used as a stair or a lift. LVL-4:
      // 'openings-above-ground' looks at the doors and windows, once the site states its ground.
      // BRF-3: 'site-boundary' looks at the edges of the plot, once the site states one.
      // COD-9: only checks on the drawing: no check applies a figure from a code.
      'floor-has-exit', 'room-has-door', 'room-reaches-exit', 'door-leads-somewhere', 'stairs-line-up', 'openings-above-ground', 'site-boundary',
    ])
    for (const check of result.result.coverage) {
      const looked = check.lookedAt.flatMap((g) => g.ids.map((id) => key(g.floor, id)))
      const skipped = check.skipped.flatMap((g) => g.ids.map((id) => key(g.floor, id)))
      expect(check.lookedAtCount).toBe(looked.length)
      expect(check.skippedCount).toBe(skipped.length)
      for (const skip of check.skipped) expect(skip.why.length, `${check.ruleId} ${skip.reason}`).toBeGreaterThan(0)
      if (check.looksAt === 'room') expect([...looked, ...skipped].sort(), check.ruleId).toEqual(rooms)
    }
    // A check is listed as run only when it looked at something.
    expect(result.report.rules.map((r) => r.id)).toEqual(result.result.coverage.filter((c) => c.lookedAtCount > 0).map((c) => c.ruleId))
  })

  it('the office whose rooms are "other": the room checks look at all seven rooms, whatever their use, and no figure is listed', () => {
    const result = checkPlan(plan(OFFICE), {})
    expect(result.result.lines).toEqual([])
    for (const ruleId of ['room-has-door', 'room-reaches-exit']) {
      const check = result.result.coverage.find((c) => c.ruleId === ruleId)!
      expect(check.lookedAtCount, ruleId).toBe(7)
      expect(check.skipped, ruleId).toEqual([])
    }
    expect(result.report.rules.map((r) => r.id)).toEqual(['floor-has-exit', 'room-has-door', 'room-reaches-exit', 'door-leads-somewhere'])
    expect(result.report).not.toHaveProperty('figures')
    // MSG-10: the skipped rooms, one by one, are in the full report.
    const text = checkText(result, 1, { full: true })
    expect(text).toContain('Looked at by at least one check: 7 of 7 rooms.')
    expect(text).toContain('      not looked at, 7 rooms: only rooms used as a stair, a lift or a shaft are lined up: ')
    expect(text).not.toMatch(/minimum floor area|escape through|General guidance|figures were read for/)
  })

  it('the fifth-storey floor of eight windowless bedrooms: no line and no skip is about escape openings, and the rooms are looked at', () => {
    const result = checkPlan(plan(WORST), {})
    expect(result.result.lines.map((l) => l.code)).toEqual(['room/space-mismatch', 'wall/crosses-room', 'wall/crosses-room', 'wall/crosses-room', 'floor/not-checked-door-swings'])
    expect(result.result.coverage.some((c) => c.ruleId === 'escape-opening')).toBe(false)
    expect([...new Set(result.result.coverage.flatMap((c) => c.skipped.map((s) => s.reason)))].sort()).toEqual(['no_ground_level', 'use_not_covered'])
    expect(result.result.coverage.find((c) => c.ruleId === 'room-has-door')!.lookedAtCount).toBe(9)
    expect(checkText(result, 1)).toContain('Looked at by at least one check: 9 of 9 rooms.')
  })

  it('counts each reason a check left parts out for, and words a single reason as before (ARE-58)', () => {
    const result = checkPlan(plan(WORST), {})
    const ground = result.result.coverage.find((c) => c.ruleId === 'openings-above-ground')!
    const none = ground.skipped.find((s) => s.reason === 'no_ground_level')!
    expect(none.ids).toHaveLength(9)
    expect(checkText(result, 1)).toContain(`; not looked at 9: ${none.why}.`)
    const drawn = { ...none, reason: 'cannot_be_drawn' as const, why: 'could not be drawn', said: undefined, ids: ['w1'] }
    const mixed = { ...result, result: { ...result.result, coverage: result.result.coverage.map((c) => (c === ground ? { ...c, skipped: [...c.skipped, drawn] } : c)) } }
    expect(checkText(mixed, 1)).toContain(`; not looked at 10, by reason: 9, ${none.why}; 1, could not be drawn.`)
  })

  it('the same walls with no rooms: one line says no check that looks at rooms ran, and no check is listed as run', () => {
    const result = checkPlan(plan(WALLS_ONLY), {})
    // CNT-14: its doors state no swing, and the door check says so first, on a line of its own.
    expect(result.result.lines.filter((l) => l.kind === 'not-checked').map((l) => l.code)).toEqual(['floor/not-checked-door-swings', 'plan/not-checked-no-rooms'])
    expect(result.report.rules).toEqual([])
    expect(result.result.coverage.every((c) => c.lookedAtCount === 0)).toBe(true)
    expect(checkText(result, 1)).toContain('Looked at by at least one check: no rooms: there are none to look at.')
    // The two plans no longer give the same report (CH-1).
    expect(checkText(result, 1)).not.toBe(checkText(checkPlan(plan(WORST), {}), 1))
  })
})

describe('the ground-plus-five block (CH-4)', () => {
  const result = checkPlan(plan(BLOCK), {})
  const bedroomsAbove = planFloors(plan(BLOCK).plan)
    .filter((f) => f.level > 2)
    .flatMap((f) => planForFloor(plan(BLOCK).plan, f.id).rooms.filter((r) => r.use === 'bedroom').map((r) => key(f.id, r.id)))
    .sort()

  it('has 18 bedrooms on floors 3 to 5', () => {
    expect(bedroomsAbove).toHaveLength(18)
  })

  it('looks at the 18 with every other room, floor by floor, and says nothing of them being left out', () => {
    for (const ruleId of ['room-has-door', 'room-reaches-exit']) {
      const check = result.result.coverage.find((c) => c.ruleId === ruleId)!
      const looked = new Set(check.lookedAt.flatMap((g) => g.ids.map((id) => key(g.floor, id))))
      expect(bedroomsAbove.filter((k) => !looked.has(k)), ruleId).toEqual([])
      expect(check.skipped, ruleId).toEqual([])
    }
    expect(result.result.lines.map((l) => l.code)).toEqual(Array(5).fill('opening/wide-single-leaf'))
    expect(checkText(result, 1)).toContain('Looked at by at least one check: 139 of 139 rooms.')
  })

  it('shows a floor alone with its own lines and coverage', () => {
    const one = checkPlan(plan(BLOCK), { floor: 'L4' })
    const door = one.result.coverage.find((c) => c.ruleId === 'room-has-door')!
    expect(door.lookedAt.map((g) => [g.floor, g.ids.length])).toEqual([['L4', planForFloor(plan(BLOCK).plan, 'L4').rooms.length]])
    // The five notes are about doors on the ground floor.
    expect(one.result.lines).toEqual([])
    expect(checkPlan(plan(BLOCK), { floor: 'ground' }).result.lines.map((l) => l.code)).toEqual(Array(5).fill('opening/wide-single-leaf'))
  })
})

describe('every area and total carries a state (AC-9, AA-12)', () => {
  it.each([...FAULTS, ...SOUND, WORST, BLOCK])('%s: each room, each floor figure and each total has a state, and a proven one names no room', (name) => {
    const areas = planAreas(surveyPlan(plan(name).plan))
    const states = [
      ...Object.values(areas.states),
      ...areas.floors.flatMap((f) => [f.states.net, f.states.circulation, f.states.grossInternal, f.states.grossExternal, ...Object.values(f.states.byUse)]),
    ]
    for (const s of states) {
      expect(NUMBER_STATES).toContain(s.state)
      if (s.state === 'proven') expect([...s.leftOut, ...s.notProven]).toEqual([])
      else expect(stateText(s, true)).not.toBe('')
    }
    for (const floor of areas.floors) {
      expect(Object.keys(floor.states.byUse).sort()).toEqual(Object.keys(floor.byUse).sort())
      for (const room of floor.rooms) {
        expect(NUMBER_STATES).toContain(room.state)
        expect(room.net === null).toBe(room.state === 'not-looked-at')
        expect(room.state === 'not-proven').toBe(room.doubts.length > 0)
      }
    }
  })

  it.each([
    [FAULTS[0]!, 'kitchen'],
    [FAULTS[1]!, 'living'],
    [FAULTS[2]!, 'kitchen'],
  ])('%s: the totals are not proven and name the room left out (%s)', (name, left) => {
    const areas = planAreas(surveyPlan(plan(name).plan))
    const room = areas.floors.flatMap((f) => f.rooms).find((r) => r.id === left)!
    expect(room.net).toBeNull()
    expect(room.state).toBe('not-looked-at')
    expect(areas.states.net.state).toBe('not-proven')
    expect(areas.states.net.leftOut.map((r) => r.id)).toEqual([left])
    const floor = areas.floors.find((f) => f.floor === room.floor)!
    expect(floor.states.net.leftOut.map((r) => r.id)).toEqual([left])
    const use = room.use ?? 'not said'
    expect(floor.states.byUse[use]!.leftOut.map((r) => r.id)).toEqual([left])
    expect(areas.notes.some((n) => n.includes('Every total here leaves out a room that could not be measured') && n.includes(JSON.stringify(room.name)))).toBe(true)
    expect(stateText(areas.states.net, false)).toBe(`; not proven: leaves out ${JSON.stringify(room.name)}, which could not be measured`)
  })

  it('the same flat with its fault repaired: every total is proven', () => {
    const repaired = labPlans(['E/scenarios/faults/repairs/f05-r1.json']).get('E/scenarios/faults/repairs/f05-r1.json')!
    const areas = planAreas(surveyPlan(repaired.plan))
    expect(areas.states.net).toEqual({ state: 'proven', leftOut: [], notProven: [] })
    expect(areas.floors.every((f) => f.rooms.every((r) => r.state === 'proven'))).toBe(true)
  })
})

describe('no figure is applied to a use of a room (COD-9)', () => {
  it('the café\'s seating is not measured against a home\'s figure, and no line says it was or was not', () => {
    const result = checkPlan(plan(CAFE), {})
    expect(result.result.coverage.map((c) => c.ruleId)).not.toContain('habitable-room-area')
    for (const check of result.result.coverage) {
      for (const field of ['readFor', 'uses', 'buildings', 'wholeRooms']) expect(check, `${check.ruleId} ${field}`).not.toHaveProperty(field)
    }
    expect(result.result.lines.map((l) => l.code)).toEqual(['opening/wide-single-leaf', 'opening/narrow-pier', 'opening/narrow-pier'])
    for (const text of [checkText(result, 1), checkText(result, 1, { full: true })]) {
      expect(text).not.toMatch(/minimum floor area|read for|General guidance|Place:/)
    }
  })

  it('the hotel gets no note on its twelve ground-floor sills: no sill figure is applied', () => {
    const result = checkPlan(plan(HOTEL), {})
    expect(result.result.lines).toEqual([])
    expect(checkText(result, 1, { full: true })).not.toMatch(/sill|escape through/i)
  })
})

/** CNT-5: the plan, or a floor of it, says what kind of building it is. */
function withBuilding(loaded: LoadedPlan, building: FloorPlan['building'], floors: Readonly<Record<string, NonNullable<FloorPlan['building']>>> = {}): LoadedPlan {
  const plan = FloorPlanSchema.parse({
    ...loaded.plan,
    ...(building === undefined ? {} : { building }),
    floors: planFloors(loaded.plan).map((f) => ({ ...f, ...(Object.hasOwn(floors, f.id) ? { building: floors[f.id] } : {}) })),
  })
  const { issues, broken } = validatePlan(plan)
  return { file: loaded.file, plan, issues, broken }
}

describe('what kind of building it is changes nothing in a check (COD-9)', () => {
  // The kind is kept as a fact of the plan; no check reads its figures for a kind of building.
  it.each([
    [OFFICE, 'office'],
    [CAFE, 'food'],
    [HOTEL, 'hotel'],
    [HOTEL, 'home'],
  ] as const)('%s says it is %s: the same lines, coverage and text as the plan that says nothing', (name, kind) => {
    const stated = checkPlan(withBuilding(plan(name), kind), {})
    const plain = checkPlan(plan(name), {})
    expect(stated.result).toEqual(plain.result)
    expect(stated.report).toEqual(plain.report)
    for (const full of [false, true]) expect(checkText(stated, 1, { full })).toBe(checkText(plain, 1, { full }))
    expect(stated.result.lines.filter((l) => l.code.endsWith('-for-building'))).toEqual([])
  })
})

describe('a kind of building on a part of the building (COD-9)', () => {
  // The lab's block (D/scenarios/d2-block-g+5.json) has two shops on its ground floor.
  const before = checkPlan(plan(BLOCK), {})

  it('the ground floor is a shop and the floors above are homes', () => {
    const block = withBuilding(plan(BLOCK), 'home', { ground: 'shop' })
    expect(block.plan.building).toBe('home')
    expect(block.plan.floors!.find((f) => f.id === 'ground')!.building).toBe('shop')
    expect(block.plan.floors!.filter((f) => f.building !== undefined).map((f) => f.id)).toEqual(['ground'])
  })

  it.each([
    ['the plan says home and the ground floor says shop', 'home' as const],
    ['the ground floor says shop and the plan says nothing', undefined],
  ])('%s: every floor is checked as before, with no line for the shop floor', (_, building) => {
    const result = checkPlan(withBuilding(plan(BLOCK), building, { ground: 'shop' }), {})
    expect(result.result).toEqual(before.result)
    expect(result.result.lines.filter((l) => l.code.endsWith('-for-building'))).toEqual([])
    const door = result.result.coverage.find((c) => c.ruleId === 'room-has-door')!
    expect(door.lookedAt.map((g) => g.floor)).toContain('ground')
  })
})
