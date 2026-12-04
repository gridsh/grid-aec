/**
 * CMD-92: the sheet grid_compare draws marks the rooms that moved, that serve another use and that
 * one option lacks, captions each column and says what is compared.
 */
import { describe, expect, it } from 'vitest'
import { compileRoomsText } from '@ongrid/floorplan/rooms'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { comparePlans } from '../../quantities/compare'
import { surveyPlan } from '../../quantities/survey'
import { compareSheet } from '../compareSheet'
import { sheetView } from '../views'

function plan(body: string): FloorPlan {
  const result = compileRoomsText(`plan "Row"\nwalls outside 0.2 inside 0.1 height 2.7\n${body}\n`)
  expect(result.problems).toEqual([])
  return parseFloorPlan(result.plan)
}

const kitchenLeft = plan('room hall "Hall" living 6 x 4 at 0,0\nroom kitchen "Kitchen" kitchen 3 x 4 east of hall\nroom toilet "Toilet" bathroom 3 x 4 east of kitchen')
const swapped = plan('room hall "Hall" living 6 x 4 at 0,0\nroom toilet "Toilet" bathroom 3 x 4 east of hall\nroom kitchen "Kitchen" kitchen 3 x 4 east of toilet')

function sheet(plans: FloorPlan[], labels: string[]) {
  const surveys = plans.map((p) => surveyPlan(p))
  const comparisons = surveys.slice(1).map((s, i) => comparePlans(surveys[0]!, s, [labels[0]!, labels[i + 1]!]))
  return compareSheet(surveys, labels, comparisons, plans.map((p, i) => ({ plan: p, title: labels[i]! })))
}

describe('the marks on the sheet of options', () => {
  it('marks a kitchen and a toilet that swapped places as rooms of another use, and names them under the option', () => {
    const { entries, heading } = sheet([kitchenLeft, swapped], ['A', 'B'])
    expect(entries[1]!.marks!.map((m) => [m.kind, m.text])).toEqual([
      ['use', 'Toilet, was Kitchen in A'],
      ['use', 'Kitchen, was Toilet in A']
    ])
    expect(entries[1]!.caption).toEqual(['Another use than in A: Toilet, Kitchen.'])
    expect(entries[0]!.caption).toEqual(['The base the others are compared with.'])
    expect(entries[0]!.marks).toEqual([])
    expect(heading.title).toBe('Compared with A: B')
    expect(heading.key).toHaveLength(3)
  })

  it('marks a room one option lacks in the option that has it, and a room that moved as it was', () => {
    const three = plan('room living "Living" living 4 x 4 at 0,0\nroom spine "Spine" corridor 1.2 x 4 east of living\nroom bed "Bedroom" bedroom 4 x 4 east of spine')
    const wider = plan('room living "Living" living 5 x 4 at 0,0\nroom spine "Spine" corridor 1.2 x 4 east of living\nroom bed "Bedroom" bedroom 3 x 4 east of spine\nroom store "Store" storage 2 x 4 east of bed')
    const { entries } = sheet([three, wider], ['A', 'B'])
    expect(entries[1]!.marks!.map((m) => [m.kind, m.text])).toEqual([['moved', 'Spine moved'], ['missing', 'Store, not in A']])
    expect(entries[1]!.caption).toEqual(['Moved: Spine.', 'Not in A: Store.'])
    expect(entries[0]!.marks).toEqual([])
  })

  it('marks the room the first option has and the second lacks, in the first', () => {
    const { entries } = sheet([kitchenLeft, plan('room hall "Hall" living 6 x 4 at 0,0\nroom kitchen "Kitchen" kitchen 3 x 4 east of hall')], ['A', 'B'])
    expect(entries[0]!.marks!.map((m) => [m.kind, m.text])).toEqual([['missing', 'Toilet, not in B']])
    expect(entries[0]!.caption).toContain('Not in B: Toilet.')
  })

  it('marks nothing and says so for two equal options, and draws the sheet', async () => {
    const { entries, heading } = sheet([kitchenLeft, kitchenLeft], ['A', 'B'])
    expect(entries.map((e) => e.marks)).toEqual([[], []])
    expect(entries[1]!.caption).toEqual(['No room moved, changed use or is missing against A.'])
    const drawn = await sheetView(entries, 'working', undefined, heading)
    expect(drawn.png.length).toBeGreaterThan(1000)
    const bare = await sheetView(entries.map((e) => ({ plan: e.plan, title: e.title })), 'working')
    // The heading rows and the captions make the sheet taller; the scale is the same.
    expect(drawn.height).toBeGreaterThan(bare.height)
    expect(drawn.pxPerMetre).toBeCloseTo(bare.pxPerMetre, 5)
  })

  it('draws a marked option', async () => {
    const { entries, heading } = sheet([kitchenLeft, swapped], ['A', 'B'])
    const drawn = await sheetView(entries, 'working', undefined, heading)
    expect(drawn.png.length).toBeGreaterThan(1000)
  })
})
