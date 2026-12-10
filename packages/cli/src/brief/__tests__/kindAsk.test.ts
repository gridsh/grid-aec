/**
 * COD-9: the check and every change's answer no longer ask what the building is (ARE-85): no figure is
 * applied by the kind of building, so there is nothing to hold back, and a name no home's room has
 * is read as the person wrote it. The questions about homes still wait for the kind to be stated.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { compileRoomsText } from '@ongrid/floorplan/rooms'
import type { FloorPlan } from '@ongrid/floorplan/geometry'
import { inspectPlan } from '@ongrid/rules'
import { bench, type Bench } from '../../mcp/__tests__/replay/harness'
import { homeQuestions } from '../../quantities/homes'
import { surveyPlan } from '../../quantities/survey'

let b: Bench | null = null
afterEach(() => {
  b?.close()
  b = null
})

/** Two small rooms used as bedrooms, with no window, off a hall: a home's checks would find much. */
function text(first = 'Bed bay 1', second = 'Isolation room', more: readonly string[] = []): string {
  return [
    ...more,
    'walls outside 0.3 inside 0.1 height 2.6',
    'room hall "Hall" corridor 5 x 2',
    `room one "${first}" bedroom 2 x 2.5 north of hall`,
    `room two "${second}" bedroom 2 x 2.5 east of one`,
    'door d-in in hall south, centred, 0.9 wide',
    'door d-one between hall and one, centred, 0.9 wide',
    'door d-two between hall and two, centred, 0.9 wide',
    '',
  ].join('\n')
}

function plan(source: string, country?: string): FloorPlan {
  const compiled = compileRoomsText(source)
  expect(compiled.problems).toEqual([])
  const made = compiled.plan as unknown as FloorPlan
  return country === undefined ? made : ({ ...made, site: { ...made.site, country } } as FloorPlan)
}

const ASK = 'What is this building?'
const CODES = ['plan/not-checked-building-kind', 'plan/not-checked-sizes-for-building', 'plan/not-checked-escapes-for-building', 'room/too-small', 'room/no-escape-opening']

describe('COD-9: the check', () => {
  it('asks nothing of a plan with names no home\'s room has, whatever country it states', () => {
    for (const country of [undefined, 'US', 'GB']) {
      const result = inspectPlan(plan(text(), country))
      expect(result.lines.filter((l) => CODES.includes(l.code)), String(country)).toEqual([])
      expect(result).not.toHaveProperty('withoutPlace')
    }
  })

  it('gives the same lines for a plan that says it is a home, a health building or says nothing', () => {
    const codes = (kind: string[]): string[] => inspectPlan(plan(text('Bed bay 1', 'Isolation room', kind), 'US')).lines.map((l) => l.code)
    expect(codes(['building home'])).toEqual(codes([]))
    expect(codes(['building health'])).toEqual(codes([]))
  })

  it('asks about no home until the kind is stated', () => {
    expect(homeQuestions(surveyPlan(plan(text())))).toEqual([])
    expect(homeQuestions(surveyPlan(plan(text('Bedroom 1', 'Bedroom 2')))).length).toBeGreaterThan(0)
  })
})

describe('COD-9: the answers', () => {
  it('ask nothing about the building in the answer to a write, an edit and grid_check', async () => {
    b = bench({})
    const wrote = await b.call('grid_write_rooms', { plan: 'p.json', rooms: text() })
    expect(wrote.isError, wrote.text).toBe(false)
    expect(wrote.text).not.toContain(ASK)
    const edited = await b.call('grid_rename_room', { plan: 'p.json', room: 'hall', name: 'Staff base' })
    expect(edited.isError, edited.text).toBe(false)
    expect(edited.text).not.toContain(ASK)
    const check = await b.call('grid_check', { plan: 'p.json' })
    expect(check.text).not.toContain(ASK)
    expect(check.text).not.toMatch(/no figure was applied|has yet to say what kind of building/)
  })
})
