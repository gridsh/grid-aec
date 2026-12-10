/**
 * QAR-22: every room closed. A room whose walls do not close round it, are listed out of order,
 * are thicker than the room is wide or enclose none of its floor has no area the set can print:
 * its schedule row, its area and the totals it is in say nothing true. The plan's own checks find
 * each (`room/unclosed` and the rest); here each fails.
 */
import type { MessageKey } from '@ongrid/floorplan/messages'
import type { CiCheck } from '../context'
import { finding, fixOf, words } from '../finding'

/** The room faults that leave a room unclosed, as the plan's checks code them. */
export const UNCLOSED = ['room/unclosed', 'room/out-of-order', 'room/inside-out', 'room/hole-outside', 'room/holes-overlap', 'room/not-enclosed', 'room/empty'] as const

export const closedCheck: CiCheck = {
  name: words('ci.check.closed'),
  run(context) {
    const codes: ReadonlySet<string> = new Set(UNCLOSED)
    const seen = new Set<string>()
    return context.issues
      .filter((issue) => codes.has(issue.code) && issue.entity === 'room')
      .filter((issue) => {
        const key = `${issue.code}\u0000${issue.id}`
        if (seen.has(key)) return false
        seen.add(key)
        return true
      })
      .map((issue) =>
        finding({
          code: issue.code,
          severity: 'fail',
          where: [issue.id],
          about: context.room(issue.id),
          found: words(`ci.found.${issue.code}` as MessageKey),
          fits: words('ci.fits.closed'),
          fix: fixOf(issue.code),
        })
      )
  },
}
