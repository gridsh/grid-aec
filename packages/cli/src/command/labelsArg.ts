/**
 * VEW-116: which rooms a picture or a sheet labels, from `--labels` on `grid draw` and `grid sheet`
 * and `labels` on `grid_view` and `grid_sheet`. Light on purpose, like `drawShow.ts`.
 */
import type { LabelledAs } from '@ongrid/viewer/src/canvas2d/labelPlacement'
import { UsageError } from './options'

/** What `--labels` may be: every room by its name, each unit once by its name, or no room. */
export const LABELLED = ['rooms', 'units', 'none'] as const

/** The words of the switch, for an option's help and a tool's description. */
export const LABELS_HELP = 'Which rooms are labelled: rooms (every room by its name, the default), units (each unit once, by its name, inside its largest room on the floor, and no other room; every room when the plan lists no units) or none (no room label). Areas and dimensions are not affected: hide them with the areas and dimensions options.'

/** Reads the switch, refusing a word that is not one of the three by name. */
export function labelledOf(value: string | undefined): LabelledAs | undefined {
  if (value === undefined) return undefined
  if (!(LABELLED as readonly string[]).includes(value)) throw new UsageError(`--labels ${JSON.stringify(value)} is not a choice: use ${LABELLED.join(', ')}.`)
  return value as LabelledAs
}
