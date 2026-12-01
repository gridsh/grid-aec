/**
 * CNT-76: a floor's finished floor level, its height over the ground and its freeboard over the
 * plan's flood level are fields of the query tools, for finding and counting floors by level.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { askPlan, fieldOf, GRID_FIELDS, select } from '../query'
import { surveyPlan } from '../survey'

const wall = (id: string, floor: string, start: [number, number], end: [number, number]) => ({ id, start, end, thickness: 0.3, height: 2.7, floor })
const box = (floor: string) => [wall(`${floor}-s`, floor, [0, 0], [10, 0]), wall(`${floor}-e`, floor, [10, 0], [10, 8]), wall(`${floor}-n`, floor, [10, 8], [0, 8]), wall(`${floor}-w`, floor, [0, 8], [0, 0])]
const room = (floor: string) => ({ id: `r-${floor}`, name: floor, boundary: box(floor).map((w) => w.id), floor })

function plan(site: Record<string, unknown> = {}): FloorPlan {
  return parseFloorPlan({
    version: '1',
    floors: [
      { id: 'b', name: 'Basement', level: -1, elevation: -3 },
      { id: 'g', name: 'Ground', level: 0, elevation: 10.5 - 0 },
      { id: 'u', name: 'First', level: 1 },
    ],
    walls: [...box('b'), ...box('g'), ...box('u')],
    rooms: [room('b'), room('g'), room('u')],
    openings: [],
    site,
  })
}

const FLOOD = { datums: [{ id: 'flood', kind: 'flood', level: -0.5, name: 'Design flood level' }] }

function values(p: FloorPlan, name: string): Record<string, unknown> {
  const asked = askPlan(surveyPlan(p))
  const field = fieldOf(asked, name, 'field')
  return Object.fromEntries(asked.parts.filter((part) => part.kind === 'floor').map((part) => [part.id, asked.value(part, field)]))
}

describe('CNT-76 a floor\'s levels as fields', () => {
  it('lists the three fields for floors only', () => {
    for (const name of ['elevation', 'height above ground', 'freeboard']) {
      const info = GRID_FIELDS.find((f) => f.name === name)
      expect(info?.kinds).toEqual(['floor'])
      expect(info?.unit).toBe('m')
    }
  })

  it('gives each floor its finished floor level as the plan stacks it', () => {
    const levels = values(plan(), 'elevation')
    expect(levels['b']).toBe(-3)
    expect(levels['g']).toBe(10.5)
    expect(levels['u']).toBeGreaterThan(13)
    expect(levels['u']).toBeLessThan(13.6)
  })

  it('finds floors by their level', () => {
    const asked = askPlan(surveyPlan(plan()))
    const found = select(asked, { kinds: ['floor'], where: ['elevation >= 10'] })
    expect(found.map((p) => p.id)).toEqual(['g', 'u'])
  })

  it('gives the height over the stated ground, negative below it', () => {
    const above = values(plan({ ground: 10.5 }), 'height above ground')
    expect(above['g']).toBe(0)
    expect(above['b']).toBeLessThan(0)
    expect(above['u']).toBeGreaterThan(0)
  })

  it('gives the freeboard over the highest flood level, and none when the plan names none', () => {
    const free = values(plan(FLOOD), 'freeboard')
    expect(free['g']).toBe(11)
    expect(free['b']).toBe(-2.5)
    expect(Object.values(values(plan(), 'freeboard')).every((v) => v === null)).toBe(true)
  })

  it('lets a floor under the flood level be found', () => {
    const asked = askPlan(surveyPlan(plan(FLOOD)))
    expect(select(asked, { kinds: ['floor'], where: ['freeboard < 0'] }).map((p) => p.id)).toEqual(['b'])
    expect(select(asked, { kinds: ['floor'], where: ['freeboard is missing'] })).toEqual([])
  })
})
