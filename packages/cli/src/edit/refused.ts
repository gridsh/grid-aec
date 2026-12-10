/**
 * A change that can't be made, saying why and what would fit. Nothing is half done.
 *
 * WRT-123: a design choice is never refused. It is made, and comes back as a line worth a look
 * that names the figure that would fit (`designWarning`), in the same field every change answers
 * with (`worthALook`, as `grid_place_item` gives an item's fit). Only what cannot exist is refused,
 * and every refusal carries a code of `REFUSAL_CODES` (`refusal/record.ts`): `edit/refused` when
 * it is no more than "not as asked", else the code of what cannot exist (`edit/opening-fit`).
 */
import { limit } from '@ongrid/floorplan/geometry'
import { english, name, said as sentence, type MessageKey, type Value } from '@ongrid/floorplan/messages'
import type { RefusalCodeName } from '../refusal/record'
import type { Patch } from './edits'

/** The codes an edit's refusal may carry: Grid's edit codes, and a part the plan does not have or arguments that do not go together. */
export type EditRefusalCode = Extract<RefusalCodeName, `edit/${string}` | 'call/not-in-plan' | 'call/arguments'>

export class EditRefused extends Error {
  override readonly name = 'EditRefused'
  /** The refusal's code in `REFUSAL_CODES`: what a program matches on, never the message. */
  readonly code: EditRefusalCode

  constructor(message: string, code: EditRefusalCode = 'edit/refused', options?: ErrorOptions) {
    super(message, options)
    this.code = code
  }
}

/** A refusal said from the message files, in English as the edits answer, with its code. */
export function refusedWith(code: EditRefusalCode, key: MessageKey, values?: Record<string, Value>): EditRefused {
  return new EditRefused(english(sentence(key, values)), code)
}

/**
 * WRT-123: the least a room is inside, across either way, that Grid draws a room at without a
 * word: a narrower one is made and warned (`edit/room-narrow`). Grid's own size, not a code figure,
 * read from the table of tolerances (`roomLeastSide`) when the edit runs.
 */
export function leastRoomSide(): number {
  return limit('roomLeastSide')
}

/** The warning codes of the edits: a design choice made as asked, and worth a look. */
export const WARNING_CODES = ['edit/room-narrow', 'edit/door-wider-than-room', 'edit/opening-above-wall'] as const
export type WarningCode = (typeof WARNING_CODES)[number]

/** One design choice an edit made as asked, worth a look: its code, the part it is about and its sentence. */
export interface DesignWarning {
  readonly code: WarningCode
  readonly id: string
  readonly message: string
}

/**
 * A design choice made as asked, said with the figure that would fit and how to keep the choice
 * on record: listed in the plan's `accepted`, the warning is not raised again.
 */
export function designWarning(code: WarningCode, id: string, key: MessageKey, values: Record<string, Value>): DesignWarning {
  const message = `${english(sentence(key, values))} ${english(sentence('edit.warn.accept', { code, id: name(id) }))}`
  return { code, id, message }
}

/**
 * The patch with its warnings: each a line of its answer starting "Worth a look", and an entry
 * of `worthALook` in its data, after any the patch had (an item's fit).
 */
export function warned(patch: Patch, warnings: readonly DesignWarning[]): Patch {
  if (warnings.length === 0) return patch
  const had = (patch.extra?.['worthALook'] as readonly { code: string; id: string; message: string }[] | undefined) ?? []
  return {
    ...patch,
    said: [...patch.said, ...warnings.map((warning) => english(sentence('edit.warn.line', { message: warning.message })))],
    extra: { ...(patch.extra ?? {}), worthALook: [...had, ...warnings.map(({ code, id, message }) => ({ code, id, message }))] },
  }
}
