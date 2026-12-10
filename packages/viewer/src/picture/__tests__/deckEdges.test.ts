/**
 * SHT-71: a raised deck's edges on the plan are a platform's: solid, never the dashed line between
 * two rooms nor the thin line of a railing.
 */
import { describe, expect, it } from 'vitest'
import { compileRoomsText } from '@ongrid/floorplan/rooms'
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import { planToSvg } from '../planSvg'

/** A house with a 4.00 x 3.00 m deck 0.45 m up off its south wall, and the garden beyond it at the ground. */
const written = compileRoomsText([
  'walls outside 0.3 inside 0.1 height 2.7',
  'room l "Living" living 8 x 5 at 0,0',
  'room d "Deck" - 4 x 3 south of l floor 0.45 outdoor terrace',
  'room g "Garden" - 4 x 4 south of d outdoor garden',
].join('\n'))

const paths = (svg: string): string[] => [...svg.matchAll(/<path [^>]+>/g)].map(([tag]) => tag)
const attr = (tag: string, name: string): string | undefined => tag.match(new RegExp(` ${name}="([^"]*)"`))?.[1]

/** The length of a path of straight lines, `M x,y L x,y ...`. */
function run(d: string): number {
  const points = [...d.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map(([, x, y]) => [Number(x), Number(y)] as const)
  return points.slice(1).reduce((sum, [x, y], i) => sum + Math.hypot(x - points[i]![0], y - points[i]![1]), 0)
}

describe('a raised deck on the plan (SHT-71)', () => {
  it.each(['working', 'technical'] as const)('draws its 10.00 m of edges solid in the %s look', (look) => {
    const svg = planToSvg(parseFloorPlan(written.plan), { look })
    const deck = paths(svg).filter((tag) => attr(tag, 'data-part') === 'deck-edge')
    expect(deck.length).toBeGreaterThan(0)
    for (const tag of deck) {
      expect(attr(tag, 'stroke-dasharray')).toBeUndefined()
      expect(attr(tag, 'fill')).toBe('none')
    }
    expect(deck.reduce((sum, tag) => sum + run(attr(tag, 'd')!), 0)).toBeCloseTo(10, 6)
    // The edge between the deck and the garden is no dashed dividing line.
    const between = paths(svg).filter((tag) => attr(tag, 'data-id') === 'open-d-g')
    expect(between.map((tag) => attr(tag, 'data-part'))).toEqual(['deck-edge'])
    expect(paths(svg).some((tag) => attr(tag, 'data-part') === 'railing')).toBe(false)
  })
})
