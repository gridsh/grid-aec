/**
 * SHT-68: the drafting standard, one table: four line weights a step finer for each halving of the
 * scale, what each draws, the wall hatches in the key's order, three text heights and one typeface.
 */
import { describe, expect, it } from 'vitest'
import {
  DRAFTED_WEIGHTS,
  DRAFTING_SCALES,
  DRAFTING_TYPEFACE,
  HATCH_FROM,
  HATCH_SPACING,
  LINE_WEIGHTS,
  PEN_WIDTHS,
  TEXT_HEIGHTS,
  WALL_HATCHES,
  draftingScaleFor,
  penFor,
  textRatio,
} from '../drafting'
import { MATERIAL_HATCHES } from '../materialHatch'

describe('the drafting standard (SHT-68)', () => {
  it('has four weights at 1:50, 1:100 and 1:200, heaviest first, each finer at the smaller scale', () => {
    expect(DRAFTING_SCALES).toEqual([50, 100, 200])
    expect(LINE_WEIGHTS).toEqual(['cut', 'medium', 'fine', 'finest'])
    for (const scale of DRAFTING_SCALES) {
      const pens = LINE_WEIGHTS.map((weight) => PEN_WIDTHS[scale][weight])
      expect([...pens].sort((a, b) => b - a)).toEqual(pens)
      expect(new Set(pens).size).toBe(4)
    }
    for (const weight of LINE_WEIGHTS) {
      expect(PEN_WIDTHS[50][weight]).toBeGreaterThan(PEN_WIDTHS[100][weight])
      expect(PEN_WIDTHS[100][weight]).toBeGreaterThan(PEN_WIDTHS[200][weight])
    }
    expect(PEN_WIDTHS[50]).toEqual({ cut: 0.7, medium: 0.35, fine: 0.25, finest: 0.18 })
  })

  it('draws the cut walls heaviest; openings and edges in view next; fixtures next; furniture, dimensions and hatching thinnest', () => {
    expect(DRAFTED_WEIGHTS.cutWall).toBe('cut')
    expect(DRAFTED_WEIGHTS.cutColumn).toBe('cut')
    for (const element of ['doorLeaf', 'windowFrame', 'jamb', 'edgeInView'] as const) expect(DRAFTED_WEIGHTS[element]).toBe('medium')
    expect(DRAFTED_WEIGHTS.fixture).toBe('fine')
    for (const element of ['furniture', 'dimension', 'hatch'] as const) expect(DRAFTED_WEIGHTS[element]).toBe('finest')
    expect(penFor('cutWall', 50)).toBe(0.7)
    expect(penFor('furniture', 50)).toBe(0.18)
    expect(penFor('fixture', 100)).toBe(0.18)
  })

  it('takes the pens of the nearest scale it has, by ratio', () => {
    expect([20, 50, 70, 71, 100, 141, 142, 200, 500].map(draftingScaleFor)).toEqual([50, 50, 50, 100, 100, 100, 200, 200, 200])
    expect(penFor('cutWall', 75)).toBe(PEN_WIDTHS[100].cut)
  })

  it('hatches each wall material from 1:50, 1.5 mm apart, in the order the key lists them', () => {
    expect(HATCH_FROM).toBe(50)
    expect(HATCH_SPACING).toBe(1.5)
    expect(WALL_HATCHES).toBe(MATERIAL_HATCHES)
  })

  it('sets notes at 2.5 mm, room names at 3.5 mm and titles at 5 mm, in one typeface', () => {
    expect(TEXT_HEIGHTS).toEqual({ note: 2.5, roomName: 3.5, title: 5 })
    expect(textRatio('roomName')).toBeCloseTo(1.4, 12)
    expect(textRatio('title')).toBe(2)
    expect(DRAFTING_TYPEFACE.family.startsWith(`'${DRAFTING_TYPEFACE.name}'`)).toBe(true)
  })
})
