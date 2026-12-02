/**
 * CMD-109: a narrow pier between openings and a head close to the floor above are listed, as worth
 * a look, with their figures.
 */
import { describe, expect, it } from 'vitest'
import { edit, flat, window_ } from '@ongrid/floorplan/test-support/plans'
import { inspectPlan } from '../..'

describe('openings that leave too little wall', () => {
  it('lists a narrow pier on the later opening, with the figures', () => {
    const plan = edit(flat(), (copy) => {
      copy.openings.push(window_('w_a', 'n2', 1, 1), window_('w_b', 'n2', 2.05, 1))
    })
    const line = inspectPlan(plan).lines.find((l) => l.code === 'opening/narrow-pier')!
    expect(line.kind).toBe('worth-a-look')
    expect(line.thing).toEqual({ kind: 'opening', id: 'w_b' })
    expect(line.found).toContain('50 mm')
    expect(line.needed).toContain('300 mm')
  })

  it('lists nothing for openings with a pier of the limit', () => {
    const plan = edit(flat(), (copy) => {
      copy.openings.push(window_('w_a', 'n2', 1, 1), window_('w_b', 'n2', 2.3, 1))
    })
    expect(inspectPlan(plan).lines.some((l) => l.code === 'opening/narrow-pier')).toBe(false)
  })
})
