import { describe, expect, it } from 'vitest'
import { REFERENCE_CHECKS } from '@ongrid/viewer/src/picture/reference/checks'
import { compareCounts, type Counts, type Scoreboard } from '../src/counts'
import { drawingChecks } from '../src/drawings'
import { report } from '../src/report'

// SHT-43: the reference set's drawing checks, as the scoreboard stores and prints them.
describe('the drawings line', () => {
  const detail = drawingChecks()

  it('runs the ten buildings from their plan files, every check in rank order', () => {
    expect(detail.buildings).toBe(10)
    expect(detail.drawings).toBe(30)
    expect(Object.keys(detail).slice(4)).toEqual([...REFERENCE_CHECKS])
    expect(Number(detail.holds)).toBeLessThanOrEqual(Number(detail.applies))
    expect(Number(detail.holds)).toBeGreaterThan(0)
  })

  it('is printed but compared with nothing, so the five counts and the guards decide the run', () => {
    const counts = { roomsMeasuredWrong: 1, damageSilent: 1, turnsAnswered: 1, mistakesNamed: 1, checksFed: 1, roomsNotMeasured: 1, soundPlansWithAlarm: 1 } satisfies Counts
    const area = { plans: 1, plansGridCannotRead: 0, compared: 1, wrong: 0, notMeasured: 0 }
    const result: Scoreboard = {
      counts,
      detail: { 'areas:lab': area, 'areas:generated': area, 'areas:sound': area, damage: {}, sound: { plans: 1, plansWithAWarning: 0, warnings: 0 }, turns: { turns: 1, answered: 1 }, checks: { checks: 1, fed: 1 }, mistakes: { mistakes: 1, named: 1 }, drawings: detail },
      noRefereeFigure: []
    }
    const stored = { what: 'test', counts }
    const { text, worse } = report(result, stored, stored, false)
    expect(worse).toBe(false)
    expect(text).toContain(`Drawings (not a count): ${detail.holds} of ${detail.applies} checks hold on 30 sections and elevations of 10 buildings; by rank: roof-pitch ${detail['roof-pitch']}, earth `)
    expect(compareCounts(counts, counts).map((c) => c.id)).not.toContain('drawings')
  })
})
