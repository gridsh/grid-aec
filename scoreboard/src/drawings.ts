// SHT-43: the reference set of sections and elevations, run through Grid's drawing and its SVG
// held to the checks in rank order. Printed beside the five counts and stored in the detail; not a
// count of its own, so a run is compared on the five counts and the guards only.
import { readFileSync } from 'node:fs'
import { REFERENCE_CHECKS } from '@ongrid/viewer/src/picture/reference/checks'
import { runReferenceSet } from '@ongrid/viewer/src/picture/reference/run'
import { REFERENCE_SET } from '@ongrid/viewer/src/picture/reference/set'

/** The set's plan files, found from this file: src/ in the tests, dist/ once bundled. */
const FIXTURES = new URL('../../packages/viewer/fixtures/drawings/', import.meta.url)

/** The set's detail: how many checks apply and hold in all, and each check's `<holds> of <applies>`, in rank order. */
export function drawingChecks(): Record<string, number | string> {
  const run = runReferenceSet((file) => readFileSync(new URL(file, FIXTURES), 'utf8'))
  const tallies = REFERENCE_CHECKS.map((check) => [check, run.tally[check]] as const)
  return {
    buildings: REFERENCE_SET.length,
    drawings: run.drawings.length,
    applies: tallies.reduce((n, [, t]) => n + t.applies, 0),
    holds: tallies.reduce((n, [, t]) => n + t.holds, 0),
    ...Object.fromEntries(tallies.map(([check, t]) => [check, `${t.holds} of ${t.applies}`])),
  }
}
