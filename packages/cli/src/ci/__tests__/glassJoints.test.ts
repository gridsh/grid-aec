import { describe, expect, it } from 'vitest'
import type { FloorPlan, Wall } from '@ongrid/floorplan/types/floorplan'
import { wallGlazed } from '@ongrid/floorplan/geometry'
import { ciPlan, compileRooms, type CiPlanResult } from '../../api'
import { surveyPlan } from '../../quantities/survey'
import { wallTakeoff } from '../../quantities/takeoff'

/**
 * QAR-26: glass that meets a solid wall on a mitre, or runs into it, warns; glass that stops
 * square at a solid wall's face, and glass meeting glass, give nothing. The figures are worked
 * out by hand from the walls' centre lines and thicknesses.
 */

function ci(plan: FloorPlan): CiPlanResult {
  const result = ciPlan(plan)
  if (!result.ok) throw new Error(`ciPlan refused: ${JSON.stringify(result)}`)
  return result
}

const glassJoints = (result: CiPlanResult): Readonly<Record<string, unknown>>[] => result.findings.filter((f) => f['code'] === 'wall/glass-joint')

const GLASS = { walls: [{ id: 'glass', name: 'Glass gable', glazed: true }] }

const solid = (id: string, start: [number, number], end: [number, number], thickness = 0.3): Wall => ({ id, start, end, thickness, height: 2.7, kind: 'exterior' })
const glazed = (id: string, start: [number, number], end: [number, number], thickness = 0.3): Wall => ({ ...solid(id, start, end, thickness), wallType: 'glass' })

/**
 * A cabin 6.60 × 13.00 outside, of 0.30 m walls on the centre lines x 0.15 to 6.45 and y 0.15 to
 * 12.85, its south gable from corner to corner on those lines; `glass` names the walls that are
 * glazed.
 */
function cabin(glass: readonly string[]): FloorPlan {
  const make = (id: string, start: [number, number], end: [number, number]): Wall => (glass.includes(id) ? glazed(id, start, end) : solid(id, start, end))
  return {
    version: '1',
    units: 'm',
    types: GLASS,
    walls: [make('south', [0.15, 0.15], [6.45, 0.15]), make('east', [6.45, 0.15], [6.45, 12.85]), make('north', [6.45, 12.85], [0.15, 12.85]), make('west', [0.15, 12.85], [0.15, 0.15])],
    rooms: [{ id: 'cabin', name: 'Cabin', boundary: ['south', 'east', 'north', 'west'] }],
    openings: [{ id: 'door', wall: 'north', type: 'door', offset: 2, width: 0.9, sill: 0, height: 2.1 }],
  }
}

describe('glass meets solid walls at a face or a post', () => {
  it('runs after every room reached from an entrance', () => {
    const checks = ci(cabin([])).checks
    expect(checks[checks.indexOf('every room reached from an entrance') + 1]).toBe('glass meets solid walls at a face or a post')
  })

  it('gives nothing where a glass gable meets both side walls at the corners of the centre lines, which Grid joins as square T joints', () => {
    // FIX-6: Grid joins glass and a solid wall at a corner square, never on a mitre: the side
    // walls run on to y = 0, their ends square, and the glass stops at their inside faces,
    // x = 0.30 and x = 6.30. Nothing overlaps.
    const result = ci(cabin(['south']))
    expect(glassJoints(result)).toEqual([])
    expect(result.pass).toBe(true)
  })

  it('warns where glass and a solid wall are the pair mitred at a joint of three walls', () => {
    // Three walls end at (3, 3), no two in line: the glass running west and the solid wall
    // running east-north-east are the two closest to a straight line, so the corner mitres them
    // and the third wall, running north, stops against them.
    const plan: FloorPlan = {
      version: '1',
      units: 'm',
      types: GLASS,
      walls: [glazed('glass', [0, 3], [3, 3]), solid('wall', [3, 3], [6, 4]), solid('stub', [3, 3], [3, 6])],
      rooms: [],
      openings: [],
    }
    const found = glassJoints(ci(plan))
    expect(found.map((f) => [f['where'], String(f['found']).replace(/W\d+[a-z]?/g, 'W')])).toEqual([[['glass', 'wall'], 'meets solid wall W "wall" on a mitre at (3.00, 3.00), on Floor "Ground floor"']])
    expect(String(found[0]!['fix'])).toContain('take glazed off the wall line')
    // A warning never fails.
    expect(ci(plan).pass).toBe(true)
  })

  it('reads a glazed wall line through compileRooms as glass, its type kept: no type/unknown, no glass joint', () => {
    const written = compileRooms('room cabin "Cabin" living 6 x 12.4 at 0.3,0.3\nwall cabin south glazed\n')
    if (!written.ok) throw new Error(`compileRooms refused: ${JSON.stringify(written)}`)
    const south = written.plan.walls.filter((w) => w.wallType !== undefined)
    expect(south.length).toBeGreaterThan(0)
    expect(south.every((w) => wallGlazed(written.plan, w))).toBe(true)
    expect(written.plan.types?.walls?.map((t) => t.id)).toEqual([south[0]!.wallType])
    expect(written.file['types']).toEqual(written.plan.types)
    const result = ci(written.file as FloorPlan)
    const codes = result.findings.map((f) => f['code'])
    expect(codes).not.toContain('type/unknown')
    expect(codes).not.toContain('wall/glass-joint')
  })

  it('gives nothing for the gable stopped square at the side walls\' inside faces, 6.00 m long from x 0.30 to 6.30', () => {
    // The side walls run on to the outside face line, y = 0, their ends square; the glass's ends
    // lie on their inside faces, 0.15 m off their centre lines, so no corner joins them.
    const plan: FloorPlan = {
      version: '1',
      units: 'm',
      types: GLASS,
      walls: [glazed('south', [0.3, 0.15], [6.3, 0.15]), solid('east', [6.45, 0], [6.45, 12.85]), solid('north', [6.45, 12.85], [0.15, 12.85]), solid('west', [0.15, 12.85], [0.15, 0])],
      rooms: [],
      openings: [],
    }
    expect(glassJoints(ci(plan))).toEqual([])
  })

  it('warns once, an overlap, for glass running 0.15 m past a solid wall\'s face into its thickness', () => {
    // A 0.40 m wall on x = 0.20 (faces x 0 and 0.40); the glass ends at x = 0.25, 0.15 m past the
    // face at 0.40 and 0.05 m short of the centre line, so the two are not joined and overlap.
    const plan: FloorPlan = {
      version: '1',
      units: 'm',
      types: GLASS,
      walls: [solid('wall', [0.2, -2], [0.2, 2], 0.4), glazed('glass', [0.25, 0.15], [5, 0.15], 0.1)],
      rooms: [],
      openings: [],
    }
    const found = glassJoints(ci(plan))
    expect(found.map((f) => [f['where'], f['found'], f['fits']])).toEqual([
      [['glass', 'wall'], 'runs 0.15 m into solid wall W02a "wall", an overlap at (0.25, 0.15), on Floor "Ground floor"', 'the glass ending at (0.40, 0.15), at the face of wall W02a "wall", which ends square'],
    ])
    expect(found[0]!['line']).toBe('warn wall/glass-joint Glass wall W01 "glass": runs 0.15 m into solid wall W02a "wall", an overlap at (0.25, 0.15), on Floor "Ground floor"; the glass ending at (0.40, 0.15), at the face of wall W02a "wall", which ends square')
  })

  it('warns where a solid wall runs 0.10 m into the glass', () => {
    // The gable's faces are y 0 and 0.30; a 0.10 m partition ends at y = 0.20, 0.10 m into it and
    // 0.05 m off its centre line.
    const plan = { ...cabin(['south']), walls: [...cabin(['south']).walls, { ...solid('part', [3, 5], [3, 0.2], 0.1), kind: 'interior' as const }] }
    const found = glassJoints(ci(plan)).filter((f) => (f['where'] as string[]).includes('part'))
    expect(found.map((f) => [f['where'], f['found'], f['fits']])).toEqual([
      [['south', 'part'], 'solid wall W05 "part" runs 0.10 m into it, an overlap at (3.00, 0.20), on Floor "Ground floor"', 'wall W05 "part" ending square at (3.00, 0.30), at the face of the glass'],
    ])
  })

  it('warns where glass crosses a solid wall, by the 0.30 m of glass inside it', () => {
    const plan: FloorPlan = {
      version: '1',
      units: 'm',
      types: GLASS,
      walls: [solid('wall', [2, -2], [2, 2]), glazed('glass', [0, 0], [4, 0], 0.1)],
      rooms: [],
      openings: [],
    }
    const found = glassJoints(ci(plan))
    expect(found.map((f) => [f['where'], String(f['found']).replace(/W\d+[a-z]?/g, 'W')])).toEqual([[['glass', 'wall'], 'runs 0.30 m into solid wall W "wall", an overlap at (2.00, 0.00), on Floor "Ground floor"']])
    expect(found[0]!['fits']).toBe('the solid wall ending square at the glass, and the glass starting at its face or at a post')
  })

  it('gives nothing for glass that ends on a solid wall\'s centre line, which the drawing stops at its face', () => {
    const plan = { ...cabin(['south']), walls: [...cabin(['south']).walls, { ...glazed('screen', [3, 5], [3, 0.15], 0.1), kind: 'interior' as const }] }
    expect(glassJoints(ci(plan)).filter((f) => (f['where'] as string[]).includes('screen'))).toEqual([])
    const onSolid = { ...cabin([]), walls: [...cabin([]).walls, { ...glazed('screen', [3, 5], [3, 0.15], 0.1), kind: 'interior' as const }] }
    expect(glassJoints(ci(onSolid))).toEqual([])
  })

  it('gives nothing for glass meeting glass at a corner, or two solid walls mitred', () => {
    expect(glassJoints(ci(cabin(['south', 'east', 'north', 'west'])))).toEqual([])
    expect(glassJoints(ci(cabin([])))).toEqual([])
    // The south-east corner is glass on glass, mitred; the south-west and north-east corners are
    // glass on solid, joined square (FIX-6): nothing warns.
    expect(glassJoints(ci(cabin(['south', 'east'])))).toEqual([])
  })
})

describe('the take-off by wall counts the end face of a solid wall carried past glass', () => {
  const outside = (plan: FloorPlan): { length: number; gross: number; net: number } => {
    const faces = wallTakeoff(surveyPlan(plan)).segments.flatMap((segment) => segment.faces).filter((face) => face.outside)
    return { length: faces.reduce((sum, f) => sum + f.length, 0), gross: faces.reduce((sum, f) => sum + f.gross, 0), net: faces.reduce((sum, f) => sum + f.net, 0) }
  }

  it('gives the outline 6.60 + 13.00 + 6.60 + 13.00 = 39.20 m of outside face, 2.70 m high, on the glass cabin', () => {
    // South glass 6.00 m (x 0.30 to 6.30) + two side walls 13.00 m each (their square ends reach y = 0
    // and 13.00, each 0.30 m of end face on the gable) + north 6.60 m = 38.60 m + 2 x 0.30 m.
    const got = outside(cabin(['south']))
    expect(got.length).toBeCloseTo(39.2, 9)
    expect(got.gross).toBeCloseTo(39.2 * 2.7, 9)
    // The door, 0.90 x 2.10 m, comes off the north wall's outside face as before.
    expect(got.net).toBeCloseTo(39.2 * 2.7 - 0.9 * 2.1, 9)
  })

  it('leaves a cabin with no glass as it was: 6.60 + 13.00 + 6.60 + 13.00 m of outside face', () => {
    expect(outside(cabin([])).length).toBeCloseTo(39.2, 9)
  })
})
