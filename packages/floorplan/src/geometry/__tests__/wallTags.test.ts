/**
 * SHT-67: a tag on every wall segment. The L-shaped house below has outside walls 0.3 m thick on
 * centre lines, and one inside wall `x` from the long south wall up to the inside corner:
 *
 *   y 9 +-----n-----+
 *       |           step
 *       |    A      |
 *   y 5 w           +------ne-----+
 *       |           x      B      e
 *   y 0 +------s----+-------------+
 *       x 0         6             12
 *
 * `x` meets `s` at x 6, away from its ends, so `s` is cut in two; its other end is the corner of
 * `ne` and `step`, the ends of both, so it cuts neither. Every other wall is one segment.
 */
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { describe, expect, it } from 'vitest'
import { FloorPlanSchema } from '../../types/floorplan'
import type { FloorPlan, Opening, Wall } from '../plan'
import { segmentLetter, wallTags, type WallTag } from '../wallTags'

const outer = (id: string, start: [number, number], end: [number, number]): Wall => ({ id, start, end, thickness: 0.3, height: 2.7, kind: 'exterior' })
const inner = (id: string, start: [number, number], end: [number, number]): Wall => ({ id, start, end, thickness: 0.1, height: 2.7, kind: 'interior' })

function lHouse(more: { walls?: Wall[]; openings?: Opening[]; north?: number } = {}): FloorPlan {
  return {
    version: '1',
    units: 'm',
    walls: [
      outer('s', [0, 0], [12, 0]),
      outer('e', [12, 0], [12, 5]),
      outer('ne', [12, 5], [6, 5]),
      outer('step', [6, 5], [6, 9]),
      outer('n', [6, 9], [0, 9]),
      outer('w', [0, 9], [0, 0]),
      inner('x', [6, 0], [6, 5]),
      ...(more.walls ?? []),
    ],
    rooms: [
      { id: 'a', name: 'A', boundary: ['s', 'x', 'step', 'n', 'w'] },
      { id: 'b', name: 'B', boundary: ['s', 'e', 'ne', 'x'] },
    ],
    openings: more.openings ?? [],
    ...(more.north === undefined ? {} : { north: more.north }),
  }
}

/** What a tag stands for: its wall and the stretch of it, to the millimetre. */
const stands = (tag: WallTag): string => `${tag.tag} ${tag.wall} ${tag.from.toFixed(3)}-${tag.to.toFixed(3)}`

describe('wall segment tags', () => {
  it('cuts the long outside wall where the inside wall meets it, and counts outside segments plus inside ones', () => {
    const tags = wallTags(lHouse())
    // By hand: six outside walls, the south one in two, so 7 outside segments; 1 inside segment.
    expect(tags).toHaveLength(8)
    expect(tags.filter((t) => t.outside)).toHaveLength(7)
    expect(tags.filter((t) => !t.outside)).toHaveLength(1)
    const south = tags.filter((t) => t.wall === 's')
    expect(south.map((t) => [t.tag, t.from, t.to])).toEqual([
      ['W05a', 6, 12],
      ['W05b', 0, 6],
    ])
    expect(south.map((t) => t.length)).toEqual([6, 6])
  })

  it('numbers the outside walls clockwise from the north-west corner, then the inside walls', () => {
    expect(wallTags(lHouse()).map((t) => `${t.tag} ${t.wall}`)).toEqual(['W01 n', 'W02 step', 'W03 ne', 'W04 e', 'W05a s', 'W05b s', 'W06 w', 'W07 x'])
  })

  it('starts from the north-west corner the plan states: north to the left of the drawing starts at its lower left', () => {
    // North 90 degrees counter-clockwise from +Y points to -X, so east is up the drawing: the
    // north-west corner is the lower left, and clockwise from it runs up the drawing's left wall.
    expect(wallTags(lHouse({ north: 90 })).slice(0, 2).map((t) => `${t.tag} ${t.wall}`)).toEqual(['W01 w', 'W02 n'])
  })

  it('gives the outside face of an outside wall, its corners as the joints cut them, and none on an inside wall', () => {
    const tags = wallTags(lHouse())
    const n = tags.find((t) => t.wall === 'n')!
    // n runs from (6, 9) to (0, 9); its outside is north, 0.15 out, and its face reaches the
    // mitred corners: 0.15 past the centre line's end at the west, and stops 0.15 short at the
    // inside corner, where it meets step's face.
    expect(n.outward).toEqual({ x: 0, y: 1 })
    expect(n.face![0].x).toBeCloseTo(6.15, 9)
    expect(n.face![0].y).toBeCloseTo(9.15, 9)
    expect(n.face![1].x).toBeCloseTo(-0.15, 9)
    expect(n.face![1].y).toBeCloseTo(9.15, 9)
    const x = tags.find((t) => t.wall === 'x')!
    expect(x.outward).toBeNull()
    expect(x.face).toBeNull()
  })

  it('keeps every tag when an inside door moves', () => {
    const door = (offset: number): Opening => ({ id: 'dx', wall: 'x', type: 'door', offset, width: 0.8, sill: 0, height: 2.1 })
    const before = wallTags(lHouse({ openings: [door(0.5)] })).map(stands)
    const after = wallTags(lHouse({ openings: [door(3.2)] })).map(stands)
    expect(after).toEqual(before)
  })

  it('cuts W03 in two when a wall meets it, gives the new wall the next number and leaves every other tag', () => {
    const before = wallTags(lHouse())
    expect(before.find((t) => t.tag === 'W03')).toMatchObject({ wall: 'ne', from: 0, to: 6 })
    // A stub 1.5 m long from the middle of ne into room B, its far end free.
    const after = wallTags(lHouse({ walls: [inner('stub', [9, 5], [9, 3.5])] }))
    const w03 = after.filter((t) => t.wall === 'ne')
    // ne runs west from (12, 5): clockwise round the building is east, so W03a is its far half.
    expect(w03.map((t) => [t.tag, t.from, t.to])).toEqual([
      ['W03a', 3, 6],
      ['W03b', 0, 3],
    ])
    expect(after.find((t) => t.wall === 'stub')).toMatchObject({ tag: 'W08', from: 0, to: 1.5 })
    const rest = (tags: readonly WallTag[]): string[] => tags.filter((t) => t.wall !== 'ne' && t.wall !== 'stub').map(stands)
    expect(rest(after)).toEqual(rest(before))
  })

  it('numbers each floor in its own block, letters a wall cut in three, and shows no id', () => {
    const house = FloorPlanSchema.parse(JSON.parse(readFileSync(resolve(__dirname, '../../../../../docs/samples/house.json'), 'utf8')))
    const tags = wallTags(house)
    // Two floors of nine walls: the ground floor from WT01, the first from WT101 (SHT-91: its windows are marked W1 and on).
    expect(tags.filter((t) => t.floor === 'ground').map((t) => t.number)).toEqual([1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 5, 5, 6, 7, 7, 7, 8, 9])
    expect(new Set(tags.filter((t) => t.floor === 'first').map((t) => t.number))).toEqual(new Set([101, 102, 103, 104, 105, 106, 107, 108, 109]))
    // The north wall, cut where the hall's two walls meet it at x 4.4 and 5.8, west to east.
    expect(tags.filter((t) => t.wall === 'ground-ext-north').map((t) => t.tag)).toEqual(['WT01a', 'WT01b', 'WT01c'])
    expect(tags.filter((t) => t.wall === 'ground-ext-north').map((t) => t.middle.x)).toEqual([2.2, 5.1, 6.9])
    const ids = new Set(house.walls.map((w) => w.id))
    for (const tag of tags) {
      expect(tag.tag).toMatch(/^WT\d{2,3}[a-z]*$/)
      expect(ids.has(tag.tag)).toBe(false)
    }
    // Each segment once.
    expect(new Set(tags.map((t) => t.tag)).size).toBe(tags.length)
  })

  it('leaves out dividing lines, railings and walls to be demolished', () => {
    const plan = lHouse({ walls: [{ ...inner('line', [0, 4], [6, 4]), virtual: true, thickness: 0 }, { ...inner('rail', [1, 1], [2, 1]), railing: true }, { ...inner('gone', [1, 2], [5, 2]), phase: 'demolished' }] })
    const walls = new Set(wallTags(plan).map((t) => t.wall))
    expect(walls.has('line')).toBe(false)
    expect(walls.has('rail')).toBe(false)
    expect(walls.has('gone')).toBe(false)
    // The dividing line meets w and x and cuts neither.
    expect(wallTags(plan).filter((t) => t.wall === 'w')).toHaveLength(1)
  })

  it('letters a to z, then aa', () => {
    expect([0, 1, 25, 26, 27, 51, 52].map(segmentLetter)).toEqual(['a', 'b', 'z', 'aa', 'ab', 'az', 'ba'])
  })
})
