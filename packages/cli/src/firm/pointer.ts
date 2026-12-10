/**
 * MSG-50: the line that points to the firm's own standards file where a person's minimum would
 * otherwise go unheld: under the brief's figures the person gave. It only says; it reads and writes no file.
 */
import { say } from '@ongrid/floorplan/messages'

/** The brief's line, or null when the person gave no figure of their own. */
export function firmBriefLine(lines: readonly { readonly source: string | null; readonly asked: string | null; readonly wish: string }[], isOwnFigure: (wish: string) => boolean): string | null {
  return lines.some((l) => isOwnFigure(l.wish) || (l.source === 'given' && l.asked !== null)) ? say('en', 'brief.firmFile') : null
}
