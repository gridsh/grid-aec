/**
 * SHT-34: `grid_view`'s `cuts`, a set of sections in one call, each with its own letter and title:
 * drawn one picture each with `kind=section`, marked on the plan with `kind=plan marks=[section]`.
 * Light: the drawing is loaded only when a section is drawn (`sectionSetAnswer.ts`).
 */
import { NAME_MAX } from '../command/planText'
import { UsageError } from '../command/options'
import { readCutsArg, SECTION_SET_MAX, type SectionCut } from '../command/sectionSet'
import { TOWARD_WORDS } from '../command/section'
import { entrySchema, NUMBER, readEntry, ToolRefusal, type ArgSpec, type ArgSpecs } from './toolkit'

const pointArg = (end: 'from' | 'to'): ArgSpec => ({
  type: 'object',
  description: `The ${end === 'from' ? 'first' : 'last'} point of the line, [x, y] in metres on the plan.`,
  examples: [],
  schema: { type: 'array', items: NUMBER, minItems: 2, maxItems: 2 },
  read: (value) => {
    const p = value as unknown[]
    if (p.length !== 2 || !p.every((v) => typeof v === 'number' && Number.isFinite(v))) throw new ToolRefusal(`${end} takes a point as [x, y] in metres, for example [4.9, -2].`)
    return p
  },
})

/** One section of the set. */
const CUT_ENTRY_ARGS: ArgSpecs = {
  from: { ...pointArg('from'), required: true },
  to: { ...pointArg('to'), required: true },
  toward: { type: 'string', enum: TOWARD_WORDS, description: 'The side of the line the section looks toward, walking from from to to. left when left out.', examples: ['left', 'right'] },
  label: { type: 'string', maxLength: 3, description: 'Its letter, one to three letters or digits. The next free one of A, B, C... when left out.', examples: ['A', 'B', '1'] },
  title: { type: 'string', maxLength: NAME_MAX, description: 'Its own title after its letter, one line.', examples: ['Through the stair'] },
}

export const CUTS_ARG: ArgSpec = {
  type: 'object',
  description: `For section, and for plan with marks section: a set of sections in one call, each a line like cut ({from, to} in metres) with its own toward, label (its letter: the next free one of A, B, C... when left out) and title. kind=section answers one picture per section, in order, each titled by its letter and title ("Section B–B: Through the stair"); kind=plan marks every line with its letter. Not with cut or toward. At most ${SECTION_SET_MAX}.`,
  examples: [[{ from: [0, 2.5], to: [9, 2.5], label: 'A', title: 'Through the living room' }, { from: [4.9, 13], to: [4.9, -2], label: 'B', title: 'Through the stair', toward: 'right' }]],
  schema: { type: 'array', items: entrySchema(CUT_ENTRY_ARGS), minItems: 1, maxItems: SECTION_SET_MAX },
  read: (value) => {
    const list = value as unknown[]
    if (list.length === 0 || list.length > SECTION_SET_MAX) throw new ToolRefusal(`cuts takes a list of 1 to ${SECTION_SET_MAX} sections.`)
    const entries = list.map((raw, i) => readEntry(`section ${i + 1} of cuts`, CUT_ENTRY_ARGS, raw))
    // The cuts are checked as lines and letters here, so a call is refused before anything is drawn.
    try {
      readCutsArg(entries)
    } catch (error) {
      if (error instanceof UsageError) throw new ToolRefusal(error.message)
      throw error
    }
    return entries
  },
}

/** The set asked for, read again from the checked entries. */
export function cutsOf(value: unknown): SectionCut[] {
  return readCutsArg(value as Record<string, unknown>[])
}
