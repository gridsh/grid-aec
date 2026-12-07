/** BRF-7: a room wish with no size and no count reads as English, given or assumed. */
import { describe, expect, it } from 'vitest'
import { compileRoomsText } from '@ongrid/floorplan/rooms'
import { parseBrief } from '../brief'
import { briefLines } from '../lines'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'

function plan(): FloorPlan {
  const compiled = compileRoomsText([
    'walls outside 0.3 inside 0.1 height 2.6',
    'room hall "Hall" corridor 6 x 3',
    'room kit "Kitchen" kitchen 3 x 3 north of hall',
    'door d-in in hall south, centred, 1.2 wide',
    'door d-k between hall and kit, centred, 0.9 wide',
    '',
  ].join('\n'))
  expect(compiled.problems).toEqual([])
  return compiled.plan as unknown as FloorPlan
}

function textOf(wish: Record<string, unknown>): string {
  const lines = briefLines(plan(), parseBrief({ rooms: [wish] }, { versionNeeded: false }))
  expect(lines).toHaveLength(1)
  return lines[0]!.text
}

describe('BRF-7: the words for a room wished for with no size and no count', () => {
  it('says "asked for" for a room the person gave', () => {
    expect(textOf({ use: 'kitchen', level: 'must', source: 'given', quote: 'their words' })).toBe('met (must): rooms used as kitchen: asked for, drawn.')
    expect(textOf({ use: 'bathroom', level: 'must', source: 'given', quote: 'their words' })).toBe('missed (must): rooms used as bathroom: asked for, not drawn.')
  })

  it('says "assumed", never "assumed for", for a room Grid assumed', () => {
    expect(textOf({ use: 'kitchen', level: 'should', source: 'assumed' })).toBe('met (should, assumed): rooms used as kitchen: assumed, drawn.')
    expect(textOf({ name: 'Study', level: 'should', source: 'assumed' })).toBe('missed (should, assumed): "Study": assumed, not drawn.')
  })

  it('keeps "to avoid" for a room asked or assumed to be left out', () => {
    expect(textOf({ use: 'bathroom', level: 'avoid', source: 'given', quote: 'their words' })).toBe('met (avoid): rooms used as bathroom: asked to avoid, not drawn.')
    expect(textOf({ use: 'kitchen', level: 'avoid', source: 'assumed' })).toBe('missed (avoid, assumed): rooms used as kitchen: assumed to avoid, drawn.')
  })
})
