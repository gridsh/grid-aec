/**
 * VEW-117: a plan picture of a building with more than one floor titles its floor with the floor's
 * finished floor level, and marks the ground at an outside door that states it.
 */
import { describe, expect, it } from 'vitest'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { edit, flat, stairHouse } from '@ongrid/floorplan/test-support/plans'
import { pictureToSvg, planPicture } from '../planSvg'

const tagsOf = (svg: string, part: string): string[] => [...svg.matchAll(new RegExp(`<[a-z]+ [^>]*data-part="${part}"[^>]*>`, 'g'))].map((m) => m[0])

describe('VEW-117 each floor titled with its level', () => {
  it('gives the floor level after the floor name in the title of a plan of two floors', () => {
    const plan = stairHouse()
    expect(pictureToSvg(planPicture(plan, { floor: 'ground' }))).toContain('floor level ±0.000')
    expect(pictureToSvg(planPicture(plan, { floor: 'first' }))).toMatch(/floor level \+\d/)
  })

  it('leaves the title of a plan of one floor as it was', () => {
    expect(pictureToSvg(planPicture(flat()))).not.toContain('floor level')
  })

  it('marks the ground at an outside door that states it, and nowhere else', () => {
    const plan: FloorPlan = edit(stairHouse(), (copy) => {
      copy.openings.find((o) => o.id === 'front')!.ontoGround = -0.3
    })
    const svg = pictureToSvg(planPicture(plan, { floor: 'ground' }))
    expect(tagsOf(svg, 'door-level-mark').map((tag) => /data-id="([^"]+)"/.exec(tag)![1])).toEqual(['front'])
    expect(svg).toContain('−0.300 Ground')
    expect(tagsOf(pictureToSvg(planPicture(stairHouse(), { floor: 'ground' })), 'door-level-mark')).toEqual([])
  })

  it('leaves the marks off when the picture says so', () => {
    const plan = edit(stairHouse(), (copy) => {
      copy.openings.find((o) => o.id === 'front')!.ontoGround = -0.3
    })
    expect(tagsOf(pictureToSvg(planPicture(plan, { floor: 'ground', marks: { doorLevels: false } })), 'door-level-mark')).toEqual([])
  })
})
