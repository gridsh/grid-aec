/**
 * WRT-113: a room that wraps a curved neighbour (`wraps <room> depth <d>`), and a polygon edge
 * that follows a room (`follows <room>`): the band shares the neighbour's curved walls, a sector
 * or the rooms already written leave it one piece, and the refusals.
 */
import { describe, expect, it } from 'vitest'
import { compileRoomsText } from '../compile'
import { followEdge, offsetOutline, wrapShape } from '../wraps'
import { circleShape, ovalShape } from '../curves'

function written(text: string): ReturnType<typeof compileRoomsText> {
  const result = compileRoomsText(text)
  expect(result.problems).toEqual([])
  return result
}

/** The walls two rooms of the plan share, by id. */
function shared(result: ReturnType<typeof compileRoomsText>, a: string, b: string): Array<{ id: string; arc?: unknown }> {
  const rooms = result.plan!.rooms
  const one = rooms.find((r) => r.id === a)!
  const two = rooms.find((r) => r.id === b)!
  return result.plan!.walls.filter((w) => one.boundary.includes(w.id) && two.boundary.includes(w.id)) as Array<{ id: string; arc?: unknown }>
}

describe('a room that wraps a curved neighbour', () => {
  it('rings an oval hall with a foyer 12 m deep, cut open by the stage written behind the hall, sharing curved walls', () => {
    const result = written([
      'room t6s "Hall" - oval 40 x 30 at 0,0',
      'room stage "Stage" - polygon -8,15.1 8,15.1 8,40 -8,40',
      'room foyer "Foyer" - wraps t6s depth 12',
    ].join('\n'))
    const foyer = result.rooms.find((r) => r.id === 'foyer')!
    expect(foyer).toBeDefined()
    const walls = shared(result, 't6s', 'foyer')
    expect(walls.length).toBeGreaterThan(0)
    expect(walls.some((w) => w.arc !== undefined)).toBe(true)
    expect(shared(result, 'stage', 'foyer').length).toBeGreaterThan(0)
    // About the band's area: the oval 12.1 m out less the oval 0.1 m out, less the stage's cut.
    expect(foyer.area).toBeGreaterThan(1500)
    expect(foyer.area).toBeLessThan(2100)
  })

  it('keeps a sector of a band round a round room, its area the true band\'s', () => {
    const result = written([
      'room drum "Drum" - circle 20 at 0,0',
      'room foyer "Foyer" - wraps drum depth 5 from 180 sweep 180',
    ].join('\n'))
    const foyer = result.rooms.find((r) => r.id === 'foyer')!
    const exact = (Math.PI / 2) * (15.1 ** 2 - 10.1 ** 2)
    expect(foyer.area).toBeCloseTo(exact, 0)
    expect(shared(result, 'drum', 'foyer').some((w) => w.arc !== undefined)).toBe(true)
  })

  it('refuses a ring wholly round its neighbour, a room with no outline and a wrap in a unit', () => {
    const ring = compileRoomsText(['room drum "Drum" - circle 20 at 0,0', 'room foyer "Foyer" - wraps drum depth 5'].join('\n'))
    expect(ring.problems.map((p) => p.message).join('\n')).toContain('would ring \'drum\' wholly round')
    const unknown = compileRoomsText(['room drum "Drum" - circle 20 at 0,0', 'room foyer "Foyer" - wraps nothing depth 5 from 0 sweep 90'].join('\n'))
    expect(unknown.problems.length).toBeGreaterThan(0)
    const form = compileRoomsText(['room drum "Drum" - circle 20 at 0,0', 'room foyer "Foyer" - wraps drum 5'].join('\n'))
    expect(form.problems.map((p) => p.message).join('\n')).toContain("write 'wraps <room> depth <m>'")
  })
})

describe('a polygon edge that follows a room', () => {
  it('runs the edge round a round room one wall off it, the wall between them curved', () => {
    const r = 5.1
    const a = (deg: number): string => `${(r * Math.cos((deg * Math.PI) / 180)).toFixed(5)},${(r * Math.sin((deg * Math.PI) / 180)).toFixed(5)}`
    const result = written([
      'room drum "Drum" - circle 10 at 0,0',
      `room side "Side" - polygon ${a(-60)} 9,-6 9,6 ${a(60)} follows drum`,
    ].join('\n'))
    const walls = shared(result, 'drum', 'side')
    expect(walls.some((w) => w.arc !== undefined)).toBe(true)
    // The side's area: the quadrilateral less the circle's segment it wraps.
    const side = result.rooms.find((x) => x.id === 'side')!
    const chordX = r * Math.cos(Math.PI / 3)
    const quad = ((9 - chordX) * (12 + 2 * r * Math.sin(Math.PI / 3))) / 2
    const segment = (r * r / 2) * ((2 * Math.PI) / 3 - Math.sin((2 * Math.PI) / 3))
    expect(side.area).toBeCloseTo(quad - segment, 0)
  })

  it('refuses follows with no point before it', () => {
    const result = compileRoomsText(['room drum "Drum" - circle 10 at 0,0', 'room side "Side" - polygon follows drum 9,-6 9,6'].join('\n'))
    expect(result.problems.map((p) => p.message).join('\n')).toContain("'follows <room>' stands between two points")
  })
})

describe('the outlines moved out', () => {
  it('moves a circle out along its radius, a square out with mitred corners', () => {
    const circle = circleShape([0, 0], 10)
    const moved = offsetOutline(circle, 1)
    for (const p of moved.poly) expect(Math.hypot(p[0], p[1])).toBeCloseTo(6, 9)
    expect(moved.curves).toEqual([{ c: [0, 0], r: 6 }])
    const square = offsetOutline({ poly: [[0, 0], [2, 0], [2, 2], [0, 2]] }, 0.5)
    expect(square.poly).toEqual([[-0.5, -0.5], [2.5, -0.5], [2.5, 2.5], [-0.5, 2.5]])
  })

  it('moves an oval out onto each of its circles, the stations kept', () => {
    const oval = ovalShape([0, 0], 40, 30)
    const moved = offsetOutline(oval, 0.1)
    expect(moved.poly.length).toBe(oval.poly.length)
    expect(moved.curves.length).toBe(oval.curves.length)
    const band = wrapShape(oval, 0.1, 12, { from: Math.PI, sweep: Math.PI }, [])
    expect('poly' in band).toBe(true)
    const edge = followEdge(circleShape([0, 0], 10), 0.1, [5.1, -3], [5.1, 3])
    expect(edge.points.every((p) => Math.abs(Math.hypot(p[0], p[1]) - 5.1) < 1e-6)).toBe(true)
  })
})
