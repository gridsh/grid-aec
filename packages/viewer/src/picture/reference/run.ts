/**
 * SHT-43: the reference set run whole: every building's drawings drawn and checked, and each
 * check tallied: on how many drawings it applies and on how many of those it holds. The test and
 * the scoreboard both run it, each reading the fixtures its own way.
 *
 * Pure: `read` gives a fixture's text by its file name.
 */
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import { REFERENCE_CHECKS, checkDrawing, type CheckResult, type ReferenceCheck } from './checks'
import { REFERENCE_SET, drawReference } from './set'

export interface DrawingResult {
  readonly building: string
  readonly drawing: string
  readonly kind: 'section' | 'elevation'
  readonly results: readonly CheckResult[]
}

export interface ReferenceRun {
  readonly drawings: readonly DrawingResult[]
  /** For each check in rank order: the drawings it applies to, and of those the ones it holds on. */
  readonly tally: Readonly<Record<ReferenceCheck, { readonly applies: number; readonly holds: number }>>
}

/** The fixture file of a building of the set. */
export const referenceFile = (building: string): string => `${building}.plan.json`

export function runReferenceSet(read: (file: string) => string): ReferenceRun {
  const drawings: DrawingResult[] = []
  for (const building of REFERENCE_SET) {
    const plan = parseFloorPlan(JSON.parse(read(referenceFile(building.id))))
    for (const drawing of building.drawings) {
      const { svg, facts } = drawReference(plan, drawing)
      drawings.push({ building: building.id, drawing: drawing.id, kind: drawing.kind, results: checkDrawing(svg, facts) })
    }
  }
  const tally = Object.fromEntries(REFERENCE_CHECKS.map((check) => {
    const all = drawings.map((d) => d.results.find((r) => r.check === check)!)
    return [check, { applies: all.filter((r) => r.verdict !== 'none').length, holds: all.filter((r) => r.verdict === 'holds').length }]
  })) as ReferenceRun['tally']
  return { drawings, tally }
}
