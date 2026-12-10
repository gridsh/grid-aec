/**
 * QAR-22: the openings fit their walls. A door or window the schedule lists at a width its wall
 * cannot hold is drawn one way and scheduled another. Each fails, with the size that fits:
 *
 * - `opening/out-of-wall`: it runs off its wall. What fits is the wall's length, for one wider
 *   than its wall, else the offsets that keep it on.
 * - `opening/crosses-wall` and `wall/ends-in-opening`: it runs into a wall that meets its wall.
 *   What fits is on the clear run it stands on, between the walls that meet its wall, as
 *   `wallClearRuns` measures it: the run's length for one wider than it ("2.28 m fits"), else the
 *   offsets that keep it on the run.
 *
 * The plan's own checks find each; one finding is given for each opening.
 */
import { curveFault, floorOf, tolerance, wallAxis, wallClearRuns, wallLength, type Issue } from '@ongrid/floorplan/geometry'
import { name } from '@ongrid/floorplan/messages'
import type { Opening, Wall } from '@ongrid/floorplan/types/floorplan'
import { showLength } from '@ongrid/floorplan/types/units'
import type { CiCheck, CiContext } from '../context'
import { finding, fixOf, words, type CiFinding } from '../finding'

const lengthOf = (wall: Wall): number => (wall.arc !== undefined ? (curveFault(wall) === null ? wallLength(wall) : 0) : wallAxis(wall).length)

/** The other parts an issue names beside its own, where the check that raised it keeps them. */
const hitsOf = (issue: Issue): readonly string[] => {
  const hits = (issue as Issue & { readonly hits?: unknown }).hits
  return Array.isArray(hits) ? hits.filter((hit): hit is string => typeof hit === 'string') : []
}

function offWall(context: CiContext, opening: Opening, wall: Wall): CiFinding {
  const show = (metres: number): string => showLength(metres, context.display)
  const length = lengthOf(wall)
  const values = { width: show(opening.width), offset: show(opening.offset), wall: name(wall.id), length: show(length) }
  return finding({
    code: 'opening/out-of-wall',
    severity: 'fail',
    where: [opening.id, wall.id],
    about: context.opening(opening.id),
    found: words('ci.found.outOfWall', values),
    fits: opening.width > length ? words('ci.fits.figure', { figure: show(length) }) : words('ci.fits.offset', { offset: show(length - opening.width) }),
    fix: fixOf('opening/out-of-wall'),
  })
}

/** The clear run of `wall` an opening stands on: the one holding its middle, else the nearest. */
function clearRunOf(context: CiContext, wall: Wall, opening: Opening): { readonly from: number; readonly to: number } | null {
  const walls = context.plan.walls.filter((w) => floorOf(w) === floorOf(wall))
  const runs = wallClearRuns(walls).get(wall.id) ?? []
  if (runs.length === 0) return null
  const middle = opening.offset + opening.width / 2
  const gap = (run: { from: number; to: number }): number => (middle < run.from ? run.from - middle : middle > run.to ? middle - run.to : 0)
  return runs.reduce((a, b) => (gap(b) < gap(a) ? b : a))
}

/**
 * What fits on the clear run: the offsets that keep it on the run when it is no wider, else the
 * run's own length, the widest it may be there.
 */
function intoWall(context: CiContext, opening: Opening, wall: Wall, code: string, others: readonly string[]): CiFinding | null {
  const run = clearRunOf(context, wall, opening)
  if (run === null) return null
  const show = (metres: number): string => showLength(metres, context.display)
  const length = run.to - run.from
  const fits =
    opening.width <= length + tolerance('openingOverrun')
      ? words('ci.fits.offsets', { from: show(run.from), to: show(Math.max(run.from, run.to - opening.width)) })
      : words('ci.fits.figure', { figure: show(length) })
  return finding({
    code,
    severity: 'fail',
    where: [opening.id, wall.id, ...others],
    about: context.opening(opening.id),
    found: words('ci.found.clearRun', { width: show(opening.width), wall: name(wall.id), run: show(length) }),
    fits,
    fix: fixOf(code),
  })
}

export const openingsFitCheck: CiCheck = {
  name: words('ci.check.openingsFit'),
  run(context) {
    const plan = context.plan
    const openingOf = (id: string): Opening | undefined => plan.openings.find((o) => o.id === id)
    const wallOf = (opening: Opening): Wall | undefined => plan.walls.find((w) => w.id === opening.wall)
    const out: CiFinding[] = []
    const told = new Set<string>()
    // Off its wall first: an opening that runs off its wall is told so, not that it meets another.
    for (const issue of context.issues.filter((i) => i.code === 'opening/out-of-wall' && i.entity === 'opening')) {
      const opening = openingOf(issue.id)
      const wall = opening === undefined ? undefined : wallOf(opening)
      if (opening === undefined || wall === undefined || told.has(opening.id)) continue
      told.add(opening.id)
      out.push(offWall(context, opening, wall))
    }
    for (const issue of context.issues.filter((i) => i.code === 'opening/crosses-wall' || i.code === 'wall/ends-in-opening')) {
      const hits = hitsOf(issue)
      // A crossing is the opening's own; a wall ending inside one names the opening first.
      const opening = issue.code === 'opening/crosses-wall' ? openingOf(issue.id) : openingOf(hits[0] ?? '')
      const wall = opening === undefined ? undefined : wallOf(opening)
      if (opening === undefined || wall === undefined || told.has(opening.id)) continue
      told.add(opening.id)
      const others = issue.code === 'opening/crosses-wall' ? hits.filter((id) => id !== wall.id) : [issue.id]
      const one = intoWall(context, opening, wall, issue.code, others)
      if (one !== null) out.push(one)
    }
    return out
  },
}
