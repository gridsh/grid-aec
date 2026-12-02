/**
 * WRT-114: a polygon room's corners rounded (`corners round <r>`): each corner an arc tangent to
 * its two sides, its walls true curved walls, its area the polygon's less what the arcs cut off,
 * and a radius too large for a side refused with the largest that fits.
 */
import { describe, expect, it } from 'vitest'
import { compileRoomsText } from '../compile'
import { roundedCorners } from '../corners'
import { curvedArea } from '../curves'

function written(text: string): ReturnType<typeof compileRoomsText> {
  const result = compileRoomsText(text)
  expect(result.problems).toEqual([])
  return result
}

const messages = (result: ReturnType<typeof compileRoomsText>): string => result.problems.map((p) => p.message).join('\n')

describe('rounded corners', () => {
  it('rounds a rectangle: four arcs, each tangent to its sides, its area less (4 - π) r²', () => {
    const done = roundedCorners([[0, 0], [20, 0], [20, 12], [0, 12]], 4)
    expect('shape' in done).toBe(true)
    const { shape } = done as Extract<typeof done, { shape: unknown }>
    expect(shape.curves).toHaveLength(4)
    expect(shape.curves[0]!.r).toBeCloseTo(4, 9)
    expect(shape.curves.map((c) => c.c)).toEqual(expect.arrayContaining([[16, 4], [16, 8], [4, 8], [4, 4]].map(([x, y]) => [expect.closeTo(x!, 9), expect.closeTo(y!, 9)])))
    // The straight stretches start where each arc ends.
    expect(shape.poly.some((p) => Math.abs(p[0] - 4) < 1e-9 && Math.abs(p[1]) < 1e-9)).toBe(true)
    expect(shape.poly.some((p) => Math.abs(p[0] - 16) < 1e-9 && Math.abs(p[1]) < 1e-9)).toBe(true)
    expect(curvedArea(shape.poly, shape.curves)).toBeCloseTo(240 - (4 - Math.PI) * 16, 6)
  })

  it('rounds an L, its inside corner bowing into the room', () => {
    const done = roundedCorners([[0, 0], [10, 0], [10, 4], [4, 4], [4, 10], [0, 10]], 1)
    const { shape } = done as Extract<typeof done, { shape: unknown }>
    expect(shape.curves).toHaveLength(6)
    // The inside corner at 4,4 is rounded about 5,5, outside the room's L.
    expect(shape.curves.some((c) => Math.abs(c.c[0] - 5) < 1e-9 && Math.abs(c.c[1] - 5) < 1e-9)).toBe(true)
    // Five corners each take (4 - π) r² / 4 off; the inside one adds as much back.
    expect(curvedArea(shape.poly, shape.curves)).toBeCloseTo(64 - (4 - Math.PI), 6)
  })

  it('refuses a radius too large for a side, with the largest that fits', () => {
    const done = roundedCorners([[0, 0], [20, 0], [20, 6], [0, 6]], 4)
    expect('tooLarge' in done).toBe(true)
    const { tooLarge } = done as Extract<typeof done, { tooLarge: unknown }>
    expect(tooLarge.length).toBeCloseTo(6, 9)
    expect(tooLarge.takes).toBeCloseTo(8, 9)
    expect(tooLarge.most).toBeCloseTo(3, 9)
  })

  it('writes a room with rounded corners as curved walls, its area the true one', () => {
    const result = written('room atrium "Atrium" - polygon 0,0 20,0 20,12 0,12 corners round 4')
    const atrium = result.rooms.find((r) => r.id === 'atrium')!
    expect(atrium.area).toBeCloseTo(240 - (4 - Math.PI) * 16, 1)
    const curved = result.plan!.walls.filter((w) => (w as { arc?: unknown }).arc !== undefined)
    expect(curved).toHaveLength(4)
    for (const wall of curved) expect(Math.abs((wall as { arc: { sweep: number } }).arc.sweep)).toBeCloseTo(90, 0)
  })

  it('puts a room beside a rounded room along its straight stretch, sharing its wall', () => {
    const result = written([
      'room atrium "Atrium" - polygon 0,0 20,0 20,12 0,12 corners round 3',
      'room shop "Shop" retail 6 x 6 east of atrium align centre',
    ].join('\n'))
    const atrium = result.plan!.rooms.find((r) => r.id === 'atrium')!
    const shop = result.plan!.rooms.find((r) => r.id === 'shop')!
    expect(shop.boundary.some((id) => atrium.boundary.includes(id))).toBe(true)
  })

  it('refuses rounded corners on a room that is not a polygon, a radius that does not fit, and a form it cannot read', () => {
    expect(messages(compileRoomsText('room a "A" - 6 x 4 at 0,0 corners round 1'))).toContain("rounds its corners ('corners round'), which a polygon room does")
    expect(messages(compileRoomsText('room a "A" - polygon 0,0 20,0 20,6 0,6 corners round 4'))).toContain('The largest radius every side holds is 3 m')
    expect(messages(compileRoomsText('room a "A" - polygon 0,0 20,0 20,6 0,6 corners 4'))).toContain("write 'corners round <m>'")
  })
})
