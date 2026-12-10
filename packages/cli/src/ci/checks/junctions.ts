/**
 * QAR-23: the walls meet where the rooms say they meet. A wall that stops short of its corner
 * (`wall/short`), two pieces of one straight side that leave a gap between their ends
 * (`wall/gap`), and a wall that runs on past its corner into nothing (`wall/overrun`) each fail,
 * with the gap as a person sees it, from the wall's end to the other wall's face, and the end to
 * move, from where it is to where it would meet: "stops 0.05 m short of wall n; move its end
 * from (3.60, 3.45) to (3.60, 3.60)".
 *
 * `grid check` warns of each, and measures the room as if the walls met; the set does not
 * agree with itself until they do. The plan's own wall faults find each (`wallFaults`).
 */
import { pointSaid, tolerance, wallFaults, type WallEdit, type WallFault } from '@ongrid/floorplan/geometry'
import { name, said } from '@ongrid/floorplan/messages'
import type { Wall } from '@ongrid/floorplan/types/floorplan'
import { showLength } from '@ongrid/floorplan/types/units'
import type { CiCheck, CiContext } from '../context'
import { finding, fixOf, spoken, words, type CiFinding } from '../finding'

const KINDS = new Set(['short', 'gap', 'overrun'])

/** The sine of the angle two straight walls meet at: 1 at a square corner. */
function sineOf(a: Wall, b: Wall): number {
  const da = [a.end[0] - a.start[0], a.end[1] - a.start[1]] as const
  const db = [b.end[0] - b.start[0], b.end[1] - b.start[1]] as const
  const la = Math.hypot(da[0], da[1])
  const lb = Math.hypot(db[0], db[1])
  if (la === 0 || lb === 0) return 1
  return Math.abs(da[0] * db[1] - da[1] * db[0]) / (la * lb)
}

const thicknessOf = (wall: Wall | undefined): number => (wall === undefined || wall.virtual === true ? 0 : wall.thickness)

/**
 * The gap a person sees: for a wall short of its corner or past it, from its end to the other
 * wall's face, the fault's distance being to the corner of their centre lines; for a gap between
 * pieces in a row, the gap itself.
 */
function seenGap(fault: WallFault, wall: Wall | undefined, other: Wall | undefined): number {
  if (fault.kind === 'gap' || wall === undefined || other === undefined) return fault.distance
  const sine = Math.max(sineOf(wall, other), tolerance('parallel'))
  return Math.max(0, fault.distance - thicknessOf(other) / (2 * sine))
}

function junctionFinding(context: CiContext, fault: WallFault): CiFinding {
  const plan = context.plan
  const [id, otherId] = fault.walls as [string, string]
  const wall = plan.walls.find((w) => w.id === id)
  const other = plan.walls.find((w) => w.id === otherId)
  const show = (metres: number): string => showLength(metres, context.display)
  const point = (p: readonly [number, number]): string =>
    spoken(pointSaid(showLength(p[0], context.display, { unit: false }), showLength(p[1], context.display, { unit: false })))
  const values = { gap: show(seenGap(fault, wall, other)), past: show(seenGap(fault, wall, other)), other: name(otherId), room: spoken(context.room(fault.rooms[0] ?? '')) }
  const move = (fault.fix?.edits ?? []).find((edit): edit is Extract<WallEdit, { op: 'move-end' }> => edit.op === 'move-end' && edit.wall === id)
  const fits =
    move === undefined || wall === undefined
      ? words('ci.fits.junction')
      : words('ci.fits.moveEnd', { end: said(`issue.part.end.${move.end}`), from: point(move.end === 'start' ? wall.start : wall.end), to: point(move.to) })
  const code = `wall/${fault.kind}`
  return finding({
    code,
    severity: 'fail',
    where: [...fault.walls],
    about: said('thing.wall', { id: name(id) }),
    found: words(`ci.found.${fault.kind as 'short' | 'gap' | 'overrun'}`, values),
    fits,
    fix: fixOf(code),
  })
}

export const junctionsCheck: CiCheck = {
  name: words('ci.check.junctions'),
  run(context) {
    if (context.plan.walls.length === 0) return []
    // The parts the plan's check could not draw are left out, as `grid check` leaves them.
    const broken = new Set(context.issues.filter((issue) => issue.severity === 'error').map((issue) => issue.id))
    return wallFaults(context.plan, { broken })
      .filter((fault) => KINDS.has(fault.kind) && fault.walls.length >= 2)
      .map((fault) => junctionFinding(context, fault))
  },
}
