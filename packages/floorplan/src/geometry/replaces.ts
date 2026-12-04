/**
 * CMD-139 (C40): a new wall that names the wall it replaces (`replaces`).
 *
 * CMD-88 pairs a wall to be demolished with the new wall in its place by place alone
 * (`rebuilds.ts`). A plan may state the pair instead: the new wall names the wall it takes the place
 * of. A stated pair is read before any pairing by place (`wallReplacements`, which `wallRebuilds`
 * takes first): in place, it is a wall rebuilt; elsewhere, the old wall is taken down and the new
 * one replaces it, and the comparison and take-off of the work read them as one wall.
 *
 * `replacesProblems` is what the check says of a `replaces` that cannot hold. Pure; the phase of
 * each wall is given, so it imports nothing of `phases.ts`.
 */
import type { Wall } from './plan'
import type { Phase } from '../types/floorplan'
import type { MessageKey } from '../messages/en'
import { name, said, type Said, type Value } from '../messages/say'
import { rebuildsInPlace } from './rebuilds'

/** A new wall and the demolished wall it states it replaces. */
export interface WallReplacement {
  /** The wall to be demolished. */
  readonly old: string
  /** The new wall that names it. */
  readonly wall: string
  /** Whether the two stand in one place (`rebuildsInPlace`): then the wall is rebuilt there. */
  readonly inPlace: boolean
  /** Whether the two run opposite ways, when they stand in one place. */
  readonly reversed: boolean
}

/** The wall a wall states it replaces, when it states one. */
const replacesOf = (wall: Wall): string | undefined => (wall as { readonly replaces?: string }).replaces

/**
 * Every pair the plan states that holds: a new wall naming a demolished wall that no wall before
 * it in the plan's order names, in the plan's order. None in a plan that states no `replaces`.
 */
export function wallReplacements(walls: readonly Wall[], phaseOf: (wall: Wall) => Phase): WallReplacement[] {
  if (!walls.some((w) => replacesOf(w) !== undefined)) return []
  const byId = new Map<string, Wall>()
  for (const wall of walls) if (!byId.has(wall.id)) byId.set(wall.id, wall)
  const named = new Set<string>()
  const pairs: WallReplacement[] = []
  for (const wall of walls) {
    const id = replacesOf(wall)
    if (id === undefined || id === wall.id || named.has(id) || phaseOf(wall) !== 'new') continue
    const old = byId.get(id)
    if (old === undefined || phaseOf(old) !== 'demolished') continue
    named.add(id)
    const how = rebuildsInPlace(old, wall)
    pairs.push({ old: id, wall: wall.id, inPlace: how !== null, reversed: how?.reversed ?? false })
  }
  return pairs
}

/**
 * The walls of a plan in one state, each `replaces` naming a wall that does not stand then left
 * out, so the check of that state alone does not read it as naming no wall. The same list when
 * there is none.
 */
export function withoutReplacesGone<W extends Wall>(walls: readonly W[]): W[] {
  const ids = new Set(walls.map((w) => w.id))
  if (walls.every((w) => replacesOf(w) === undefined || ids.has(replacesOf(w)!))) return [...walls]
  return walls.map((w) => {
    const id = replacesOf(w)
    if (id === undefined || ids.has(id)) return w
    const rest: Record<string, unknown> = { ...w }
    delete rest['replaces']
    return rest as W
  })
}

/** The walls a `replaces` names or is stated on, so the pairing by place leaves them to it. */
export function wallsStatedReplacing(walls: readonly Wall[]): ReadonlySet<string> {
  const ids = new Set<string>()
  for (const wall of walls) {
    const id = replacesOf(wall)
    if (id === undefined) continue
    ids.add(wall.id)
    ids.add(id)
  }
  return ids
}

/** What the check says of one `replaces` that cannot hold. */
export interface ReplacesProblem {
  readonly wall: string
  readonly code: 'wall/replaces' | 'wall/replaces-standing'
  readonly severity: 'error' | 'warning'
  readonly said: Said
}

const PHASE_WORD: Readonly<Record<Phase, MessageKey>> = { existing: 'issue.part.phase.existing', demolished: 'issue.part.phase.demolished', new: 'issue.part.phase.new' }

/**
 * Each `replaces` that cannot hold, in the plan's order: one naming no wall, the wall itself, a new
 * wall or a wall another wall names before it, or stated on a wall that is not new, is an error;
 * one naming a wall that stays (existing) is a warning, since that wall is not taken down.
 */
export function replacesProblems(walls: readonly Wall[], phaseOf: (wall: Wall) => Phase): ReplacesProblem[] {
  const byId = new Map<string, Wall>()
  for (const wall of walls) if (!byId.has(wall.id)) byId.set(wall.id, wall)
  const namedBy = new Map<string, string>()
  const problems: ReplacesProblem[] = []
  const error = (wall: Wall, key: MessageKey, values: Record<string, Value>): void => {
    problems.push({ wall: wall.id, code: 'wall/replaces', severity: 'error', said: said(key, { wall: name(wall.id), ...values }) })
  }
  for (const wall of walls) {
    const id = replacesOf(wall)
    if (id === undefined) continue
    const old = byId.get(id)
    const phase = phaseOf(wall)
    if (id === wall.id) error(wall, 'issue.wall/replaces.itself', {})
    else if (old === undefined) error(wall, 'issue.wall/replaces.missing', { old: name(id) })
    else if (phase !== 'new') error(wall, 'issue.wall/replaces.notNew', { old: name(id), phase: said(PHASE_WORD[phase]) })
    else if (phaseOf(old) === 'new') error(wall, 'issue.wall/replaces.new', { old: name(id) })
    else if (namedBy.has(id)) error(wall, 'issue.wall/replaces.twice', { old: name(id), other: name(namedBy.get(id)!) })
    else if (phaseOf(old) === 'existing') {
      problems.push({ wall: wall.id, code: 'wall/replaces-standing', severity: 'warning', said: said('issue.wall/replaces-standing', { wall: name(wall.id), old: name(id) }) })
    }
    // Only a new wall's `replaces` takes the wall it names from the walls after it.
    if (phase === 'new' && id !== wall.id && old !== undefined && !namedBy.has(id)) namedBy.set(id, wall.id)
  }
  return problems
}
