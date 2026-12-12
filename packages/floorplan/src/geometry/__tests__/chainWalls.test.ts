/**
 * SHT-92: every solid wall a walls chain meets is marked at both its faces, however thin, so its
 * thickness is a figure of its own and the rooms either side read to its faces, as their sizes
 * are written. Only a dividing line, which has no thickness, is marked at its line.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { buildFloorPlan } from '../floorplan'
import { planForFloor } from '../floors'
import { outsideChains, type OutsideChain } from '../dimensions'
import type { FloorPlan } from '../plan'
import { exterior, room, wall } from '../../test-support/plans'
import { parseFloorPlan } from '../../types/floorplan'

/**
 * A row of rooms along x between outside walls 0.30 m thick, 5 m deep inside: `inside` the
 * rooms' widths, `between` the partitions' thicknesses (0 for a dividing line). The outside
 * faces start at x 0.
 */
function row(inside: readonly number[], between: readonly number[]): FloorPlan {
  const t = 0.3
  const length = t * 2 + inside.reduce((a, b) => a + b, 0) + between.reduce((a, b) => a + b, 0)
  const half = t / 2
  const top = t + 5 + half
  const walls = [
    exterior('s', [half, half], [length - half, half], { thickness: t }),
    exterior('e', [length - half, half], [length - half, top], { thickness: t }),
    exterior('n', [length - half, top], [half, top], { thickness: t }),
    exterior('w', [half, top], [half, half], { thickness: t })
  ]
  let x = t
  const sides = ['w']
  inside.forEach((width, i) => {
    x += width
    if (i === inside.length - 1) return
    const thick = between[i]!
    const at = Number((x + thick / 2).toFixed(6))
    walls.push(thick === 0 ? wall(`p${i + 1}`, [at, half], [at, top], { thickness: 0, height: 0, virtual: true }) : wall(`p${i + 1}`, [at, half], [at, top], { thickness: thick }))
    sides.push(`p${i + 1}`)
    x += thick
  })
  sides.push('e')
  const rooms = inside.map((_, i) => room(`r${i + 1}`, `Room ${i + 1}`, ['s', sides[i + 1]!, 'n', sides[i]!]))
  return parseFloorPlan({ version: '1', units: 'm', walls, rooms, openings: [] })
}

const chainOf = (plan: FloorPlan, side: OutsideChain['side']): OutsideChain => {
  const chain = outsideChains(buildFloorPlan(plan)).find((c) => c.side === side && c.kind === 'wall' && !c.jog)
  if (chain === undefined) throw new Error(`no walls chain ${side}`)
  return chain
}
const figures = (chain: OutsideChain): number[] => chain.parts.map((d) => Number(d.value.toFixed(3)))
const sum = (xs: readonly number[]): number => Number(xs.reduce((a, b) => a + b, 0).toFixed(3))

describe('a walls chain gives every solid wall its own figure (SHT-92)', () => {
  it('reads a cabin 11.20 m long as 0.30 + 4.40 + 0.10 + 3.00 + 0.10 + 3.00 + 0.30', () => {
    const chain = chainOf(row([4.4, 3, 3], [0.1, 0.1]), 'bottom')
    // Before, each 0.10 m partition was marked at its centre line: 0.30 4.45 3.10 3.05 0.30, so no
    // room read its own size.
    expect(figures(chain)).toEqual([0.3, 4.4, 0.1, 3, 0.1, 3, 0.3])
    expect(sum(figures(chain))).toBe(11.2)
    expect(chain.overall!.value).toBeCloseTo(11.2, 9)
    for (const part of chain.parts) expect(part.measuredTo, part.id).toEqual(['face', 'face'])
    // The walls it measures across, the end walls and the two partitions, each with its two faces.
    expect(chain.walls.map((w) => [w.walls, Number(w.lo.toFixed(3)) + 0, Number(w.hi.toFixed(3)) + 0])).toEqual([
      [['w'], 0, 0.3],
      [['p1'], 4.7, 4.8],
      [['p2'], 7.8, 7.9],
      [['e'], 10.9, 11.2]
    ])
  })

  it('reads 3.60 and 3.90 m rooms with a 0.12 m partition as 0.30 + 3.60 + 0.12 + 3.90 + 0.30 = 8.22, never 7.50 of rooms alone', () => {
    const chain = chainOf(row([3.6, 3.9], [0.12]), 'top')
    expect(figures(chain)).toEqual([0.3, 3.6, 0.12, 3.9, 0.3])
    expect(sum(figures(chain))).toBe(8.22)
    expect(chain.overall!.value).toBeCloseTo(8.22, 9)
  })

  it('marks a dividing line between a kitchen and a living room once, at its line', () => {
    const chain = chainOf(row([4, 5], [0]), 'bottom')
    expect(figures(chain)).toEqual([0.3, 4, 5, 0.3])
    expect(chain.parts.map((d) => d.measuredTo)).toEqual([
      ['face', 'face'],
      ['face', 'centre-line'],
      ['centre-line', 'face'],
      ['face', 'face']
    ])
    // It has no thickness, so it is no wall the chain measures across.
    expect(chain.walls.flatMap((w) => w.walls)).toEqual(['w', 'e'])
  })

  it('gives the sample house\'s ground floor two more figures on its south side, one for each partition meeting it', () => {
    const house = parseFloorPlan(JSON.parse(readFileSync(resolve(__dirname, '../../../../../docs/samples/house.json'), 'utf8')))
    const ground = buildFloorPlan(planForFloor(house, 'ground'))
    const south = outsideChains(ground).find((c) => c.side === 'bottom' && c.kind === 'wall' && !c.jog)!
    // Before: 0.30 4.25 1.40 2.05 0.30, five figures, the hall's two partitions at their centre lines.
    const before = 5
    // The solid partitions with an end on the south wall's inside face (y 0.15).
    const meeting = ground.walls.filter((w) => !w.virtual && w.exposure !== 'exterior' && w.centerline.some((p) => Math.abs(p.y) <= 0.15 + 1e-6))
    expect(meeting.map((w) => w.id).sort()).toEqual(['ground-w-hall-east', 'ground-w-hall-west'])
    expect(figures(south)).toEqual([0.3, 4.2, 0.1, 1.3, 0.1, 2, 0.3])
    expect(south.parts.length - before).toBe(meeting.length)
  })
})
