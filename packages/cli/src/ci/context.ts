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
import type { FirmStandard } from '@ongrid/rules'
import { statedDisplay, type Display } from '@ongrid/floorplan/types/units'
import type { Brief } from '../brief/brief'
import { planAreas, type PlanAreas } from '../quantities/areas'
import { surveyPlan, type Survey } from '../quantities/survey'
import type { CiFinding } from './finding'
import type { SetFamilyName } from '../sheet/set/names'
import type { PrintedPage } from '../sheet/set/printed'
import type { CiComposed } from './composed'
import type { ComposedPart, ComposedSet } from './checks/pagesRead'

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

/** QAR-24: one sheet of the construction set, and what it prints (`sheet/set/printed.ts`). */
export interface CiSheet {
  /** Its number, as its title block prints it: `A-03`. */
  readonly number: string
  readonly title: string
  /** Its family, by its slot's name (`sheet/set/families.ts`). */
  readonly family: string
  /** A floor plan's floor, by id. */
  readonly floor?: string
  readonly printed: PrintedPage
  /** SHT-98: the drawings on it, by id (`section:A`, `plans:ground`), each with N in 1:N of its scale; null where it has none. */
  readonly drawings?: readonly { readonly id: string; readonly scale: number | null }[]
}

/**
 * QAR-24: the construction set as `grid sheet` makes it from the project, each sheet with what it
 * prints, or why it could not be made. `grid ci` and `grid_ci` build it; `ciPlan` and the check
 * after a change do not, and the sheet checks are left out of their answers.
 */
export type CiConstruction =
  | {
      readonly sheets: readonly CiSheet[]
      /** The plan as the set drew it, in the set's units. */
      readonly plan: FloorPlan
      /** The words the person wrote that a sheet prints: the plan's names and notes, the firm's and the sheet's words. */
      readonly given: readonly string[]
    }
  | { readonly problem: string }

/**
 * QAR-25: a lock: the parts meant to change, by id, and the earlier version everything else is
 * held to. `grid ci --lock` and `grid_ci` with `lock` give it; the lock check runs only with it.
 */
export interface CiLock {
  readonly ids: readonly string[]
  readonly before: FloorPlan
  /** The earlier version, in words. */
  readonly since: string
}

/**
 * SHT-98: the set before a change, which the set checked is compared with: a composed set read
 * from its parts file (`since_set`), or Grid's own construction set built from the version `since`
 * names. The comparison's checks run only with it.
 */
export interface CiSince {
  readonly composed?: CiSinceComposed
  readonly own?: CiSinceOwn
}

export interface CiSinceComposed {
  readonly set: ComposedSet
  /**
   * Whether a part of the set before and the same part after draw alike: drawn from one plan, or
   * from two versions Grid keeps that draw it the same. Left out, from one plan only.
   */
  readonly alike?: (before: ComposedPart, after: ComposedPart) => boolean
}

export interface CiSinceOwn {
  readonly construction: CiConstruction
  /** The earlier version, in words. */
  readonly since: string
}

export interface CiSet {
  readonly plan: FloorPlan
  readonly brief: CiBrief
  readonly sheets: CiSheets
  /** QAR-24: the construction set, when it was built. */
  readonly construction?: CiConstruction
  /** QAR-25: the lock, when one was given. */
  readonly lock?: CiLock
  /** SHT-83: the set an agent composed with grid compose, when one was named. */
  readonly composed?: CiComposed
  /** SHT-97: the firm's own figures in its `firm-standards.json`, as read; none when it has none or cannot be read. */
  readonly standards?: readonly FirmStandard[]
  /** SHT-98: the set before a change, when one was named. */
  readonly since?: CiSince
}

export interface CiCheck {
  /** The check's name, as the answer lists the checks that ran. */
  readonly name: string
  /** QAR-24: a check of the construction set's sheets, run only when the set was built. */
  readonly sheets?: true
  /** QAR-25: the lock's check, run only when a lock was given. */
  readonly lock?: true
  /** SHT-83: a check of a composed set's pages, run only when one was named. */
  readonly composed?: true
  /** SHT-98: a check against the set before a change, run only when that set, composed or Grid's own, was given. */
  readonly since?: 'composed' | 'own'
  /** SHT-97: a check that only ever warns; the check after a change, which reads only what fails, leaves it out. */
  readonly warnsOnly?: true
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
