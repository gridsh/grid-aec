/**
 * QAR-22: the set `grid ci` checks, and what its checks read of it, each worked out once when a
 * check first asks: the plan's problems, its survey, its areas and its schedules.
 *
 * The set is the plan, the brief beside it and the firm's sheet list, as `grid ci` and the tool
 * read them from the project and `ciPlan` is given them. Nothing here reads a file.
 */
import { planFloors, validatePlan, type Issue } from '@ongrid/floorplan/geometry'
import { name, said, type Value } from '@ongrid/floorplan/messages'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { statedDisplay, type Display } from '@ongrid/floorplan/types/units'
import type { Brief } from '../brief/brief'
import { planAreas, type PlanAreas } from '../quantities/areas'
import { surveyPlan, type Survey } from '../quantities/survey'
import type { CiFinding } from './finding'
import type { SetFamilyName } from '../sheet/set/names'

/** The brief as read: null when there is none; `problem` says why one there could not be read. */
export interface CiBrief {
  readonly brief: Brief | null
  /** The brief's file, as the project names it; null in memory. */
  readonly file: string | null
  readonly problem: string | null
}

/** The firm's sheet list as read: the families it lists, null when the firm lists none. */
export interface CiSheets {
  readonly families: readonly SetFamilyName[] | null
  /** The firm's file, as the project names it, or its name in memory. */
  readonly file: string
  readonly problem: string | null
}

export interface CiSet {
  readonly plan: FloorPlan
  readonly brief: CiBrief
  readonly sheets: CiSheets
}

export interface CiCheck {
  /** The check's name, as the answer lists the checks that ran. */
  readonly name: string
  run(context: CiContext): CiFinding[]
}

/** The set and what the checks read of it, each worked out on first use. */
export class CiContext {
  private problems?: readonly Issue[]
  private surveyed?: Survey
  private measured?: PlanAreas
  readonly display: Display

  constructor(readonly set: CiSet) {
    this.display = statedDisplay(set.plan.display ?? {})
  }

  get plan(): FloorPlan {
    return this.set.plan
  }

  /** The plan's problems, as `grid check` finds them. */
  get issues(): readonly Issue[] {
    this.problems ??= validatePlan(this.plan).issues
    return this.problems
  }

  get survey(): Survey {
    this.surveyed ??= surveyPlan(this.plan)
    return this.surveyed
  }

  get areas(): PlanAreas {
    this.measured ??= planAreas(this.survey)
    return this.measured
  }

  /** A room as a line names it: by its name, else its id. */
  room(id: string): Value {
    const room = this.plan.rooms.find((r) => r.id === id)
    return said('thing.room', { id: name(room === undefined || room.name.trim() === '' ? id : room.name) })
  }

  /** A door, a window or a doorless opening as a line names it, by its id. */
  opening(id: string): Value {
    const opening = this.plan.openings.find((o) => o.id === id)
    return said(opening === undefined ? 'thing.opening' : opening.type === 'opening' ? 'thing.opening' : `thing.${opening.type}`, { id: name(id) })
  }

  /** A floor as a line names it: by its name, else its id. */
  floor(id: string): Value {
    const floor = planFloors(this.plan).find((f) => f.id === id)
    return said('thing.floor', { id: name(floor?.name ?? id) })
  }
}
