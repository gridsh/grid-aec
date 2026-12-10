/**
 * QAR-22: the quantities match the walls. The take-off's metres of wall of each kind must be the
 * metres of the plan's solid walls of that kind, garden and boundary walls apart, each along its
 * centre line (`setLength`). A wall the take-off leaves out, one on a floor the plan does not
 * have, say, is in the drawings and in no quantity: `set/takeoff-mismatch` fails and names it.
 *
 * As the take-off does, it counts the walls standing after the work: a fit-out leaves out its
 * base's walls (the shell, not the work), a wall demolished is gone, and a curved wall that cannot
 * be traced has no length.
 */
import { curveFault, landscapeWalls, phaseReading, tolerance, wallAxis, wallLength } from '@ongrid/floorplan/geometry'
import { joined, name } from '@ongrid/floorplan/messages'
import type { Wall } from '@ongrid/floorplan/types/floorplan'
import { showLength } from '@ongrid/floorplan/types/units'
import { planTakeoff, type WallRun } from '../../quantities/takeoff'
import type { CiCheck } from '../context'
import { finding, fixOf, words } from '../finding'

const KINDS: readonly WallRun['kind'][] = ['exterior', 'separating', 'interior', 'partition', 'garden']

const lengthOf = (wall: Wall): number => (wall.arc !== undefined ? (curveFault(wall) === null ? wallLength(wall) : 0) : wallAxis(wall).length)

export const takeoffCheck: CiCheck = {
  name: words('ci.check.takeoff'),
  run(context) {
    const plan = context.plan
    const phases = phaseReading(plan)
    const landscape = landscapeWalls(plan)
    // As the take-off counts them: the walls standing after the work, less a fit-out's shell.
    const counts = (wall: Wall): boolean => phases.wall(wall) !== 'demolished' && !(plan.base !== undefined && phases.wall(wall) === 'existing')
    const solid = plan.walls.filter((wall) => wall.virtual !== true && counts(wall) && [...wall.start, ...wall.end].every(Number.isFinite))
    const runs = new Map(planTakeoff(context.survey).walls.map((run) => [run.kind, run] as const))
    const counted = new Set(context.survey.facts.floors.flatMap((floor) => floor.walls.map((wall) => wall.id)))
    const within = tolerance('setLength')
    const show = (metres: number): string => showLength(metres, context.display)
    return KINDS.flatMap((kind) => {
      const walls = solid.filter((wall) => (landscape.has(wall.id) ? kind === 'garden' : wall.kind === kind))
      const drawn = walls.reduce((sum, wall) => sum + lengthOf(wall), 0)
      const takenOff = runs.get(kind)?.gross ?? 0
      if (Math.abs(drawn - takenOff) <= within) return []
      const missing = walls.filter((wall) => !counted.has(wall.id))
      const values = { kind: words(`ci.kind.${kind}`), takenOff: show(takenOff), drawn: show(drawn), missing: joined(missing.map((wall) => name(wall.id)), 'join.comma', 'join.and') }
      return [
        finding({
          code: 'set/takeoff-mismatch',
          severity: 'fail',
          where: missing.map((wall) => wall.id),
          about: words('thing.plan'),
          found: words('line.set/takeoff-mismatch.found', values),
          fits: words('ci.fits.figure', { figure: values.drawn }),
          fix: fixOf('set/takeoff-mismatch'),
        }),
      ]
    })
  },
}
