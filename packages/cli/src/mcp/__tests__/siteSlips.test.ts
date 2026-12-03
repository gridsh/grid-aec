/**
 * ARE-129: a curved street frontage named once, north as a bearing, a massing plan told once, and
 * the person's missed site limits in the check.
 *
 * The massing block stands at x 3 to 12, y 10 to 20 (two floors of the outline, 3 m each) on a
 * 15 × 30 m plot whose street front is a curve: 12 chords from (0, 0) to (15, 0) on a circle bowing
 * 2 m south (radius 15.0625 m, centre (7.5, 13.0625)). Edges 1 to 12 are the curve, on the street,
 * where 12 m was asked; the block is 10 m from the curve's ends and 12 m from its middle.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench, type Reply } from './replay/harness'

const RADIUS = 15.0625
const CENTRE = [7.5, 13.0625] as const
const from = Math.atan2(-CENTRE[1], -CENTRE[0])
const to = Math.atan2(-CENTRE[1], 15 - CENTRE[0])
const CURVE = Array.from({ length: 13 }, (_, i) => {
  const angle = from + ((to - from) * i) / 12
  return i === 0 ? [0, 0] : i === 12 ? [15, 0] : [CENTRE[0] + RADIUS * Math.cos(angle), CENTRE[1] + RADIUS * Math.sin(angle)]
})
const STREET = Array.from({ length: 12 }, (_, i) => i + 1)
const OUTLINE = [[3, 10], [12, 10], [12, 20], [3, 20]]

const BLOCK = {
  version: '1',
  units: 'm',
  floors: [
    { id: 'ground', name: 'Ground floor', level: 0, height: 3, building: 'office', outline: OUTLINE },
    { id: 'first', name: 'First floor', level: 1, height: 3, building: 'office', outline: OUTLINE },
  ],
  walls: [],
  rooms: [],
  openings: [],
  site: {
    boundary: [...CURVE, [15, 30], [0, 30]],
    streets: STREET,
    setbacks: [{ from: 'street', distance: 12, source: 'given' }, { from: 'all', distance: 3, source: 'given' }],
  },
}
const BRIEF = {
  version: '1',
  figures: { building_height: { value: 5, level: 'must', source: 'given', quote: 'five metres at most' } },
}

let b: Bench
beforeAll(() => {
  b = bench({ 'block.json': BLOCK, 'block.brief.json': BRIEF })
})
afterAll(() => b.close())

async function ok(name: string, args: Record<string, unknown>): Promise<Reply> {
  const reply = await b.call(name, args)
  expect(reply.isError, reply.text).toBe(false)
  return reply
}
const file = (name: string): Record<string, unknown> => JSON.parse(readFileSync(join(b.folder, name), 'utf8')) as Record<string, unknown>

describe('a curved street frontage, once (ARE-129)', () => {
  it('is one frontage in grid_measure what=site, its distance at the nearest edge', async () => {
    const reply = await ok('grid_measure', { what: 'site', plan: 'block.json' })
    expect(reply.text).toContain('on the street: edges 1 to 12 (one street frontage, ')
    const lines = reply.text.split('\n')
    const frontage = lines.filter((line) => line.startsWith('  Edges 1 to 12, one street frontage '))
    expect(frontage).toHaveLength(1)
    expect(frontage[0]).toMatch(/along it, at its nearest, edge (1|12): 10\.\d\d m from .*; you asked for 12\.00 m: 1\.\d\d m short\.$/)
    // No line for each edge of the curve.
    expect(lines.filter((line) => /^ {2}Edge \d+, on the street:/.test(line))).toEqual([])
    const set = lines.filter((line) => line.startsWith('  Set-back from the street frontage, edges 1 to 12'))
    expect(set).toHaveLength(1)
    expect(lines.filter((line) => /^ {2}Set-back from edge ([1-9]|1[0-2]) /.test(line))).toEqual([])
    const data = reply.data as { answer: { frontages: { edges: number[]; nearest: number; short: number }[]; boundary: { edges: unknown[] } } }
    expect(data.answer.frontages.map((f) => f.edges)).toEqual([STREET])
    expect(data.answer.boundary.edges).toHaveLength(15)
  })

  it('is one set-back note in grid_check, and the massing is said once', async () => {
    const reply = await ok('grid_check', { plan: 'block.json' })
    const setback = reply.text.split('\n').filter((line) => line.includes('[plan/setback-short]'))
    expect(setback).toHaveLength(1)
    expect(setback[0]).toContain('from the street frontage, edges 1 to 12')
    expect(reply.text).toContain('The plan is massing, floor outlines with no rooms yet, so no check that looks at rooms ran')
    expect(reply.text).not.toContain('Add the rooms.')
    // The floors have no rooms: nothing is said to be left out for their kind of building.
    expect(reply.text).not.toContain('for-building]')
    // The person's missed site limit is listed, as theirs.
    expect(reply.text).toContain('Building height: used 6.50 m, your limit at most 5.00 m: not met, 1.50 m over.')
  })
})

describe('north as a true-north bearing (ARE-129)', () => {
  it('is written counter-clockwise, as the plan file holds it', async () => {
    await ok('grid_set_site', { plan: 'block.json', north_bearing: 15, out: 'bearing.json' })
    expect(file('bearing.json')['north']).toBe(-15)
    await ok('grid_set_plan', { plan: 'block.json', north_bearing: 270, out: 'west.json' })
    expect(file('west.json')['north']).toBe(90)
    const both = await b.call('grid_set_site', { plan: 'block.json', north: 10, north_bearing: 15 })
    expect(both.isError).toBe(true)
    expect(both.text).toContain('Give one of north, north_points and north_bearing, not north and north_bearing.')
  })
})
