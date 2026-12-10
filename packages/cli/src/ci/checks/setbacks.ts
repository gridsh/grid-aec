/**
 * QAR-23: the building inside its set-backs. Where the plan states its plot's boundary, a
 * building nearer an edge than the set-back asked from it (`plan/setback-short`), or reaching
 * past the edge (`plan/over-boundary`), fails, with the distance found, the distance needed and
 * how far to move, the way away from the edge: "2.96 m from the north boundary, 3.00 m needed;
 * move 0.04 m south". The figures are the person's own set-backs, never a code's.
 *
 * Both are design findings: a plan may keep one on purpose by listing it in `accepted` (C48),
 * by its code and its edge, as `edge:north` or `edge:3`. The plan's own checks find each
 * (`checkPlanSanity`), and `reach.ts` reads the same report.
 */
import { boundaryEdgeSaid, checkPlanSanity, plotBoundary, tolerance, type RuleFinding, type RulesReport } from '@ongrid/floorplan/geometry'
import { said, type MessageKey } from '@ongrid/floorplan/messages'
import { COMPASS_POINTS } from '@ongrid/floorplan/geometry/orientation'
import { showLength, type Display } from '@ongrid/floorplan/types/units'
import type { CiCheck, CiContext } from '../context'
import { finding, fixOf, spoken, words, type CiFinding } from '../finding'

const REPORTS = new WeakMap<CiContext, RulesReport>()

/** The plan's own checks, as `grid check` runs them, worked out once for a run of `grid ci`. */
export function planRules(context: CiContext): RulesReport {
  let report = REPORTS.get(context)
  if (report === undefined) {
    report = checkPlanSanity(context.plan)
    REPORTS.set(context, report)
  }
  return report
}

/** The compass way opposite `way`: away from an edge that faces north is south. */
function awayFrom(way: string): string | null {
  const at = (COMPASS_POINTS as readonly string[]).indexOf(way)
  return at < 0 ? null : COMPASS_POINTS[(at + 4) % COMPASS_POINTS.length]!
}

/** A length rounded up to the figure it is written to, so moving it is enough. */
function upTo(metres: number, display: Display): number {
  const step = display.length === 'm' ? 10 ** -(display.precision ?? 2) : display.length === 'cm' ? 10 ** -(2 + (display.precision ?? 1)) : 0.001
  return Math.ceil((metres - tolerance('lengthEqual')) / step) * step
}

/** A distance short of the set-back, written so it never reads as the set-back itself. */
function shortOf(metres: number, needed: number, display: Display): string {
  const shown = showLength(metres, display)
  if (shown !== showLength(needed, display) || display.length !== 'm') return shown
  return showLength(metres, { ...display, precision: (display.precision ?? 2) + 1 })
}

function setbackFinding(context: CiContext, rule: RuleFinding): CiFinding | null {
  const at = rule.boundary
  if (at === undefined) return null
  const plot = plotBoundary(context.plan)
  const edge = plot?.edges.find((e) => e.edge === at.edge)
  const named = spoken(edge === undefined || plot === null ? said('check.boundary.edge', { way: said(`describe.way.${at.faces}` as MessageKey) }) : boundaryEdgeSaid(plot.edges, edge))
  const show = (metres: number): string => showLength(metres, context.display)
  const needed = at.asked?.distance ?? null
  const code = rule.code === 'over_boundary' ? 'plan/over-boundary' : 'plan/setback-short'
  const found =
    code === 'plan/over-boundary'
      ? needed === null
        ? words('ci.found.overBoundary', { past: show(at.past), edge: named })
        : words('ci.found.overBoundaryNeeded', { past: show(at.past), edge: named, needed: show(needed) })
      : words('ci.found.setbackShort', { distance: shortOf(at.distance, needed ?? 0, context.display), edge: named, needed: show(needed ?? 0) })
  const by = code === 'plan/over-boundary' ? at.past + (needed ?? 0) : (needed ?? 0) - at.distance
  const way = awayFrom(at.faces)
  const moved = show(upTo(by, context.display))
  return finding({
    code,
    severity: 'fail',
    where: [`edge:${at.edge}`, `edge:${at.faces}`],
    about: said('ci.thing.building'),
    found,
    fits: way === null ? words('ci.fits.move', { by: moved }) : words('ci.fits.moveWay', { by: moved, way: words(`describe.way.${way}` as MessageKey) }),
    fix: fixOf(code),
  })
}

export const setbacksCheck: CiCheck = {
  name: words('ci.check.setbacks'),
  run(context) {
    if (context.plan.site?.boundary === undefined) return []
    return planRules(context).findings.flatMap((rule) => {
      const one = rule.code === 'setback_short' || rule.code === 'over_boundary' ? setbackFinding(context, rule) : null
      return one === null ? [] : [one]
    })
  },
}
