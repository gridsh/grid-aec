/**
 * ARE-133 (C37): ellipse, smooth-curve and polyline walls, followed by tangent arcs. An oval hall
 * measures as the ellipse does, not as four arcs round it; a blob is one wall; a polyline's pieces
 * are its own; openings and rooms land on the pieces; and a wall that cannot be followed says why.
 */
import { describe, expect, it } from 'vitest'
import type { FloorPlan, Wall } from '../plan'
import { expandFreeCurves, followCurve, pointOn, type CurvePiece } from '../freeCurves'
import { withPatterns } from '../patterns'
import { buildFloorPlan } from '../floorplan'
import { validatePlan } from '../validate'
import { wallLength } from '../wall'
import { parseFloorPlan } from '../../types/floorplan'
import { EXPORT_FORMATS, exportPlan } from '../../export/planExport'
import { buildScene } from '../scene3d'

type Tuple = [number, number]

const T = 0.2

const wall = (id: string, start: Tuple, end: Tuple, extra: Partial<Wall> = {}): Wall => ({ id, start, end, thickness: T, height: 3, kind: 'exterior', ...extra })

/** A point of the ellipse at parameter `t` degrees. */
function onEllipse(c: Tuple, a: number, b: number, turn: number, t: number): Tuple {
  const phi = (turn * Math.PI) / 180
  const r = (t * Math.PI) / 180
  const x = a * Math.cos(r)
  const y = b * Math.sin(r)
  return [c[0] + x * Math.cos(phi) - y * Math.sin(phi), c[1] + x * Math.sin(phi) + y * Math.cos(phi)]
}

/** The ellipse's perimeter, by many small chords. */
function perimeter(a: number, b: number): number {
  let sum = 0
  const n = 200_000
  for (let i = 0; i < n; i++) {
    const t0 = (2 * Math.PI * i) / n
    const t1 = (2 * Math.PI * (i + 1)) / n
    sum += Math.hypot(a * (Math.cos(t1) - Math.cos(t0)), b * (Math.sin(t1) - Math.sin(t0)))
  }
  return sum
}

/** How far a point lies off the ellipse (axis-aligned at the origin), searched round it. */
function offEllipse(p: { x: number; y: number }, a: number, b: number): number {
  let best = Infinity
  let bestT = 0
  const n = 2000
  for (let i = 0; i < n; i++) {
    const t = (2 * Math.PI * i) / n
    const d = Math.hypot(p.x - a * Math.cos(t), p.y - b * Math.sin(t))
    if (d < best) [best, bestT] = [d, t]
  }
  let step = (2 * Math.PI) / n
  for (let k = 0; k < 40; k++) {
    for (const t of [bestT - step, bestT + step]) {
      const d = Math.hypot(p.x - a * Math.cos(t), p.y - b * Math.sin(t))
      if (d < best) [best, bestT] = [d, t]
    }
    step /= 2
  }
  return best
}

function ovalPlan(a: number, b: number, extra: Partial<Wall> = {}): FloorPlan {
  const start = onEllipse([0, 0], a, b, 0, 0)
  const walls = [wall('oval', start, start, { ellipse: { centre: [0, 0], radii: [a, b], from: 0, to: 360 }, ...extra })]
  return { version: '1', units: 'm', walls, rooms: [{ id: 'hall', name: 'Hall', boundary: ['oval'] }], openings: [] }
}

const piecesOf = (w: Wall): readonly CurvePiece[] => {
  const followed = followCurve(w)
  if (followed.fault !== null) throw new Error(followed.fault.code)
  return followed.pieces
}

describe('an ellipse wall', () => {
  it('is followed by tangent arcs that stand within a millimetre of the ellipse', () => {
    const plan = ovalPlan(5, 3)
    const pieces = piecesOf(plan.walls[0]!)
    expect(pieces.length).toBeGreaterThan(4)
    expect(pieces.length).toBeLessThan(80)
    let most = 0
    for (const piece of pieces) {
      for (let k = 0; k <= 10; k++) most = Math.max(most, offEllipse(pointOn(piece, (piece.length * k) / 10), 5, 3))
    }
    expect(most).toBeLessThanOrEqual(0.0011)
    // Each piece leaves where the last one arrived, in the same direction: no kink anywhere.
    for (let i = 0; i < pieces.length; i++) {
      const p = pieces[i]!
      const q = pieces[(i + 1) % pieces.length]!
      expect(Math.hypot(p.end.x - q.start.x, p.end.y - q.start.y)).toBeLessThan(1e-9)
      const out = direction(p, p.length)
      const into = direction(q, 0)
      expect(Math.abs(out.x * into.y - out.y * into.x)).toBeLessThan(1e-4)
    }
  })

  it('gives an oval room the ellipse\'s own area and its wall the ellipse\'s length', () => {
    const [a, b] = [5, 3]
    const plan = withPatterns(ovalPlan(a, b))
    expect(plan.walls.map((w) => w.id)[0]).toBe('oval.1')
    expect(plan.rooms[0]!.boundary).toEqual(plan.walls.map((w) => w.id))
    const P = perimeter(a, b)
    const length = plan.walls.reduce((sum, w) => sum + wallLength(w), 0)
    expect(Math.abs(length - P) / P).toBeLessThan(0.0005)
    // The room is measured to the inside face, half the thickness in from the axis.
    const d = T / 2
    const inside = Math.PI * a * b - P * d + Math.PI * d * d
    const area = buildFloorPlan(plan).rooms[0]!.area
    expect(Math.abs(area - inside) / inside).toBeLessThan(0.0005)
    expect(validatePlan(plan).issues.filter((i) => i.severity === 'error')).toEqual([])
  })

  it('is read from a plan file, turned and far from the origin, half of it closing a room with a straight wall', () => {
    const c: Tuple = [120.5, -40.25]
    const start = onEllipse(c, 6, 2.5, 30, 0)
    const end = onEllipse(c, 6, 2.5, 30, 180)
    const plan = parseFloorPlan({
      version: '1',
      units: 'm',
      walls: [
        { id: 'arcade', start, end, thickness: T, height: 3, ellipse: { centre: c, radii: [6, 2.5], turn: 30, from: 0, to: 180 } },
        { id: 'base', start: end, end: start, thickness: T, height: 3 },
      ],
      rooms: [{ id: 'apse', name: 'Apse', boundary: ['arcade', 'base'] }],
      openings: [],
    })
    expect(plan.walls[0]!.ellipse).toEqual({ centre: c, radii: [6, 2.5], turn: 30, from: 0, to: 180 })
    const read = withPatterns(plan)
    const area = buildFloorPlan(read).rooms[0]!.area
    // Half the ellipse, less the inside half-thickness along its curve and its base.
    const P = perimeter(6, 2.5) / 2
    const inside = (Math.PI * 6 * 2.5) / 2 - P * (T / 2) - 12 * (T / 2)
    expect(Math.abs(area - inside) / inside).toBeLessThan(0.002)
    expect(validatePlan(plan).issues.filter((i) => i.severity === 'error')).toEqual([])
  })

  it('lists its pieces the other way round in a room that goes round it from its end', () => {
    const start = onEllipse([0, 0], 4, 2, 0, 0)
    const end = onEllipse([0, 0], 4, 2, 0, 180)
    // The ellipse runs clockwise over the bottom half, from (4, 0) to (-4, 0); the room in it
    // goes along the lid from (4, 0) to (-4, 0) in two walls, then round the curve from its end.
    const plan: FloorPlan = {
      version: '1',
      units: 'm',
      walls: [wall('cup', start, end, { ellipse: { centre: [0, 0], radii: [4, 2], from: 0, to: -180 } }), wall('lidA', start, [0, 0]), wall('lidB', [0, 0], end)],
      rooms: [{ id: 'bowl', name: 'Bowl', boundary: ['lidA', 'lidB', 'cup'] }],
      openings: [],
    }
    const read = withPatterns(plan)
    const ids = read.walls.filter((w) => w.id.startsWith('cup.')).map((w) => w.id)
    expect(read.rooms[0]!.boundary).toEqual(['lidA', 'lidB', ...ids.reverse()])
    expect(buildFloorPlan(read).rooms[0]!.area).toBeGreaterThan(10)
  })

  it('carries an opening to the piece its offset falls in', () => {
    const plan = ovalPlan(5, 3)
    const withDoor: FloorPlan = { ...plan, openings: [{ id: 'door', wall: 'oval', type: 'door', offset: 9.2, width: 1, height: 2.1, sill: 0 }] }
    const read = expandFreeCurves(withDoor)
    const door = read.plan.openings[0]!
    const pieces = read.plan.walls
    const k = pieces.findIndex((w) => w.id === door.wall)
    const before = pieces.slice(0, k).reduce((sum, w) => sum + wallLength(w), 0)
    expect(before + door.offset).toBeCloseTo(9.2, 9)
    expect(door.offset).toBeLessThan(wallLength(pieces[k]!) + 1e-9)
    expect(validatePlan(withDoor).issues.filter((i) => i.severity === 'error')).toEqual([])
  })

  it('says where its ends should be when they are not where its angles put them', () => {
    const plan = ovalPlan(5, 3)
    const moved: FloorPlan = { ...plan, walls: [{ ...plan.walls[0]!, start: [5, 0.3], end: [5, 0.3] }] }
    const out = expandFreeCurves(moved)
    expect(out.issues.map((i) => i.code)).toEqual(['wall/curve-ends-apart'])
    expect(out.issues[0]!.message).toContain('(5.000, 0.000)')
    expect(out.plan.walls[0]!.ellipse).toBeUndefined()
    expect(out.plan.walls[0]!.id).toBe('oval')
  })

  it('says so when it bends tighter than half its thickness', () => {
    const out = expandFreeCurves(ovalPlan(5, 0.5, { thickness: 0.2 }))
    expect(out.issues.map((i) => i.code)).toEqual(['wall/curve-too-tight'])
  })

  it('shares a sloping top out along its pieces and keeps another tool\'s identity on the first', () => {
    const start = onEllipse([0, 0], 5, 3, 0, 0)
    const end = onEllipse([0, 0], 5, 3, 0, 90)
    const plan: FloorPlan = {
      version: '1',
      units: 'm',
      walls: [wall('w', start, end, { height: 2, heightEnd: 4, identity: { guid: '2O2Fr$t4X7Zf8NOew3FLOH' } as Wall['identity'], ellipse: { centre: [0, 0], radii: [5, 3], from: 0, to: 90 } })],
      rooms: [],
      openings: [],
    }
    const walls = expandFreeCurves(plan).plan.walls
    expect(walls[0]!.height).toBe(2)
    expect(walls.at(-1)!.heightEnd).toBeCloseTo(4, 9)
    for (let i = 1; i < walls.length; i++) expect(walls[i]!.height).toBeCloseTo(walls[i - 1]!.heightEnd!, 9)
    expect(walls.filter((w) => w.identity !== undefined).map((w) => w.id)).toEqual(['w.1'])
  })
})

describe('a smooth curve wall', () => {
  const blob: Tuple[] = [
    [6, 1],
    [7, 5],
    [4, 8],
    [0, 7],
    [-2, 3],
    [1, -1],
  ]

  it('passes through its points, closes on itself smooth all round and makes one room of a blob', () => {
    const plan: FloorPlan = {
      version: '1',
      units: 'm',
      walls: [wall('blob', [3, -1], [3, -1], { spline: { through: blob } })],
      rooms: [{ id: 'pod', name: 'Pod', boundary: ['blob'] }],
      openings: [],
    }
    const pieces = piecesOf(plan.walls[0]!)
    for (const p of blob) {
      const nearest = Math.min(...pieces.map((piece) => Math.hypot(piece.start.x - p[0], piece.start.y - p[1])))
      expect(nearest).toBeLessThan(1e-9)
    }
    for (let i = 0; i < pieces.length; i++) {
      const p = pieces[i]!
      const q = pieces[(i + 1) % pieces.length]!
      const out = direction(p, p.length)
      const into = direction(q, 0)
      expect(out.x * into.x + out.y * into.y).toBeGreaterThan(1 - 1e-6)
    }
    const read = withPatterns(plan)
    expect(read.rooms[0]!.boundary.length).toBe(pieces.length)
    const area = buildFloorPlan(read).rooms[0]!.area
    expect(area).toBeGreaterThan(40)
    expect(area).toBeLessThan(70)
    expect(validatePlan(plan).issues.filter((i) => i.severity === 'error')).toEqual([])
  })

  it('refuses two points in one place', () => {
    const w = wall('s', [0, 0], [4, 0], { spline: { through: [[2, 1], [2, 1]] } })
    expect(followCurve(w).fault?.code).toBe('wall/curve-not-drawn')
  })
})

describe('a polyline wall', () => {
  it('is its own pieces: a straight run, a half circle and another straight run', () => {
    const w = wall('p', [0, 0], [8, 0], { polyline: { through: [[3, 0], [5, 0]], bulges: [0, 1, 0] } })
    const pieces = piecesOf(w)
    expect(pieces.map((p) => p.centre === null)).toEqual([true, false, true])
    expect(pieces[1]!.radius).toBeCloseTo(1, 9)
    expect(pieces[1]!.centre!.x).toBeCloseTo(4, 9)
    // A bulge of 1 turns counter-clockwise from (3, 0) to (5, 0): round below its chord.
    expect(pointOn(pieces[1]!, pieces[1]!.length / 2).y).toBeCloseTo(-1, 9)
    const read = expandFreeCurves({ version: '1', units: 'm', walls: [w], rooms: [], openings: [] }).plan
    expect(read.walls.map((x) => [x.id, x.arc?.sweep])).toEqual([
      ['p.1', undefined],
      ['p.2', 180],
      ['p.3', undefined],
    ])
  })

  it('is refused by the plan file with the wrong count of bulges, two curves or a face', () => {
    const base = { version: '1', units: 'm', rooms: [], openings: [] }
    const bad = [
      { id: 'a', start: [0, 0], end: [4, 0], thickness: T, height: 3, polyline: { through: [[2, 0]], bulges: [0] } },
      { id: 'b', start: [0, 0], end: [4, 0], thickness: T, height: 3, arc: { centre: [2, 0], sweep: 180 }, spline: { through: [[2, 1]] } },
      { id: 'c', start: [0, 0], end: [4, 0], thickness: T, height: 3, face: 'left', spline: { through: [[2, 1]] } },
      { id: 'd', start: [0, 0], end: [4, 0], thickness: T, height: 3, ellipse: { centre: [2, 0], radii: [2, 1], from: 180, to: 180 } },
    ]
    for (const w of bad) expect(() => parseFloorPlan({ ...base, walls: [w] }), w.id).toThrow()
  })
})

describe('an oval hall in the drawings and the files', () => {
  it('is drawn and written in every format as its arcs, with the wall left out of none', () => {
    const plan = ovalPlan(5, 3)
    const read = withPatterns(plan)
    expect(buildFloorPlan(read).walls.length).toBe(read.walls.length)
    expect(buildScene(read).walls.length).toBeGreaterThan(0)
    for (const format of EXPORT_FORMATS) {
      const out = exportPlan(plan, format, { projectId: 'oval', projectName: 'Oval', now: new Date('2026-01-01T00:00:00Z') })
      expect(out.empty, format).toBe(false)
      expect(out.leftOut.filter((part) => part.id?.startsWith('oval') === true), format).toEqual([])
    }
  })
})

describe('a plan with none of these walls', () => {
  it('is given back as it is', () => {
    const plan: FloorPlan = { version: '1', units: 'm', walls: [wall('a', [0, 0], [4, 0])], rooms: [], openings: [] }
    expect(expandFreeCurves(plan).plan).toBe(plan)
    expect(withPatterns(plan)).toBe(plan)
  })
})

/** The unit direction a piece runs in, `s` metres along it. */
function direction(piece: CurvePiece, s: number): { x: number; y: number } {
  const e = 1e-5
  const a = pointOn(piece, Math.max(0, s - e))
  const b = pointOn(piece, Math.min(piece.length, s + e))
  const size = Math.hypot(b.x - a.x, b.y - a.y)
  return { x: (b.x - a.x) / size, y: (b.y - a.y) / size }
}
