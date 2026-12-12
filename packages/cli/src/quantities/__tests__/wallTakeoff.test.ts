/**
 * SHT-68: the take-off by wall: every wall segment by the tag the plans give it, its centre line
 * and each face, its height, gross area, the openings off it by their marks and each face's net
 * area, with totals by kind that are the take-off's wall lengths and totals by named type that are
 * the wall types' own.
 */
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { door, exterior, room, wall, window_ } from '@ongrid/floorplan/test-support/plans'
import { surveyPlan } from '../survey'
import { planTakeoff, wallTakeoff } from '../takeoff'
import { wallTypeRuns } from '../finishes'

/**
 * A room 6.00 by 4.00 m outside, of 0.30 m walls 2.70 m high: the centre lines 5.70 by 3.70 m,
 * the inside 5.40 by 3.40 m. A 0.90 by 2.10 m door in the south wall, a 1.20 by 1.20 m window in
 * the north one.
 */
function box(extra: Partial<FloorPlan> = {}): FloorPlan {
  const thick = { thickness: 0.3, height: 2.7 }
  return parseFloorPlan({
    version: '1',
    units: 'm',
    walls: [
      exterior('s', [0.15, 0.15], [5.85, 0.15], thick),
      exterior('e', [5.85, 0.15], [5.85, 3.85], thick),
      exterior('n', [5.85, 3.85], [0.15, 3.85], thick),
      exterior('w', [0.15, 3.85], [0.15, 0.15], thick),
      ...(extra.walls ?? []),
    ],
    rooms: extra.rooms ?? [room('r', 'Room', ['s', 'e', 'n', 'w'])],
    openings: [door('d', 's', 1.0), window_('win', 'n', 2.0), ...(extra.openings ?? [])],
    ...(extra.types === undefined ? {} : { types: extra.types }),
  })
}

const byTag = (plan: FloorPlan) => new Map(wallTakeoff(surveyPlan(plan)).segments.map((s) => [s.tag, s] as const))

describe('the take-off by wall (SHT-68)', () => {
  it('gives a room of four walls four tags, 18.80 m of centre line in all', () => {
    const t = wallTakeoff(surveyPlan(box()))
    expect(t.segments.map((s) => s.tag)).toHaveLength(4)
    expect(new Set(t.segments.map((s) => s.tag)).size).toBe(4)
    for (const s of t.segments) expect(s.tag).toMatch(/^WT0[1-4]$/)
    expect(t.segments.reduce((sum, s) => sum + s.length, 0)).toBeCloseTo(5.7 + 3.7 + 5.7 + 3.7, 9)
    for (const s of t.segments) expect(s.height).toBe(2.7)
  })

  it('takes the door off the door wall: each face gross is its length times 2.70 m, net 1.89 m² less', () => {
    const doorWall = wallTakeoff(surveyPlan(box())).segments.find((s) => s.wall === 's')!
    expect(doorWall.length).toBeCloseTo(5.7, 9)
    expect(doorWall.openings).toEqual([{ mark: 'D1', opening: 'd', type: 'door', width: 0.9, height: 2.1, area: expect.closeTo(1.89, 9) }])
    expect(doorWall.netLength).toBeCloseTo(4.8, 9)
    const [inside, outside] = [doorWall.faces.find((f) => !f.outside)!, doorWall.faces.find((f) => f.outside)!]
    expect(inside.length).toBeCloseTo(5.4, 9)
    expect(inside.rooms).toEqual(['r'])
    expect(outside.length).toBeCloseTo(6.0, 9)
    expect(outside.rooms).toEqual([])
    for (const face of doorWall.faces) {
      expect(face.gross).toBeCloseTo(face.length * 2.7, 9)
      expect(face.net).toBeCloseTo(face.gross - 1.89, 9)
    }
    expect(doorWall.gross).toBeCloseTo(5.7 * 2.7, 9)
    expect(doorWall.net).toBeCloseTo(5.7 * 2.7 - 1.89, 9)
  })

  it('takes the window off its wall at its height in the wall: 1.44 m²', () => {
    const windowWall = wallTakeoff(surveyPlan(box())).segments.find((s) => s.wall === 'n')!
    expect(windowWall.openings).toEqual([{ mark: 'W1', opening: 'win', type: 'window', width: 1.2, height: 1.2, area: expect.closeTo(1.44, 9) }])
    for (const face of windowWall.faces) expect(face.net).toBeCloseTo(face.length * 2.7 - 1.44, 9)
  })

  it('totals each kind to the take-off\'s walls, and its inside faces to the room\'s wall face', () => {
    const survey = surveyPlan(box())
    const t = wallTakeoff(survey)
    const today = planTakeoff(survey)
    expect(t.byKind.map((k) => k.kind)).toEqual(today.walls.map((w) => w.kind))
    t.byKind.forEach((k, i) => {
      expect(k.count).toBe(today.walls[i]!.count)
      expect(k.length).toBeCloseTo(today.walls[i]!.gross, 9)
      expect(k.netLength).toBeCloseTo(today.walls[i]!.net, 9)
    })
    expect(t.byKind[0]!.length).toBeCloseTo(18.8, 9)
    expect(t.byKind[0]!.netLength).toBeCloseTo(18.8 - 0.9 - 1.2, 9)
    // The inside faces, 2 x 5.40 + 2 x 3.40 m at 2.70 m less the door and the window: the room's wall face.
    const inside = t.segments.flatMap((s) => s.faces.filter((f) => f.rooms.includes('r')))
    expect(inside.reduce((sum, f) => sum + f.length, 0)).toBeCloseTo(17.6, 9)
    expect(inside.reduce((sum, f) => sum + f.net, 0)).toBeCloseTo(17.6 * 2.7 - 1.89 - 1.44, 9)
    expect(inside.reduce((sum, f) => sum + f.net, 0)).toBeCloseTo(today.rooms[0]!.wallFace, 9)
    // The outside faces, 2 x 6.00 + 2 x 4.00 m.
    const outside = t.segments.flatMap((s) => s.faces.filter((f) => f.outside))
    expect(outside.reduce((sum, f) => sum + f.length, 0)).toBeCloseTo(20, 9)
  })

  it('cuts a wall where another meets it, each segment its share and the faces stopping at the one that meets it', () => {
    const plan = box({
      walls: [wall('p', [3, 0.15], [3, 3.85], { thickness: 0.1, height: 2.7, kind: 'partition' })],
      rooms: [room('a', 'West', ['s', 'p', 'n', 'w']), room('b', 'East', ['s', 'e', 'n', 'p'])],
    })
    const t = wallTakeoff(surveyPlan(plan))
    const south = t.segments.filter((s) => s.wall === 's')
    expect(south).toHaveLength(2)
    // One wall's two segments: its number, then a and b.
    const number = south[0]!.tag!.replace(/[a-z]+$/, '')
    expect(south.map((s) => s.tag)).toEqual([`${number}a`, `${number}b`])
    expect(south.reduce((sum, s) => sum + s.length, 0)).toBeCloseTo(5.7, 9)
    // The south wall's west part, 0.15 to 3.00 m: inside 0.30 to 2.95 m, outside 0.00 to 3.00 m.
    const west = south.find((s) => s.faces.some((f) => f.rooms.includes('a')))!
    expect(west.length).toBeCloseTo(2.85, 9)
    expect(west.faces.find((f) => f.rooms.includes('a'))!.length).toBeCloseTo(2.65, 9)
    expect(west.faces.find((f) => f.outside)!.length).toBeCloseTo(3.0, 9)
    // The door, at 1.00 to 1.90 m from the wall's start, is in the west part only.
    expect(west.openings.map((o) => o.mark)).toEqual(['D1'])
    // The partition: one segment, a room on each face.
    const partition = t.segments.find((s) => s.wall === 'p')!
    expect(partition.faces.map((f) => f.rooms)).toEqual(expect.arrayContaining([['a'], ['b']]))
    expect(partition.faces.map((f) => f.length)).toEqual([expect.closeTo(3.4, 9), expect.closeTo(3.4, 9)])
    const today = planTakeoff(surveyPlan(plan))
    for (const run of today.walls) {
      const kind = t.byKind.find((k) => k.kind === run.kind)!
      expect(kind.length).toBeCloseTo(run.gross, 9)
      expect(kind.netLength).toBeCloseTo(run.net, 9)
    }
  })

  it('totals each named wall type as the wall types do', () => {
    const plan = box({
      types: { walls: [{ id: 'brick', name: 'Brick cavity wall', kind: 'exterior', thickness: 0.3, material: 'brick' }] },
    })
    const typed = { ...plan, walls: plan.walls.map((w) => ({ ...w, wallType: 'brick' })) }
    const survey = surveyPlan(parseFloorPlan(typed))
    const [type] = wallTakeoff(survey).byType
    const [run] = wallTypeRuns(survey)
    expect(type).toMatchObject({ type: 'brick', name: 'Brick cavity wall', count: 4, segments: 4 })
    expect(type!.length).toBeCloseTo(run!.gross, 9)
    expect(type!.netLength).toBeCloseTo(run!.net, 9)
    expect(type!.net).toBeCloseTo(run!.face, 9)
    expect(wallTakeoff(survey).segments.every((s) => s.typeName === 'Brick cavity wall')).toBe(true)
  })

  it('totals every kind of the sample house to its take-off\'s walls, floor by floor and in all', () => {
    const house = parseFloorPlan(JSON.parse(readFileSync(resolve(__dirname, '../../../../../docs/samples/house.json'), 'utf8')))
    const survey = surveyPlan(house)
    const floors = [...new Set(survey.facts.floors.map((f) => f.id))]
    for (const floor of [undefined, ...floors.map((f) => [f])]) {
      const t = wallTakeoff(survey, floor)
      const today = planTakeoff(survey, floor)
      expect(t.byKind.map((k) => k.kind)).toEqual(today.walls.map((w) => w.kind))
      t.byKind.forEach((k, i) => {
        expect(k.count).toBe(today.walls[i]!.count)
        expect(k.length).toBeCloseTo(today.walls[i]!.gross, 6)
        expect(k.netLength).toBeCloseTo(today.walls[i]!.net, 6)
      })
      // Every segment tagged, its tag printed once.
      expect(t.segments.every((s) => s.tag !== null)).toBe(true)
      expect(new Set(t.segments.map((s) => s.tag)).size).toBe(t.segments.length)
    }
    expect(byTag(house).size).toBeGreaterThan(0)
  })
})
