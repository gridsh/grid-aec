/**
 * SHT-78: an interior elevation mark stands at the point of its room nearest the one under the
 * room's label where all of it is inside the room and clear of every line and word; a room with
 * no such point keeps it inside where it covers least. What is drawn is read from the picture's
 * own elements.
 */
import { describe, expect, it } from 'vitest'
import type { InteriorMark } from '@ongrid/floorplan/geometry'
import { interiorMarkFootprint } from '../drawingMarks'
import { pathRuns, placeMark, sceneInk, type MarkFootprint } from '../interiorPlace'
import { el } from '../svgNode'

const square = (half: number) => ({ minX: -half, maxX: half, minY: -half, maxY: half })
const room = (w: number, h: number) => ({ polygon: [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: h }, { x: 0, y: h }] })
const NONE = { words: 0, lines: 0 }

describe('pathRuns', () => {
  it('reads lines, a close and an arc: a half circle of radius 5 from (10,0) to (20,0) passes (15,-5)', () => {
    const [run] = pathRuns('M0,0L10,0A5,5 0 0 1 20,0Z')
    expect(run![0]).toEqual([0, 0])
    expect(run![1]).toEqual([10, 0])
    // Eight pieces along the arc, its fourth point halfway round.
    expect(run![5]![0]).toBeCloseTo(15, 9)
    expect(run![5]![1]).toBeCloseTo(-5, 9)
    expect(run![9]).toEqual([20, 0])
    expect(run![10]).toEqual([0, 0])
  })

  it('reads relative moves, lines across and up, and pairs after a move as lines', () => {
    expect(pathRuns('m1,1 2,0 h3 v-4')).toEqual([[[1, 1], [3, 1], [6, 1], [6, -3]]])
  })
})

describe('sceneInk', () => {
  it('reads a line through its groups\' transforms onto the plan, y up, with half its pen, and leaves a room\'s fill out', () => {
    const nodes = [
      el('path', { 'data-part': 'room', d: 'M0,0L9,0L9,-9Z' }),
      el('g', { transform: 'translate(1 -2) scale(0.5)' }, [el('path', { d: 'M0,0L4,0', 'stroke-width': 2 })]),
    ]
    const ink = sceneInk(nodes)
    expect(ink.pieces).toHaveLength(1)
    const [a, b, half] = ink.pieces[0]!
    expect(a).toEqual({ x: 1, y: 2 })
    expect(b).toEqual({ x: 3, y: 2 })
    expect(half).toBe(0.5)
  })
})

describe('placeMark', () => {
  // A 4.00 x 3.00 m room with its name's box, 1.00 x 0.40 m, in the middle; a mark 0.50 m square.
  const footprint: MarkFootprint = { numbers: [], body: [square(0.25)] }
  const name = { minX: 1.5, maxX: 2.5, minY: 1.3, maxY: 1.7 }

  it('keeps the point under the label when it is clear', () => {
    expect(placeMark({ x: 2, y: 0.8 }, footprint, room(4, 3), { pieces: [], words: [name] }, 0.1, NONE)).toEqual({ at: { x: 2, y: 0.8 }, clear: true })
  })

  it('moves a mark on the name to the nearest clear point: 0.50 m up, clear of the name\'s top at 1.70 m by 0.05 m', () => {
    const place = placeMark({ x: 2, y: 1.5 }, footprint, room(4, 3), { pieces: [], words: [name] }, 0.1, NONE)
    expect(place.clear).toBe(true)
    expect(place.at.x).toBeCloseTo(2, 9)
    expect(place.at.y).toBeCloseTo(2, 9)
  })

  it('keeps off a line by half its pen and the clearance: a line at x = 2.60 m sends a mark at 2.50 m to 2.20 m, its nearer side', () => {
    // The name, and a line from (2.6,0) to (2.6,3) 0.10 m wide; the mark, from under the name at (2.5,0.8), clears it at
    // x + 0.25 <= 2.6 - 0.05 - 0.05 (2.20 m, 0.30 m off) before x - 0.25 >= 2.6 + 0.05 + 0.05 (3.00 m, 0.50 m off).
    const line = [{ x: 2.6, y: 0 }, { x: 2.6, y: 3 }, 0.05] as const
    const place = placeMark({ x: 2.5, y: 0.8 }, footprint, room(4, 3), { pieces: [line], words: [name] }, 0.1, { words: 0, lines: 0.05 })
    expect(place.clear).toBe(true)
    expect(place.at.x).toBeCloseTo(2.2, 9)
    expect(place.at.y).toBeCloseTo(0.8, 9)
  })

  it('in a room too small to hold it clear, keeps it wholly inside where it covers least', () => {
    // A 1.00 m square room with a word 0.20 m square in its middle; a mark 0.90 m square covers it wherever it stands inside.
    const word = { minX: 0.4, maxX: 0.6, minY: 0.4, maxY: 0.6 }
    const place = placeMark({ x: 0.2, y: 0.2 }, { numbers: [], body: [square(0.45)] }, room(1, 1), { pieces: [], words: [word] }, 0.05, NONE)
    expect(place.clear).toBe(false)
    expect(place.at.x).toBeCloseTo(0.45, 9)
    expect(place.at.y).toBeCloseTo(0.45, 9)
  })
})

describe('interiorMarkFootprint', () => {
  it('is in the sheet\'s pixels: a number 17 px out from the middle, its letters 0.8 of 11 px over a baseline 3 px under its middle', () => {
    const mark: InteriorMark = { room: 'r', at: { x: 0, y: 0 }, below: 1, views: [{ look: { x: 0, y: 1 }, label: '1', wall: 'w' }] } as unknown as InteriorMark
    for (const mpp of [0.01, 0.02]) {
      const { numbers, body } = interiorMarkFootprint(mark, mpp)
      expect(numbers[0]!.minY / mpp).toBeCloseTo(14 - 2.75, 9)
      expect(numbers[0]!.maxY / mpp).toBeCloseTo(14 + 8.8, 9)
      expect((numbers[0]!.maxX - numbers[0]!.minX) / mpp).toBeCloseTo(0.62 * 11, 9)
      expect(body[0]).toEqual(square(5 * mpp))
    }
  })
})
