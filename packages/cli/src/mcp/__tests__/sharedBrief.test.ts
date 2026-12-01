/**
 * CMD-80: grid_compare holds every option to one brief, says each wish met or missed per option,
 * and names an option whose own brief has drifted from it.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { compileRoomsText } from '@ongrid/floorplan/rooms'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { parseBrief } from '../../brief/brief'
import { scoreSharedBrief } from '../../brief/shared'
import { bench, type Bench } from './replay/harness'

let b: Bench | null = null
afterEach(() => {
  b?.close()
  b = null
})

function compiled(lines: readonly string[]): FloorPlan {
  const out = compileRoomsText([...lines, ''].join('\n'))
  expect(out.problems).toEqual([])
  return parseFloorPlan(out.plan)
}

/** A small clinic with a prep room, a theatre and an x-ray room. */
const FULL = compiled([
  'walls outside 0.3 inside 0.1 height 2.8',
  'room hall "Hall" corridor 12 x 1.6',
  'room c "Consult" office 3 x 4 north of hall',
  'room p "Prep" store 3 x 3 east of c',
  'room t "Theatre" office 4 x 4 east of p',
  'room x "X-ray" office 2 x 3 east of t',
  'door d-in in hall south, centred, 1.2 wide',
  'door d1 between hall and c, centred, 0.9 wide',
  'door d2 between hall and p, centred, 0.9 wide',
  'door d3 between hall and t, centred, 1.2 wide',
  'door d4 between hall and x, centred, 0.9 wide',
])

/** The same clinic with consult rooms only. */
const BARE = compiled([
  'walls outside 0.3 inside 0.1 height 2.8',
  'room hall "Hall" corridor 12 x 1.6',
  'room c "Consult" office 3 x 4 north of hall',
  'room c2 "Consult 2" office 3 x 4 east of c',
  'door d-in in hall south, centred, 1.2 wide',
  'door d1 between hall and c, centred, 0.9 wide',
  'door d2 between hall and c2, centred, 0.9 wide',
])

const said = { level: 'must', source: 'given', quote: 'what they said' } as const
const BRIEF = {
  version: '1',
  rooms: [
    { name: 'Consult', area: 12, ...said },
    { name: 'Prep', area: 9, ...said },
    { name: 'Theatre', area: 16, ...said },
    { name: 'X-ray', area: 6, ...said },
  ],
}
/** The brief as the second option's copy has drifted: the consult room only, and a wish of its own. */
const DRIFTED = { version: '1', rooms: [BRIEF.rooms[0], { name: 'Kennels', count: 1, ...said }] }

describe('one brief for every option (CMD-80)', () => {
  it('measures every wish of one brief on each option, one line a wish', () => {
    const brief = parseBrief(BRIEF)
    const { lines, scores } = scoreSharedBrief(brief, [{ label: 'A', plan: FULL }, { label: 'B', plan: BARE }])
    expect(lines.map((line) => [line.where, line.about])).toEqual([['rooms[0]', 'Consult'], ['rooms[1]', 'Prep'], ['rooms[2]', 'Theatre'], ['rooms[3]', 'X-ray']])
    expect(lines.map((line) => line.states)).toEqual([
      { A: 'met', B: 'met' },
      { A: 'met', B: 'missed' },
      { A: 'met', B: 'missed' },
      { A: 'met', B: 'missed' },
    ])
    expect(scores).toEqual([{ label: 'A', met: 4, missed: 0, open: 0, differs: 0 }, { label: 'B', met: 1, missed: 3, open: 0, differs: 0 }])
  })

  it('holds both options to the first option\'s brief and names the second\'s drifted copy', async () => {
    b = bench({ 'option-a.json': FULL, 'option-b.json': BARE, 'option-a.brief.json': BRIEF, 'option-b.brief.json': DRIFTED })
    const reply = await b.call('grid_compare', { plans: ['option-a.json', 'option-b.json'] })
    expect(reply.isError, reply.text).toBe(false)
    expect(reply.text).toContain('One brief for every option: "option-a.brief.json", beside A; B\'s own ("option-b.brief.json") has drifted from it: lacks 3 of its wishes and adds 1.')
    expect(reply.text).toContain('  A: 4 met, 0 missed; B: 1 met, 3 missed.')
    expect(reply.text).toContain('  Where the options differ:')
    expect(reply.text).toMatch(/"X-ray" \(must\), asked 6 m²: A met \([\d.]+\), B missed/)
    expect(reply.text).toContain('1 more line the same in every option, in the data.')
    expect(reply.text).toContain('nothing about any rule')
    const data = reply.data!['brief'] as Record<string, unknown>
    expect(data).toMatchObject({ file: 'option-a.brief.json', from: 'option', beside: 'A' })
    expect(data['options']).toMatchObject([
      { label: 'A', own: 'same', lacks: [], adds: [], met: 4, missed: 0 },
      { label: 'B', own: 'differs', lacks: ['rooms[1]', 'rooms[2]', 'rooms[3]'], adds: ['rooms[1]'], met: 1, missed: 3 },
    ])
    expect(reply.text.length).toBeLessThan(4000)
  })

  it('takes the brief the call names, and says an option with none keeps none', async () => {
    b = bench({ 'option-a.json': FULL, 'option-b.json': BARE, 'clinic.brief.json': BRIEF })
    const reply = await b.call('grid_compare', { plans: ['option-b.json', 'option-a.json'], labels: ['Bare', 'Full'], brief: 'clinic.brief.json' })
    expect(reply.isError, reply.text).toBe(false)
    expect(reply.text).toContain('One brief for every option: "clinic.brief.json", named in the call; Bare keeps none of its own; Full keeps none of its own.')
    expect(reply.text).toContain('Bare: 1 met, 3 missed; Full: 4 met, 0 missed.')
  })

  it('says the wishes missed in every option', async () => {
    const brief = { version: '1', rooms: [...BRIEF.rooms, { name: 'Pharmacy', area: 5, ...said }] }
    b = bench({ 'option-a.json': FULL, 'option-b.json': BARE, 'option-a.brief.json': brief, 'option-b.brief.json': brief })
    const reply = await b.call('grid_compare', { plans: ['option-a.json', 'option-b.json'] })
    expect(reply.text).toContain('One brief for every option: "option-a.brief.json", beside A.')
    expect(reply.text).toContain('Missed in every option: "Pharmacy" (must).')
    expect(reply.data!['rules']).toContainEqual(expect.stringContaining('The brief\'s lines are each measured as the drawing is'))
  })

  it('refuses a brief that is no brief file, is not there, or is outside the project', async () => {
    b = bench({ 'option-a.json': FULL, 'option-b.json': BARE })
    const plans = ['option-a.json', 'option-b.json']
    const notBrief = await b.call('grid_compare', { plans, brief: 'option-a.json' })
    expect(notBrief).toMatchObject({ isError: true })
    expect(notBrief.text).toContain('brief names a brief file, <name>.brief.json')
    const missing = await b.call('grid_compare', { plans, brief: 'nobody.brief.json' })
    expect(missing).toMatchObject({ isError: true })
    expect(missing.text).toContain('There is no brief at "nobody.brief.json"')
    const outside = await b.call('grid_compare', { plans, brief: '../../elsewhere.brief.json' })
    expect(outside).toMatchObject({ isError: true })
    expect(outside.text).toContain('outside the project folder')
    b.write('broken.brief.json', { version: '1', rooms: 'none' })
    const broken = await b.call('grid_compare', { plans, brief: 'broken.brief.json' })
    expect(broken).toMatchObject({ isError: true })
    expect(broken.text).toContain('The brief "broken.brief.json" was not read: broken.brief.json is not a brief')
  })

  it('answers as before when fewer than two options keep a brief and the call names none', async () => {
    for (const briefs of [{}, { 'option-a.brief.json': BRIEF }]) {
      b = bench({ 'option-a.json': FULL, 'option-b.json': BARE, ...briefs })
      const reply = await b.call('grid_compare', { plans: ['option-a.json', 'option-b.json'] })
      expect(reply.isError, reply.text).toBe(false)
      expect(reply.text).not.toContain('One brief')
      expect(reply.data).not.toHaveProperty('brief')
      b.close()
      b = null
    }
  })
})
