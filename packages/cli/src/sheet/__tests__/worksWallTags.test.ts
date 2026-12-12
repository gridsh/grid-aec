import { describe, expect, it } from 'vitest'
import { validatePlan } from '@ongrid/floorplan/geometry'
import { bedroomRenovation } from '@ongrid/floorplan/test-support/phases'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { planToSvg } from '@ongrid/viewer/src/picture/planSvg'
import type { LoadedPlan } from '../../command/plan'
import { planPictureOptions, sheetPages, type SheetPage } from '../pages'
import { worksPlanOf } from '../worksSheet'

/**
 * SHT-91: the works sheet's existing, demolition and proposed plans of a flat whose back room is
 * made into a bedroom (`bedroomRenovation`) print each wall's tag the same on all three: the wall
 * `b` kept between the bedroom and the bathroom is W05 on each, the partition `p` taken down X01,
 * the new storage wall W06, which no wall of the existing plan holds.
 */
const DATE = new Date('2026-12-12T12:00:00Z')

function loaded(plan: FloorPlan): LoadedPlan {
  return { file: 'plan.json', plan, ...validatePlan(plan) }
}

/** Each wall's tags as the picture prints them, by the wall. */
function printedTags(svg: string): Map<string, string[]> {
  const out = new Map<string, string[]>()
  for (const found of svg.matchAll(/data-part="wall-tag" data-tag="([^"]+)" data-wall="([^"]+)"/g)) out.set(found[2]!, [...(out.get(found[2]!) ?? []), found[1]!])
  return out
}

/** A works page's plan drawn as the sheet draws it. */
function drawn(plan: FloorPlan, page: SheetPage, read: (shown: FloorPlan) => FloorPlan = (shown) => shown): Map<string, string[]> {
  if (page.picture?.kind !== 'plan') throw new Error('not a plan page')
  const { options } = planPictureOptions(page.picture)
  return printedTags(planToSvg(read(worksPlanOf(plan, page.picture)), { ...options, show: { title: false, key: false } }))
}

describe('the works sheet\'s plans keep each wall\'s tag (SHT-91)', () => {
  const plan = bedroomRenovation()
  const pages = sheetPages(loaded(plan), null, 'works', { name: 'renovation', date: DATE, language: 'en' }).pages.filter((page) => page.picture?.kind === 'plan')
  const [existing, demolition, proposed] = pages

  it('prints the kept wall b W05 on the existing, demolition and proposed plans, the removed p X01, the new store W06', () => {
    expect(pages.map((page) => (page.picture?.kind === 'plan' ? page.picture.works?.state : null))).toEqual(['existing', 'demolition', 'proposed'])
    const [before, gone, after] = [existing!, demolition!, proposed!].map((page) => drawn(plan, page))
    expect(before!.get('b')).toEqual(['W05'])
    expect(gone!.get('b')).toEqual(['W05'])
    expect(after!.get('b')).toEqual(['W05'])
    expect(before!.get('p')).toEqual(['X01'])
    expect(gone!.get('p')).toEqual(['X01'])
    expect(after!.get('store')).toEqual(['W06'])
    expect([...before!.values()].flat()).not.toContain('W06')
  })

  it('printed b W06a and W06b on the existing plan before, when it was numbered as a plan of its own', () => {
    // The existing plan read off its plan file again: the numbering of the building before the work alone.
    const own = (shown: FloorPlan): FloorPlan => parseFloorPlan(JSON.parse(JSON.stringify(shown)))
    expect(drawn(plan, existing!, own).get('b')).toEqual(['W06a', 'W06b'])
    expect(drawn(plan, proposed!, own).get('b')).toEqual(['W05'])
  })

  it('prints the same bytes twice running', () => {
    const once = planToSvg(worksPlanOf(plan, existing!.picture), planPictureOptions(existing!.picture as Extract<SheetPage['picture'], { kind: 'plan' }>).options)
    const again = planToSvg(worksPlanOf(bedroomRenovation(), existing!.picture), planPictureOptions(existing!.picture as Extract<SheetPage['picture'], { kind: 'plan' }>).options)
    expect(again).toBe(once)
  })
})
