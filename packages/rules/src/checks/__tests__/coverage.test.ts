/**
 * MSG-2: every check Grid has says what it looked at. A check added without its coverage fails
 * here, so it cannot run in silence.
 */
import { describe, expect, it } from 'vitest'
import { RULES as PLAN_RULES } from '@ongrid/floorplan/geometry'
import { edit, flat, twoFloorHouse, withoutOpening } from '@ongrid/floorplan/test-support/plans'
import { checkLocalRules, LOOKS_AT, RULES, skipWhy } from '..'
import type { SkipReason } from '../types'

const REASONS: SkipReason[] = ['cannot_be_drawn', 'no_stairs', 'way_out_not_drawn', 'no_rooms', 'alone_off_ground', 'use_not_covered']

describe('what each check looked at', () => {
  it('knows what every check looks at, the core plan checks among them', () => {
    expect(Object.keys(LOOKS_AT).sort()).toEqual(RULES.map((r) => r.id).sort())
    for (const rule of PLAN_RULES) expect(Object.hasOwn(LOOKS_AT, rule.id), rule.id).toBe(true)
  })

  it('words every reason, plainly, never as a pass', () => {
    for (const reason of REASONS) {
      const why = skipWhy(reason)
      expect(why.length).toBeGreaterThan(0)
      expect(why).not.toMatch(/\b(comply|complies|approved|passes|fine|ok)\b/i)
    }
  })

  it('lists no check that applies a figure, and no skip for a place, a use or a building (COD-9)', () => {
    const report = checkLocalRules(flat())
    expect(report.coverage.map((c) => c.ruleId)).toEqual(PLAN_RULES.map((r) => r.id))
    const reasons = new Set(report.coverage.flatMap((c) => c.skipped.map((s) => s.reason)))
    for (const gone of ['no_place', 'no_use', 'no_figures_for_place', 'above_escape_storeys']) expect(reasons.has(gone as never)).toBe(false)
    expect(report).not.toHaveProperty('place')
    for (const c of report.coverage) expect(c).not.toHaveProperty('readFor')
  })

  it('upstairs with no stairs: the routes skip the floor, the doors are still looked at', () => {
    const report = checkLocalRules(withoutOpening(twoFloorHouse(), 'd_up'))
    const routes = report.coverage.find((c) => c.ruleId === 'room-reaches-exit')!
    expect(routes.skipped.filter((s) => s.reason === 'no_stairs').length).toBeGreaterThan(0)
    const door = report.coverage.find((c) => c.ruleId === 'room-has-door')!
    expect(door.lookedAtCount + door.skippedCount).toBe(twoFloorHouse().rooms.length)
  })

  it('a room that cannot be drawn is skipped by every room check, for that reason', () => {
    const broken = edit(flat(), (copy) => {
      copy.walls.find((w) => w.id === 'bb')!.thickness = 0
    })
    const report = checkLocalRules(broken)
    const left = report.notChecked.find((n) => n.reason === 'cannot_be_drawn')!.rooms
    expect(left.length).toBeGreaterThan(0)
    for (const c of report.coverage.filter((x) => x.looksAt === 'room')) {
      const skipped = c.skipped.filter((s) => s.reason === 'cannot_be_drawn').flatMap((s) => s.ids)
      expect(skipped, c.ruleId).toEqual([...left].sort())
    }
  })
})
