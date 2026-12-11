import { describe, expect, it } from 'vitest'
import type { DrawingMarks } from '@ongrid/floorplan/geometry'
import { drawingMarkNodes } from '../drawingMarks'
import { LOOKS } from '../look'
import { drawnStretches } from '../sectionBreaks'
import { toSvg } from '../svgNode'

/**
 * SHT-77: a section's line is lifted where it would run through words, and its ends stay.
 * A cut 10.00 m long runs up the plan along x = 0, from (0, -5) to (0, 5); a room's name stands
 * across it, a box 3.00 m long and 0.40 m high centred on the line.
 */
const NAME: [number, number, number, number] = [-1.5, -0.2, 1.5, 0.2]
const FROM = { x: 0, y: -5 }
const TO = { x: 0, y: 5 }

describe('drawnStretches', () => {
  it('draws the whole run when no words are in its way', () => {
    expect(drawnStretches(FROM, TO, [], 0.018, 0.16)).toEqual([[0, 10]])
    // A box beside the line, further than the clearance, is no obstacle.
    expect(drawnStretches(FROM, TO, [[0.5, -0.2, 3.5, 0.2]], 0.018, 0.16)).toEqual([[0, 10]])
  })

  it('lifts the pen across a box at the edges of the box plus the clearance on each side', () => {
    // The box runs from 4.80 to 5.20 along the line (y -0.2 to 0.2): the break is 4.782 to 5.218.
    const [first, second] = drawnStretches(FROM, TO, [NAME], 0.018, 0.16)
    expect(drawnStretches(FROM, TO, [NAME], 0.018, 0.16)).toHaveLength(2)
    expect(first![0]).toBe(0)
    expect(first![1]).toBeCloseTo(4.782, 9)
    expect(second![0]).toBeCloseTo(5.218, 9)
    expect(second![1]).toBeCloseTo(10, 9)
  })

  it('makes one break of two boxes that run into each other and two of boxes apart', () => {
    expect(drawnStretches(FROM, TO, [[-1, -0.2, 1, 0.2], [-1, 0.2, 1, 0.6]], 0.018, 0.16)).toHaveLength(2)
    expect(drawnStretches(FROM, TO, [[-1, -0.2, 1, 0.2], [-1, 2, 1, 2.4]], 0.018, 0.16)).toHaveLength(3)
  })

  it('keeps both ends of a line that is wholly under words', () => {
    const stretches = drawnStretches(FROM, TO, [[-1, -6, 1, 6]], 0.018, 0.16)
    expect(stretches).toEqual([[0, 0.16], [9.84, 10]])
  })

  it('breaks a slanting line where it crosses the box grown by the clearance', () => {
    // From (-5, -5) to (5, 5), 14.142 m long; the box -0.5..0.5 grown by 0.1 meets it from -0.6 to 0.6 on either axis: along it 4.4 to 5.6 times the diagonal's length.
    const [first, second] = drawnStretches({ x: -5, y: -5 }, { x: 5, y: 5 }, [[-0.5, -0.5, 0.5, 0.5]], 0.1, 0.1)
    expect(first![1]).toBeCloseTo(4.4 * Math.SQRT2, 9)
    expect(second![0]).toBeCloseTo(5.6 * Math.SQRT2, 9)
  })
})

/** The marks of a plan with one cut. */
const marks = (): DrawingMarks => ({ section: { from: FROM, to: TO, look: { x: 1, y: 0 }, label: 'A' }, sections: [], elevations: [], levels: [], spots: [], setOut: [], access: null, schedule: [] }) as unknown as DrawingMarks

/** The `d` of the cut's line, at 1:100 with 0.01 m a pixel: the pen is 0.18 mm, 0.018 m, and 2 pixels more are left round a word: 0.038 m. */
const lineOf = (texts: readonly [number, number, number, number][]): string => {
  const svg = toSvg(drawingMarkNodes(marks(), LOOKS.technical, 0.01, 100, undefined, [], texts))
  return /data-part="section-mark-line" d="([^"]*)"/.exec(svg)![1]!
}

describe('the section line as drawn', () => {
  it('is one run from end to end with no words in its way', () => {
    expect(lineOf([])).toBe('M0,5L0,-5')
  })

  it('has one break across a name 3.00 m long, from 0.238 m under it to 0.238 m over it, and keeps its ends', () => {
    // Heavy ends of 16 pixels (0.16 m) at each end; the cut runs from y -5 to 5, the page's y runs down.
    expect(lineOf([NAME])).toBe('M0,5L0,0.238M0,-0.238L0,-5')
    const svg = toSvg(drawingMarkNodes(marks(), LOOKS.technical, 0.01, 100, undefined, [], [NAME]))
    expect(svg.match(/data-part="section-mark-end"/g)).toHaveLength(2)
    expect(svg).toContain('data-part="section-mark-head"')
  })

  it('draws both end stubs of a line wholly under words', () => {
    expect(lineOf([[-1, -6, 1, 6]])).toBe('M0,5L0,4.84M0,-4.84L0,-5')
  })
})
