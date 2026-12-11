/**
 * SHT-93: an interior elevation is drawn to the room's real ceiling: an eaves wall to the roof at
 * its inner face, a gable along the roof's slopes, a stated ceiling under the roof flat, a glazed
 * wall as glass, and its height chains at the face's low end and at its highest point.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseFloorPlan } from '../../types/floorplan'
import { faceTopAt, isInteriorRefusal, roomElevation, roomFaces, underFace, type InteriorElevation } from '../interiorElevation'

type Plan = ReturnType<typeof parseFloorPlan>

const wall = (id: string, start: number[], end: number[], extra: Record<string, unknown> = {}) => ({ id, start, end, thickness: 0.2, height: 2.4, kind: 'exterior', ...extra })

/**
 * A room 3.00 m wide and 4.00 m long inside, on walls 0.2 m thick, so its walls' centre lines run
 * 3.2 m by 4.2 m. The gable's ridge runs along the longer sides, north to south: the west and east
 * walls are its eaves walls and the south and north walls its gables. Its eaves are at `eaves` on
 * the centre lines.
 */
function cabin(roof: Record<string, unknown>, room: Record<string, unknown> = {}, extra: Record<string, unknown> = {}): Plan {
  return parseFloorPlan({
    floors: [{ id: 'ground', name: 'Ground floor', roof }],
    walls: [wall('s', [0, 0], [3.2, 0]), wall('e', [3.2, 0], [3.2, 4.2]), wall('n', [3.2, 4.2], [0, 4.2]), wall('w', [0, 4.2], [0, 0])],
    rooms: [{ id: 'room', name: 'Room', boundary: ['s', 'e', 'n', 'w'], ...room }],
    ...extra,
  })
}

const face = (plan: Plan, room: string, way: string): InteriorElevation => {
  const found = roomElevation(plan, room, way)
  if (isInteriorRefusal(found)) throw new Error(`refused: ${found.refused}`)
  return found
}

const points = (list: readonly { x: number; y: number }[]): [number, number][] => list.map((p) => [Number(p.x.toFixed(6)) + 0, Number(p.y.toFixed(6)) + 0])

const chain = (e: InteriorElevation, kind: string) => e.chains.find((c) => c.kind === kind)

/**
 * Under a 45 degree gable the underside rises 1 m a metre from the eaves line. Eaves at 2.30 m on
 * the centre lines put it at 2.30 + 0.10 × tan 45° = 2.40 m at the eaves walls' inner faces, 0.1 m
 * in, and at 2.40 + 1.50 × tan 45° = 3.90 m over the middle of the 3.00 m between them.
 */
const steep = () => cabin({ shape: 'gable', eaves: 2.3, pitch: 45 })

describe('the face of a room under a gable roof (SHT-93)', () => {
  it('follows the gable along both slopes: a pentagon to 3.90 m at the apex', () => {
    const south = face(steep(), 'room', 'south')
    expect(south.width).toBeCloseTo(3, 9)
    expect(points(south.outline)).toEqual([[0, 0], [3, 0], [3, 2.4], [1.5, 3.9], [0, 2.4]])
    expect(south.height).toBeCloseTo(3.9, 9)
    expect(south.heightStated).toBe(false)
  })

  it('gives the gable a height chain of 2400 at its low end and 3900 at the apex, both from the floor', () => {
    const south = face(steep(), 'room', 'south')
    const height = chain(south, 'height')!
    expect(height.dimensions.map((d) => Math.round(d.value * 1000))).toEqual([2400])
    expect(height.dimensions[0]!.from).toEqual({ x: 0, y: 0 })
    const peak = chain(south, 'peak')!
    expect(peak.axis).toBe('vertical')
    expect(peak.dimensions.map((d) => Math.round(d.value * 1000))).toEqual([3900])
    expect(peak.dimensions[0]!.from.x).toBeCloseTo(1.5, 9)
    expect(peak.dimensions[0]!.from.y).toBe(0)
    expect(peak.dimensions[0]!.ends.map((end) => end.kind)).toEqual(['floor', 'ceiling'])
  })

  it('draws the eaves side, 4.00 m long, as a rectangle 4.00 by 2.40 with one height chain', () => {
    const west = face(steep(), 'room', 'west')
    expect(west.width).toBeCloseTo(4, 9)
    expect(points(west.outline)).toEqual([[0, 0], [4, 0], [4, 2.4], [0, 2.4]])
    expect(chain(west, 'height')!.dimensions[0]!.value).toBeCloseTo(2.4, 9)
    expect(chain(west, 'peak')).toBeUndefined()
  })

  it('keeps every face a rectangle 2.40 high when the room states 2.40, the ceiling below the roof', () => {
    const plan = cabin({ shape: 'gable', eaves: 2.3, pitch: 45 }, { height: 2.4 })
    for (const f of roomFaces(plan, 'room')) {
      const e = face(plan, 'room', f.wall)
      expect(e.outline).toHaveLength(4)
      expect(points(e.outline)).toEqual([[0, 0], [Number(e.width.toFixed(6)), 0], [Number(e.width.toFixed(6)), 2.4], [0, 2.4]])
      expect(e.height).toBeCloseTo(2.4, 9)
      expect(chain(e, 'peak')).toBeUndefined()
    }
  })

  it('stands no face higher than the roof\'s underside over it, anywhere along it, under a 50 degree roof', () => {
    // Eaves walls at 2.40 m: the underside over a point x metres from the nearer eaves line is
    // 2.40 + x × tan 50°, and never over the ridge, 1.60 m in.
    const plan = cabin({ shape: 'gable', eaves: 2.4, pitch: 50 })
    const tan = Math.tan((50 * Math.PI) / 180)
    const underside = (x: number): number => 2.4 + Math.min(x, 3.2 - x, 1.6) * tan
    for (const way of ['north', 'east', 'south', 'west']) {
      const e = face(plan, 'room', way)
      // Where along the face's line a point is, measured from the west eaves line.
      const across = (u: number): number => (way === 'south' ? 3.1 - u : way === 'north' ? 0.1 + u : way === 'west' ? 0.1 : 3.1)
      for (let k = 0; k * 0.1 <= e.width + 1e-9; k++) {
        const u = Math.min(k * 0.1, e.width)
        expect(faceTopAt(e.topLine, u)).toBeLessThanOrEqual(underside(across(u)) + 1e-9)
        expect(faceTopAt(e.topLine, u)).toBeCloseTo(underside(across(u)), 6)
      }
      for (const p of e.outline) expect(p.y).toBeLessThanOrEqual(underside(across(p.x)) + 1e-9)
    }
  })

  it('cuts a partition that keeps its own height to its top, under the roof where that is lower', () => {
    // An inside wall 2.60 m high across the room at y 2.1: the roof at its face is 2.40 m at the
    // eaves walls, rising 1 m a metre, so it cuts the corners until 0.20 m in, then the wall's top.
    const plan = parseFloorPlan({
      floors: [{ id: 'ground', name: 'Ground floor', roof: { shape: 'gable', eaves: 2.3, pitch: 45 } }],
      walls: [
        wall('s', [0, 0], [3.2, 0]), wall('e', [3.2, 0], [3.2, 4.2]), wall('n', [3.2, 4.2], [0, 4.2]), wall('w', [0, 4.2], [0, 0]),
        { id: 'p', start: [0, 2.1], end: [3.2, 2.1], thickness: 0.2, height: 2.6, kind: 'interior' },
      ],
      rooms: [{ id: 'room', name: 'Room', boundary: ['s', 'e', 'p', 'w'] }],
    })
    const north = face(plan, 'room', 'north')
    expect(points(north.outline)).toEqual([[0, 0], [3, 0], [3, 2.4], [2.8, 2.6], [0.2, 2.6], [0, 2.4]])
    expect(north.height).toBeCloseTo(2.6, 9)
  })

  it('slopes under a lean-to, its height chain at the low end on the right and its peak at the left', () => {
    // A mono-pitch roof from eaves at 2.30 m on the south line to 4.40 m on the north line, 4.2 m
    // away: 0.5 m a metre, so 2.35 m at the south wall's inner face and 4.35 m at the north's.
    // Looking east, the north end is on the left.
    const plan = cabin({ shape: 'mono-pitch', eaves: 2.3, ridge: 4.4, highSide: 'north' })
    const east = face(plan, 'room', 'east')
    expect(points(east.outline)).toEqual([[0, 0], [4, 0], [4, 2.35], [0, 4.35]])
    const height = chain(east, 'height')!
    expect(height.dimensions[0]!.value).toBeCloseTo(2.35, 9)
    expect(height.dimensions[0]!.from.x).toBeCloseTo(4, 9)
    expect(height.dimensions[0]!.normal).toEqual({ x: 1, y: 0 })
    const peak = chain(east, 'peak')!
    expect(peak.dimensions[0]!.value).toBeCloseTo(4.35, 9)
    expect(peak.dimensions[0]!.from.x).toBe(0)
    expect(peak.dimensions[0]!.normal).toEqual({ x: -1, y: 0 })
  })
})

describe('a glazed gable (SHT-93)', () => {
  const glazed = () =>
    cabin(
      { shape: 'gable', eaves: 2.3, pitch: 45 },
      { finishes: { walls: 'White paint', bands: [{ finish: 'Tile', wall: 's', from: 0.9, height: 0.6 }, { finish: 'Tile', wall: 'w', from: 0.9, height: 0.6 }] } },
      { types: { walls: [{ id: 'glass', name: 'Glazed gable', glazed: true, mullionSpacing: 1, transomSpacing: 1.2 }] } }
    )
  const withGlass = (): Plan => {
    const plan = glazed()
    return parseFloorPlan({ ...plan, walls: plan.walls.map((w) => (w.id === 's' ? { ...w, wallType: 'glass' } : w)) })
  }

  it('is glass over its whole outline, with no finish band on it', () => {
    const south = face(withGlass(), 'room', 'south')
    expect(south.glass).toHaveLength(1)
    expect(points(south.glass[0]!.outline)).toEqual(points(south.outline))
    expect(south.finishes.filter((f) => f.wall === 's')).toEqual([])
    // The band on the solid eaves wall is still there.
    expect(face(withGlass(), 'room', 'west').finishes.some((f) => f.band && f.wall === 'w')).toBe(true)
  })

  it('stands its mullions every 1.00 m and its transoms every 1.20 m, each cut to the outline', () => {
    // Mullions at u 1 and 2, each from the floor to 2.40 + 1.00 = 3.40 m. Transoms at 1.20 and
    // 2.40 m across the whole width, and at 3.60 m where the slopes stand that high: 3.60 - 2.40 =
    // 1.20 m in from each eaves line, so from u 1.20 to 1.80.
    const [glass] = face(withGlass(), 'room', 'south').glass
    expect(glass!.mullions.map((m) => [m.at, Number(m.from.toFixed(6)), Number(m.to.toFixed(6))])).toEqual([[1, 0, 3.4], [2, 0, 3.4]])
    expect(glass!.transoms.map((t) => [t.at, Number(t.from.toFixed(6)), Number(t.to.toFixed(6))])).toEqual([[1.2, 0, 3], [2.4, 0, 3], [3.6, 1.2, 1.8]])
  })

  it('has no glass on a face of solid walls', () => {
    expect(face(withGlass(), 'room', 'west').glass).toEqual([])
  })
})

describe('a face under a flat ceiling (SHT-93)', () => {
  const house = (): Plan => parseFloorPlan(JSON.parse(readFileSync(resolve(__dirname, '../../../../../docs/samples/house.json'), 'utf8')))

  it('is the rectangle of before on every face of the sample house', () => {
    const plan = house()
    for (const room of plan.rooms) {
      for (const f of roomFaces(plan, room.id)) {
        const e = face(plan, room.id, f.wall)
        expect(e.outline).toEqual([{ x: 0, y: 0 }, { x: e.width, y: 0 }, { x: e.width, y: e.height }, { x: 0, y: e.height }])
        expect(e.height).toBe(2.6)
        expect(e.glass).toEqual([])
        expect(e.chains.map((c) => c.kind)).not.toContain('peak')
      }
    }
  })

  it('gives the same answer for the same plan twice', () => {
    expect(JSON.stringify(face(steep(), 'room', 'south'))).toBe(JSON.stringify(face(steep(), 'room', 'south')))
    expect(JSON.stringify(face(house(), 'kitchen', 'north'))).toBe(JSON.stringify(face(house(), 'kitchen', 'north')))
  })
})

describe('a rectangle cut to the face (underFace, SHT-93)', () => {
  const top = [{ x: 0, y: 2.4 }, { x: 1.5, y: 3.9 }, { x: 3, y: 2.4 }]

  it('is null wholly under the top, nothing wholly over it, and cut where the top falls through it', () => {
    expect(underFace(top, 0.5, 2.5, 0.9, 2.1)).toBeNull()
    expect(underFace(top, 0, 0.1, 2.6, 3.0)).toEqual([])
    expect(points(underFace(top, 0, 0.4, 2.6, 3.0)![0]!)).toEqual([[0.2, 2.6], [0.4, 2.6], [0.4, 2.8]])
    // A window from u 0 to 1 and 2.0 to 3.0 m up: the top crosses 3.0 at u 0.6.
    expect(points(underFace(top, 0, 1, 2, 3)![0]!)).toEqual([[0, 2], [1, 2], [1, 3], [0.6, 3], [0, 2.4]])
  })
})
