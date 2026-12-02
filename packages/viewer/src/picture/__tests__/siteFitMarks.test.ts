/**
 * ARE-131: a test fit's dimensions on the site plan: each drawn as a line with its ticks and the
 * length the core measured written at its middle; none drawn when none is given.
 */
import { describe, expect, it } from 'vitest'
import { sitePlanFixture } from '@ongrid/floorplan/test-support/sitePlan'
import { pictureToSvg } from '../index'
import { sitePlanPicture } from '../sitePlan'

describe('the dimensions of a test fit on the site plan (ARE-131)', () => {
  it('draws each with its length, and none unless given', () => {
    const plan = sitePlanFixture()
    expect(pictureToSvg(sitePlanPicture(plan))).not.toContain('site-fit-dimension')
    const svg = pictureToSvg(sitePlanPicture(plan, { dimensions: [{ from: { x: 0, y: 0 }, to: { x: 0, y: 2.5 } }, { from: { x: 1, y: 1 }, to: { x: 4, y: 5 } }] }))
    expect(svg.match(/data-part="site-fit-dimension"/g)).toHaveLength(2)
    expect(svg).toContain('data-metres="2.5"')
    expect(svg).toContain('>2.50 m<')
    expect(svg).toContain('>5.00 m<')
  })
})
