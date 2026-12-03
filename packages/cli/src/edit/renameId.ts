/**
 * A part's id changed (WRT-102): "that wall's id is refused, call it w-kitchen-n". A room's,
 * wall's, opening's or item's id becomes the new one, and every place the plan names the old one
 * (the rooms' boundaries, an opening's wall, a flat's rooms, the front, notes, taped lengths ...)
 * names the new one (`idRefs.ts` lists the places). `grid_rename_room` changes a room's name and
 * `grid_set` never changes an id, so before this an id could be fixed only by rewriting the plan.
 *
 * Refused, with nothing written, when the old id names no part, or two kinds and none is asked
 * for, or when another part of the same kind has the new id. The rename is the patch's `renamed`,
 * applied after every other field, and never carried to the copies of a typical floor.
 *
 * Pure: the plan as read in, a patch out.
 */
import { english, name as sayName, said, type Value } from '@ongrid/floorplan/messages'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { likelyId } from '@ongrid/floorplan/types/nearest'
import { emptyPatch, type Patch } from './edits'
import { ID_KINDS, renameIdIn, type IdKind } from './idRefs'
import { EditRefused } from './refused'

export interface RenameIdRequest {
  /** The part's id now. */
  readonly id: string
  /** The id it is to have. */
  readonly to: string
  /** Which kind of part, when the id is used by two. */
  readonly kind?: IdKind
}

/** What the answer's data says about the rename. */
export interface IdRenamed {
  readonly kind: IdKind
  readonly from: string
  readonly to: string
  /** How many other places in the plan named the old id. */
  readonly moved: number
}

const LISTS: Readonly<Record<IdKind, 'rooms' | 'walls' | 'openings' | 'items'>> = { room: 'rooms', wall: 'walls', opening: 'openings', item: 'items' }

const idsOf = (plan: FloorPlan, kind: IdKind): readonly string[] => ((plan[LISTS[kind]] ?? []) as readonly { readonly id: string }[]).map((part) => part.id)

const refuse = (key: Parameters<typeof said>[0], values?: Record<string, Value>): never => {
  throw new EditRefused(english(said(key, values)))
}

export function renameId(plan: FloorPlan, request: RenameIdRequest): Patch {
  const { id: from, to } = request
  const hits = ID_KINDS.filter((kind) => idsOf(plan, kind).includes(from))
  if (hits.length === 0) {
    const meant = likelyId(from, ID_KINDS.flatMap((kind) => idsOf(plan, kind)))
    refuse('edit.renameId.unknown', { part: sayName(from), meant: meant === null ? '' : english(said('edit.facts.meant', { part: sayName(meant) })) })
  }
  if (request.kind !== undefined && !hits.includes(request.kind)) refuse('edit.renameId.notKind', { part: sayName(from), kind: request.kind, is: hits[0]! })
  const kind = request.kind ?? hits[0]!
  if (request.kind === undefined && hits.length > 1) refuse('edit.renameId.twoKinds', { part: sayName(from), first: hits[0]!, second: hits[1]! })
  if (to === from) refuse('edit.renameId.same', { kind, part: sayName(from) })
  if (idsOf(plan, kind).includes(to)) refuse('edit.renameId.taken', { kind, to: sayName(to) })

  const { moved } = renameIdIn(plan as unknown as Record<string, unknown>, { kind, from, to })
  const line = moved === 0 ? 'edit.renameId.done' : moved === 1 ? 'edit.renameId.doneOne' : 'edit.renameId.doneMoved'
  const done: IdRenamed = { kind, from, to, moved }
  return {
    ...emptyPatch([english(said(line, { kind, from: sayName(from), to: sayName(to), count: moved }))]),
    renamed: { kind, from, to },
    notCarried: true,
    extra: { renamed: done },
  }
}
