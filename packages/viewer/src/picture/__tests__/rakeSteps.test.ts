import { describe, expect, it } from 'vitest'
import { lectureHall, unraked } from '@ongrid/floorplan/test-support/plans'
import { planToSvg } from '../planSvg'
import { LIGHT_LOOK } from '../look'

/** LVL-43: the 2D picture draws the front edge of each row of a raked floor that steps up, as a step. */
const parts = (svg: string, part: string): string[] =>
  [...svg.matchAll(new RegExp(`<[a-z]+ [^>]*data-part="${part}"[^>]*>`, 'g'))].map((m) => m[0])

describe('a raked floor in the 2D picture', () => {
  it('draws a line across the room at the front of each row above the first, in the wall ink', () => {
    const edges = parts(planToSvg(lectureHall()), 'rake-step')
    expect(edges.map((edge) => /data-row="(\d+)"/.exec(edge)?.[1])).toEqual(['2', '3', '4', '5', '6', '7', '8'])
    for (const edge of edges) expect(edge).toContain(`stroke="${LIGHT_LOOK.wall}"`)
  })

  it('draws none for a room without a rake', () => {
    const plan = lectureHall()
    const room = unraked(plan.rooms[0]!)
    expect(parts(planToSvg({ ...plan, rooms: [room] }), 'rake-step')).toEqual([])
  })
})
