import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { REFERENCE_CHECKS } from '../reference/checks'
import { runReferenceSet } from '../reference/run'
import { REFERENCE_SET } from '../reference/set'

/**
 * SHT-43: the reference set's sections and elevations, each drawn as a sheet draws it and its SVG
 * held to the checks in rank order. Every check that holds on today's drawings must keep holding;
 * the ones that do not hold yet are listed below. A listed one that comes to hold fails nothing:
 * the scoreboard's line shows it, and the entry can then come off the list.
 */
const FIXTURES = resolve(__dirname, '../../../fixtures/drawings')
const read = (file: string): string => readFileSync(resolve(FIXTURES, file), 'utf8')

/** What does not hold yet, as `<building> <drawing> <check>`. */
const NOT_YET: ReadonlySet<string> = new Set([
  // Walls of different materials are cut and seen in one fill; only glass is drawn apart (VEW-23).
  'hip-bungalow section-A material-fills',
  'basement-house section-A material-fills',
  'terrace-row section-A material-fills',
  'stepped-block section-A material-fills',
  'stepped-block elevation-south material-fills',
  'stepped-block elevation-east material-fills'
])

describe('the reference set of sections and elevations', () => {
  const run = runReferenceSet(read)

  it('keeps ten buildings, each a plan file of its own, with its sections and elevations', () => {
    expect(REFERENCE_SET).toHaveLength(10)
    const files = readdirSync(FIXTURES).filter((f) => f.endsWith('.plan.json')).sort()
    expect(files).toEqual(REFERENCE_SET.map((b) => `${b.id}.plan.json`).sort())
    for (const building of REFERENCE_SET) {
      expect(building.drawings.filter((d) => d.kind === 'section').length, building.id).toBeGreaterThan(0)
      expect(building.drawings.filter((d) => d.kind === 'elevation').length, building.id).toBeGreaterThan(0)
    }
    expect(run.drawings).toHaveLength(REFERENCE_SET.reduce((n, b) => n + b.drawings.length, 0))
  })

  it('answers every check on every drawing, in rank order', () => {
    for (const drawing of run.drawings) expect(drawing.results.map((r) => r.check)).toEqual([...REFERENCE_CHECKS])
  })

  it('applies each check to some drawing of the set', () => {
    for (const check of REFERENCE_CHECKS) expect(run.tally[check].applies, check).toBeGreaterThan(0)
  })

  it('holds every check that applies, but those that do not hold yet', () => {
    const failing = run.drawings.flatMap((d) => d.results.filter((r) => r.verdict === 'fails').map((r) => ({ key: `${d.building} ${d.drawing} ${r.check}`, figures: r.figures })))
    expect(failing.filter((f) => !NOT_YET.has(f.key))).toEqual([])
  })

  it('lists as not holding yet only checks that apply to their drawing', () => {
    const applying = new Set(run.drawings.flatMap((d) => d.results.filter((r) => r.verdict !== 'none').map((r) => `${d.building} ${d.drawing} ${r.check}`)))
    expect([...NOT_YET].filter((key) => !applying.has(key))).toEqual([])
  })

  it('checks a roof along its pitch wherever one is cut across or seen end on, and the earth under every section', () => {
    expect(run.tally['roof-pitch'].applies).toBe(10)
    expect(run.tally.earth.applies).toBe(REFERENCE_SET.length)
  })
})
