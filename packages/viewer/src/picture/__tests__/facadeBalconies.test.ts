/**
 * SHT-37: a balcony's railing drawn on a facade as a balustrade: its face unfilled, its glass faint
 * over the door behind it, its base, posts and handrail; a solid parapet still filled.
 */
import { describe, expect, it } from 'vitest'
import { compileRoomsText } from '@ongrid/floorplan/rooms'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { facadeToSvg } from '../facade'

/** Two floors; on the first a balcony out south of the living room behind its edge, a 2.4 m sliding door onto it. */
function flat(edge: string): FloorPlan {
  const result = compileRoomsText(
    [
      'walls outside 0.3 inside 0.1 height 2.7',
      'floor g "Ground" level 0',
      'room a "Living" living 6 x 5 at 0,0',
      'floor f1 "First" level 1',
      'room c "Living" living 6 x 5 at 0,0',
      `room bal "Balcony" - 4 x 1.5 south of c outdoor balcony ${edge}`,
      'door s1 between c and bal, centred, 2.4 wide, height 2.4 sliding',
    ].join('\n')
  )
  expect(result.problems).toEqual([])
  return parseFloorPlan(result.plan)
}

/** The group of the face of the wall the balcony's front is, by its id. */
function frontFace(svg: string, plan: FloorPlan): string {
  const front = plan.walls.find((w) => w.floor === 'f1' && w.start[1] === w.end[1] && w.start[1] < -1)!
  const start = svg.indexOf(`data-wall="${front.id}"`)
  expect(start).toBeGreaterThan(-1)
  const next = svg.indexOf('data-part="facade-face"', start)
  return svg.slice(start, next === -1 ? undefined : next)
}

describe('a balustrade on a facade (SHT-37)', () => {
  it('draws a railing as glass seen through, with its base, posts and handrail, and the door behind it', () => {
    const plan = flat('edge railing 1.1')
    const svg = facadeToSvg(plan, { side: 'south' })
    const face = frontFace(svg, plan)
    expect(face).toContain('fill="none"')
    expect(face).toContain('data-part="facade-balustrade-glass"')
    expect(face).toContain('fill-opacity="0.35"')
    expect(face).toContain('data-part="facade-balustrade-base"')
    expect(face.match(/data-part="facade-balustrade-post"/g)).toHaveLength(4)
    expect(face).toContain('data-part="facade-balustrade-rail"')
    // The sliding door behind the balcony is drawn, before the balustrade over it.
    const door = svg.indexOf('data-id="s1"')
    expect(door).toBeGreaterThan(-1)
    expect(door).toBeLessThan(svg.indexOf('data-part="facade-balustrade"'))
  })

  it('keeps a solid parapet round a balcony filled, with no balustrade', () => {
    const svg = facadeToSvg(flat('edge wall 1.1'), { side: 'south' })
    expect(svg).not.toContain('facade-balustrade')
  })
})
