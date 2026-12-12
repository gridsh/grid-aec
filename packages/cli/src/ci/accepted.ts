/**
 * QAR-23 (C48): the design findings a plan keeps on purpose, in `accepted`. A finding `grid ci`
 * gives is matched to an entry by its code and by `where`: an id the finding names, or a boundary
 * edge as `edge:2` or `edge:north`. A design finding that matches is reported as accepted, with
 * the entry's reason, and fails nothing. A contradiction that matches still fails, and its line
 * says it cannot be accepted: two parts of the set that cannot both be right are no choice.
 */
import { name } from '@ongrid/floorplan/messages'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { words, type CiFinding } from './finding'

/**
 * The codes of `grid ci`'s design findings, the ones a plan may accept: the building against its
 * plot, the rooms and floors no entrance reaches, (SHT-95) a raised door with no way down
 * drawn in front of it, (SHT-96) a door whose way out passes under the roof's edge too low, and
 * (SHT-97) a room without a fixture its use needs, which warns, and (SHT-89) a kind of drawing a
 * composed set leaves out. Every other failing finding is a contradiction.
 */
export const DESIGN_CODES: ReadonlySet<string> = new Set(['plan/setback-short', 'plan/over-boundary', 'room/no-route-out', 'room/no-route-to-door-out', 'room/no-door', 'floor/no-exit', 'floor/no-stair', 'opening/door-no-steps', 'opening/eave-low', 'room/fixtures-missing', 'pages/kind-missing'])

type Accepted = NonNullable<FloorPlan['accepted']>[number]

/** A `where` as it is matched: trimmed, and an edge as `edge:<number or way>` in lower case. */
const whereKey = (where: string): string => {
  const trimmed = where.trim()
  const edge = /^edge\s*:\s*(.+)$/i.exec(trimmed)
  return edge === null ? trimmed : `edge:${edge[1]!.trim().toLowerCase()}`
}

/** The first entry of `accepted` that names a finding: its code, and one of the parts it is about. */
function entryFor(entries: readonly Accepted[], finding: CiFinding): Accepted | undefined {
  const where = new Set(finding.where.map(whereKey))
  return entries.find((entry) => entry.code === finding.code && where.has(whereKey(entry.where)))
}

/**
 * The findings with the plan's accepted choices applied: a failing design finding an entry names
 * is accepted, with its reason; a failing contradiction an entry names still fails, and says so.
 * SHT-97: a design finding that warns is accepted the same way; any other warning is left as it is.
 */
export function withAccepted(plan: FloorPlan, findings: readonly CiFinding[]): CiFinding[] {
  const entries = plan.accepted ?? []
  if (entries.length === 0) return [...findings]
  return findings.map((finding) => {
    if (finding.severity === 'accepted' || (finding.severity === 'warn' && !DESIGN_CODES.has(finding.code))) return finding
    const entry = entryFor(entries, finding)
    if (entry === undefined) return finding
    const values = { code: finding.code, label: finding.about, found: finding.found, fits: finding.fits }
    if (!DESIGN_CODES.has(finding.code)) return { ...finding, line: words('ci.line.notAccepted', { ...values, severity: words('ci.severity.fail') }) }
    const severity = 'accepted' as const
    return { ...finding, severity, line: words('ci.line.accepted', { ...values, severity: words('ci.severity.accepted'), reason: name(entry.reason) }) }
  })
}
