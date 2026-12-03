/**
 * SHT-40: an elevation and a section of a plan with phases are worked out in either state of the
 * building: after the work by default, or before it, the parts to be demolished standing.
 */
import { describe, expect, it } from 'vitest'
import { refurbishment } from '../../test-support/phases'
import { planFacade } from '../facade'
import { planSection, type SectionLine } from '../section'
import { planStandingIn } from '../phases'

const withSouthWall = (phase: 'new' | 'demolished') => {
  const plan = refurbishment()
  plan.walls.find((w) => w.id === 'ws')!.phase = phase
  return plan
}

describe('the states of an elevation and a section', () => {
  it('sees a wall to be demolished before the work and not after it', () => {
    const plan = withSouthWall('demolished')
    expect(planFacade(plan, 'south', 'before').walls).toContain('ws')
    expect(planFacade(plan, 'south').walls).not.toContain('ws')
    expect(planFacade(plan, 'south', 'after').walls).not.toContain('ws')
  })

  it('sees the openings of each state on the wall that stays', () => {
    const plan = refurbishment()
    expect(planFacade(plan, 'south', 'before').openings).toContain('win-south-old')
    expect(planFacade(plan, 'south', 'before').openings).not.toContain('win-living')
    expect(planFacade(plan, 'south').openings).toContain('win-living')
    expect(planFacade(plan, 'south').openings).not.toContain('win-south-old')
  })

  it('cuts the wall to be demolished before the work and the new wall after it', () => {
    const line: SectionLine = { from: { x: -1, y: 3.6 }, to: { x: 11, y: 0.9 }, toward: 'left' }
    const cut = (state?: 'before' | 'after') => planSection(refurbishment(), line, state).parts.filter((p) => p.kind === 'wall').map((p) => p.id)
    expect(cut('before')).toContain('wk')
    expect(cut('before')).not.toContain('wst')
    expect(cut()).toContain('wst')
    expect(cut()).not.toContain('wk')
  })

  it('reads the building as it stands, a plan of that state alone with no phase or base', () => {
    const before = planStandingIn(refurbishment(), 'before')
    expect(before.walls.map((w) => w.id)).toContain('wk')
    expect(before.walls.map((w) => w.id)).not.toContain('wst')
    expect([...before.walls, ...before.openings, ...before.rooms].some((part) => part.phase !== undefined)).toBe(false)
  })
})
