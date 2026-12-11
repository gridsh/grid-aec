import { describe, expect, it } from 'vitest'
import { buildFloorPlan, outsideChains } from '@ongrid/floorplan/geometry'
import { door, edit, exterior, flat, room, wall, window_ } from '@ongrid/floorplan/test-support/plans'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { METRES } from '@ongrid/floorplan/types/units'
import { said } from '@ongrid/floorplan/messages'
import { ciPlan, type CiPlanResult } from '../../api'
import { chainClosure, chainFinding } from '../checks/chains'

/**
 * QAR-23: the geometry that contradicts itself fails grid ci, each with the figure that would
 * fit, and the design choices a plan accepts (C48) are reported as accepted, not failed.
 */

function ci(plan: FloorPlan): CiPlanResult {
  const result = ciPlan(plan)
  if (!result.ok) throw new Error(`ciPlan refused: ${JSON.stringify(result)}`)
  return result
}

const only = (result: CiPlanResult, code: string): Readonly<Record<string, unknown>>[] => result.findings.filter((f) => f['code'] === code)
const lastLine = (result: CiPlanResult): string => result.text.split('\n').at(-1)!

/** Every wall of a plan moved by (dx, dy). */
function moved(plan: FloorPlan, dx: number, dy: number): FloorPlan {
  return { ...plan, walls: plan.walls.map((w) => ({ ...w, start: [w.start[0] + dx, w.start[1] + dy], end: [w.end[0] + dx, w.end[1] + dy] })) }
}

/**
 * The 10 × 8 flat (its outside faces 10.20 × 8.20) on a 20 × 30 m plot with 3 m set-backs from
 * every edge, its north face `north` metres from the north boundary, 4.90 m from the east and west.
 */
function houseOnPlot(north: number, extra: Partial<FloorPlan> = {}): FloorPlan {
  const plot = { boundary: [[0, 0], [20, 0], [20, 30], [0, 30]], setbacks: [{ from: 'all', distance: 3 }] }
  return parseFloorPlan({ ...moved(flat(), 5, 30 - north - 8.1), site: plot, ...extra })
}

describe('the checks QAR-23 adds', () => {
  it('run after the eight of grid ci, in order', () => {
    const result = ci(flat())
    expect(result.checks.slice(8, 12)).toEqual(['the building inside its set-backs', 'dimension chains close', 'wall junctions closed', 'every room reached from an entrance'])
    expect(result.text).toBe('ci: pass')
  })
})

describe('the building inside its set-backs', () => {
  it('fails a house 2.96 m from the north boundary, 3.00 m needed: move 0.04 m south', () => {
    const result = ci(houseOnPlot(2.96))
    expect(result.findings.map((f) => f['code'])).toEqual(['plan/setback-short'])
    const [f] = only(result, 'plan/setback-short')
    expect(f!['severity']).toBe('fail')
    expect(f!['where']).toEqual(['edge:3', 'edge:north'])
    expect(f!['found']).toBe('2.96 m from the north boundary, 3.00 m needed')
    expect(f!['fits']).toBe('move 0.04 m south')
    expect(f!['line']).toBe('fail plan/setback-short The building: 2.96 m from the north boundary, 3.00 m needed; move 0.04 m south')
    expect(lastLine(result)).toBe('ci: fail (1)')
  })

  it('passes the house 3.00 m from the north boundary', () => {
    const result = ci(houseOnPlot(3))
    expect(result.pass).toBe(true)
    expect(result.text).toBe('ci: pass')
  })

  it('reports the house 2.96 m from the line as accepted when the plan accepts it, with its reason, and passes', () => {
    const accepted = [{ code: 'plan/setback-short', where: 'edge:north', reason: 'The neighbour agreed to 2.96 m' }]
    const result = ci(houseOnPlot(2.96, { accepted }))
    expect(result.pass).toBe(true)
    expect([result.fails, result.warns]).toEqual([0, 0])
    expect(result.findings).toHaveLength(1)
    expect(result.findings[0]!['severity']).toBe('accepted')
    expect(result.findings[0]!['line']).toBe(
      'accepted plan/setback-short The building: 2.96 m from the north boundary, 3.00 m needed; move 0.04 m south; kept as the plan accepts it: "The neighbour agreed to 2.96 m"',
    )
    expect(lastLine(result)).toBe('ci: pass')
    // By the edge's number as well as its way; an entry for another edge accepts nothing.
    expect(ci(houseOnPlot(2.96, { accepted: [{ ...accepted[0]!, where: 'edge:3' }] })).pass).toBe(true)
    expect(ci(houseOnPlot(2.96, { accepted: [{ ...accepted[0]!, where: 'edge:south' }] })).pass).toBe(false)
  })

  it('fails a house 0.30 m over the north boundary: 3.00 m needed inside it, move 3.30 m south', () => {
    const [f] = only(ci(houseOnPlot(-0.3)), 'plan/over-boundary')
    expect(f!['found']).toBe('0.30 m past the north boundary, 3.00 m needed inside it')
    expect(f!['fits']).toBe('move 3.30 m south')
  })
})

describe('dimension chains close', () => {
  it('fails parts that add up to 10.89 m against an overall of 11.85 m, with both numbers', () => {
    const closure = chainClosure([3.04, 2.48, 2.28, 3.09], 11.85)
    expect(closure.closes).toBe(false)
    expect(closure.parts).toBeCloseTo(10.89, 9)
    const f = chainFinding(METRES, said('ci.thing.building'), [], closure)
    expect(f.code).toBe('dimension/chain-not-closed')
    expect(f.found).toBe('parts 10.89 m, overall 11.85 m')
    expect(f.fits).toBe('parts adding up to 11.85 m')
    expect(f.line).toBe('fail dimension/chain-not-closed The building: parts 10.89 m, overall 11.85 m; parts adding up to 11.85 m')
  })

  it('passes 1.20 + 0.90 + 2.40 + 0.90 + 1.20 = 6.60 m on a 6.60 m wall', () => {
    expect(chainClosure([1.2, 0.9, 2.4, 0.9, 1.2], 6.6).closes).toBe(true)
    // A room 6.60 m outside along its south wall, two windows 0.90 m wide 1.20 m in from each end.
    const plan: FloorPlan = {
      version: '1',
      units: 'm',
      walls: [exterior('s', [0.1, 0.1], [6.5, 0.1]), exterior('e', [6.5, 0.1], [6.5, 4.1]), exterior('n', [6.5, 4.1], [0.1, 4.1]), exterior('w', [0.1, 4.1], [0.1, 0.1])],
      rooms: [room('living', 'Living', ['s', 'e', 'n', 'w'])],
      openings: [window_('w1', 's', 1.1, 0.9), window_('w2', 's', 4.4, 0.9), door('front', 'n', 2.5)],
    }
    const bottom = outsideChains(buildFloorPlan(plan)).find((c) => c.side === 'bottom' && c.kind === 'opening')!
    expect(bottom.parts.map((d) => Number(d.value.toFixed(6)))).toEqual([1.2, 0.9, 2.4, 0.9, 1.2])
    expect(bottom.overall!.value).toBeCloseTo(6.6, 9)
    expect(only(ci(plan), 'dimension/chain-not-closed')).toEqual([])
  })

  it('fails a house 2.96 m from its north boundary, and its 11.85 m front read as 10.89 m of figures, with exactly those numbers', () => {
    // Its south front, 11.85 m outside: piers 0.30, rooms 3.04, 2.48, 2.28 and 3.09 m, walls 0.12 m between.
    const xs = [0, 0.3, 3.34, 3.46, 5.94, 6.06, 8.34, 8.46, 11.55, 11.85]
    const walls = [
      exterior('s', [0.15, 0.15], [11.7, 0.15], { thickness: 0.3 }),
      exterior('e', [11.7, 0.15], [11.7, 5.15], { thickness: 0.3 }),
      exterior('n', [11.7, 5.15], [0.15, 5.15], { thickness: 0.3 }),
      exterior('w', [0.15, 5.15], [0.15, 0.15], { thickness: 0.3 }),
      ...[3.4, 6.0, 8.4].map((x, i) => wall(`p${i + 1}`, [x, 0.15], [x, 5.15], { thickness: 0.12 })),
    ]
    const front = parseFloorPlan({
      ...moved({ version: '1', units: 'm', walls, rooms: [['w', 'p1'], ['p1', 'p2'], ['p2', 'p3'], ['p3', 'e']].map(([a, b], i) => room(`r${i + 1}`, `Room ${i + 1}`, ['s', b!, 'n', a!])), openings: [] }, 4, 30 - 2.96 - 5.3),
      site: { boundary: [[0, 0], [20, 0], [20, 30], [0, 30]], setbacks: [{ from: 'all', distance: 3 }] },
    })
    const result = ci(front)
    const [setback] = only(result, 'plan/setback-short')
    expect(setback!['found']).toBe('2.96 m from the north boundary, 3.00 m needed')
    expect(setback!['fits']).toBe('move 0.04 m south')
    // Its walls chain closes: the parts are each wall and room as drawn.
    const bottom = outsideChains(buildFloorPlan(front)).find((c) => c.side === 'bottom' && c.kind === 'wall')!
    expect(bottom.parts.map((d) => Number(d.value.toFixed(6)))).toEqual(xs.slice(1).map((x, i) => Number((x - xs[i]!).toFixed(6))))
    expect(only(result, 'dimension/chain-not-closed')).toEqual([])
    // The figures the room parts alone write, the piers and walls left out, do not.
    const read = chainFinding(METRES, said('ci.thing.building'), [], chainClosure([3.04, 2.48, 2.28, 3.09], bottom.overall!.value))
    expect(read.found).toBe('parts 10.89 m, overall 11.85 m')
  })
})

describe('dimension chains of a large plan', () => {
  it('warns that the elevations and sections of a plan of 601 walls were not added up, past the 600 drawn for', () => {
    // 601 walls 0.40 m long in a row, 0.50 m apart: no room, so nothing else to find.
    const walls = Array.from({ length: 601 }, (_, i) => wall(`g${i}`, [i * 0.5, 0], [i * 0.5 + 0.4, 0]))
    const result = ci({ version: '1', units: 'm', walls, rooms: [], openings: [] })
    const [f] = only(result, 'dimension/chains-not-checked')
    expect(f!['severity']).toBe('warn')
    expect(f!['found']).toBe('their chains not added up: the plan has 601 walls, past the 600 grid ci draws them for')
    expect(result.pass).toBe(true)
  })
})

describe('wall junctions closed', () => {
  /** Bed 1, 3.40 × 3.40 inside walls 0.20 thick, its east wall ending at y `eastTo`. */
  const bed = (eastTo: number, south: FloorPlan['walls'] = [exterior('s', [0, 0], [3.6, 0])]): FloorPlan => ({
    version: '1',
    units: 'm',
    walls: [...south, exterior('e', [3.6, 0], [3.6, eastTo]), exterior('n', [3.6, 3.6], [0, 3.6]), exterior('w', [0, 3.6], [0, 0])],
    rooms: [room('bed1', 'Bed 1', [...south.map((w) => w.id), 'e', 'n', 'w'])],
    openings: [door('d', 'w', 1.2)],
  })

  it('fails a wall stopping 0.05 m short of the wall it meets at a corner, naming 0.05 m and the end to move', () => {
    // The north wall's inside face is at y 3.50: the east wall ends at 3.45.
    const result = ci(bed(3.45))
    const [f] = only(result, 'wall/short')
    expect(f!['severity']).toBe('fail')
    expect(f!['where']).toEqual(['e', 'n'])
    expect(f!['found']).toBe('stops 0.05 m short of wall "n", at its corner in Room "Bed 1"')
    expect(f!['fits']).toBe('move its end from (3.60, 3.45) to (3.60, 3.60)')
    expect(ci(bed(3.6)).findings.filter((x) => String(x['code']).startsWith('wall/'))).toEqual([])
  })

  it('fails two pieces of one side 0.05 m apart, naming 0.05 m', () => {
    const result = ci(bed(3.6, [exterior('s1', [0, 0], [1.5, 0]), exterior('s2', [1.55, 0], [3.6, 0])]))
    const [f] = only(result, 'wall/gap')
    expect(f!['found']).toBe('leaves 0.05 m to wall "s2", on one straight side of Room "Bed 1"')
    expect(f!['fits']).toBe('move its end from (1.50, 0.00) to (1.55, 0.00)')
  })

  it('still fails a junction listed in accepted, and says a contradiction cannot be accepted', () => {
    const result = ci({ ...bed(3.45), accepted: [{ code: 'wall/short', where: 'e', reason: 'Drawn so' }] })
    const [f] = only(result, 'wall/short')
    expect(f!['severity']).toBe('fail')
    expect(f!['line']).toMatch(/; listed in accepted, but a contradiction is no design choice and cannot be accepted$/)
    expect(result.pass).toBe(false)
  })
})

describe('openings fit their walls, whatever the plan accepts', () => {
  /** A 6 m wall with partitions 0.10 m thick at x 1.00 and 3.38: a clear run of 2.28 m between them. */
  const strip = (accepted?: FloorPlan['accepted']): FloorPlan => ({
    version: '1',
    units: 'm',
    walls: [exterior('s', [0, 0], [6, 0]), exterior('e', [6, 0], [6, 4]), exterior('n', [6, 4], [0, 4]), exterior('w', [0, 4], [0, 0]), wall('p1', [1, 0], [1, 4]), wall('p2', [3.38, 0], [3.38, 4])],
    rooms: [],
    openings: [window_('win', 's', 1.0, 2.4)],
    ...(accepted === undefined ? {} : { accepted }),
  })

  it('fails a 2.40 m window on a 2.28 m stretch, listed in accepted or not', () => {
    const [plain] = ci(strip()).findings.filter((f) => (f['where'] as string[])[0] === 'win')
    expect(plain!['fits']).toBe('2.28 m fits')
    const listed = ci(strip([{ code: String(plain!['code']), where: 'win', reason: 'A wide window' }]))
    const [f] = listed.findings.filter((x) => (x['where'] as string[])[0] === 'win')
    expect(f!['severity']).toBe('fail')
    expect(f!['fits']).toBe('2.28 m fits')
    expect(f!['line']).toContain('cannot be accepted')
    expect(listed.pass).toBe(false)
  })
})

describe('every room reached from an entrance', () => {
  /**
   * A hall along the front with the front door; above it Bed 1 (x 0 to 3) and a cupboard (x 3 to
   * 5). Bed 1's only door opens into the cupboard, which has no other door.
   */
  const house = (hallDoor: boolean): FloorPlan => ({
    version: '1',
    units: 'm',
    walls: [
      exterior('s', [0, 0], [5, 0]),
      exterior('e1', [5, 0], [5, 2]),
      exterior('e2', [5, 2], [5, 4]),
      exterior('n1', [5, 4], [3, 4]),
      exterior('n2', [3, 4], [0, 4]),
      exterior('w2', [0, 4], [0, 2]),
      exterior('w1', [0, 2], [0, 0]),
      wall('hb1', [0, 2], [3, 2]),
      wall('hb2', [3, 2], [5, 2]),
      wall('bc', [3, 2], [3, 4]),
    ],
    rooms: [room('hall', 'Hall', ['s', 'e1', 'hb2', 'hb1', 'w1']), room('bed', 'Bed 1', ['hb1', 'bc', 'n2', 'w2']), room('cup', 'Cupboard', ['hb2', 'e2', 'n1', 'bc'])],
    openings: [door('front', 's', 2), door('d_bc', 'bc', 0.6), ...(hallDoor ? [door('d_hb', 'hb1', 1)] : [])],
  })

  it('fails a room whose only door opens into a cupboard with no other door, naming the hall it could open to', () => {
    const result = ci(house(false))
    const found = only(result, 'room/no-route-out')
    expect(found.map((f) => f['where'])).toEqual([['bed'], ['cup']])
    expect(found[0]!['found']).toBe('no route from an entrance: its ways through lead only to Room "Cupboard"')
    expect(found[0]!['fits']).toBe('a door to Room "Hall"')
    expect(found[0]!['line']).toBe('fail room/no-route-out Room "Bed 1": no route from an entrance: its ways through lead only to Room "Cupboard"; a door to Room "Hall"')
    expect(result.pass).toBe(false)
  })

  it('passes once Bed 1 has a door to the hall', () => {
    const result = ci(house(true))
    expect(only(result, 'room/no-route-out')).toEqual([])
    expect(result.pass).toBe(true)
  })

  it('reports the rooms as accepted when the plan accepts them', () => {
    const accepted = ['bed', 'cup'].map((where) => ({ code: 'room/no-route-out', where, reason: 'Reached from the neighbour\'s house' }))
    const result = ci({ ...house(false), accepted })
    expect(result.pass).toBe(true)
    expect(result.findings.map((f) => f['severity'])).toEqual(['accepted', 'accepted'])
  })

  it('names a door through the rooms beside it when none it shares a wall with is reached', () => {
    // An L: the hall (x 0 to 3) under Bed 1, and the cupboard beside Bed 1 with the garden under it.
    const ell: FloorPlan = {
      version: '1',
      units: 'm',
      walls: [
        exterior('s', [0, 0], [3, 0]),
        exterior('e1', [3, 0], [3, 2]),
        exterior('cs', [3, 2], [5, 2]),
        exterior('e2', [5, 2], [5, 4]),
        exterior('n1', [5, 4], [3, 4]),
        exterior('n2', [3, 4], [0, 4]),
        exterior('w2', [0, 4], [0, 2]),
        exterior('w1', [0, 2], [0, 0]),
        wall('hb', [0, 2], [3, 2]),
        wall('bc', [3, 2], [3, 4]),
      ],
      rooms: [room('hall', 'Hall', ['s', 'e1', 'hb', 'w1']), room('bed', 'Bed 1', ['hb', 'bc', 'n2', 'w2']), room('cup', 'Cupboard', ['cs', 'e2', 'n1', 'bc'])],
      openings: [door('front', 's', 1), door('d_bc', 'bc', 0.6)],
    }
    const found = only(ci(ell), 'room/no-route-out')
    expect(found.map((f) => [f['where'], f['fits']])).toEqual([
      [['bed'], 'a door to Room "Hall"'],
      [['cup'], 'a door from Room "Bed 1" to Room "Hall"'],
    ])
  })

  it('fails a ground floor with no door to the outside, naming the room to put one in', () => {
    const shut = edit(flat(), (plan) => void (plan.openings = plan.openings.filter((o) => o.id !== 'front')))
    const [f] = only(ci(shut), 'floor/no-exit')
    expect(f!['found']).toBe('no door to the outside')
    expect(f!['fits']).toMatch(/^a door to the outside from Room "/)
  })
})
