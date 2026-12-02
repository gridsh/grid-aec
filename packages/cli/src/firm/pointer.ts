/**
 * MSG-50: the line that points to the firm's own standards file where a person's minimum would
 * otherwise go unheld: under a check that states no place (the firm's figures need none), and
 * under the brief's figures the person gave. It only says; it reads and writes no file.
 */
import { say } from '@ongrid/floorplan/messages'
import type { RulesReport } from '@ongrid/rules'

/** The check's line after its place line, or null when a place is stated. */
export function firmPlaceLine(report: Pick<RulesReport, 'place'>): string | null {
  return report.place === null ? say('en', 'report.place.firm') : null
}

/** The brief's line, or null when the person gave no figure of their own. */
export function firmBriefLine(lines: readonly { readonly source: string | null; readonly asked: string | null; readonly wish: string }[], isOwnFigure: (wish: string) => boolean): string | null {
  return lines.some((l) => isOwnFigure(l.wish) || (l.source === 'given' && l.asked !== null)) ? say('en', 'brief.firmFile') : null
}
