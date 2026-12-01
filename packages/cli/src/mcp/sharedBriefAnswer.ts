/**
 * CMD-80: `grid_compare`'s one brief for every option: its argument, its refusals and its words.
 * Finding the brief and measuring it on each option is `brief/shared.ts`.
 */
import type { FloorPlan } from '@ongrid/floorplan/geometry'
import { PATH_MAX, type Project } from '../fs/projectFiles'
import { BRIEF_RULE, MET_IS_NOT_ALLOWED } from '../brief/lines'
import { findSharedBrief, scoreSharedBrief, type OptionBrief, type OptionScore, type SharedBrief, type SharedLine } from '../brief/shared'
import { asRefusal, ToolRefusal, type ArgSpec } from './toolkit'

/** The rule the one brief's lines are measured by, for grid_compare's rules. */
export const SHARED_BRIEF_RULE = `The brief's lines are each ${BRIEF_RULE}`

/** The most wishes where the options differ that the text lists; the rest are in the data. */
export const SHARED_LINES_SHOWN = 8
/** The most wishes missed in every option that the text names. */
const MISSED_IN_ALL_SHOWN = 4

export const SHARED_BRIEF_ARG: ArgSpec = {
  type: 'string',
  maxLength: PATH_MAX,
  description: 'The brief every option is held to, a <name>.brief.json inside the project (the brief grid_write_brief keeps beside <name>.json). Left out, the first option\'s own brief when two or more options keep one; else no brief lines.',
  examples: ['option-a.brief.json', 'clinic.brief.json'],
}

/** What grid_compare adds to its data for the one brief. */
export interface SharedBriefData {
  readonly file: string
  readonly from: 'argument' | 'option'
  readonly beside: string | null
  readonly options: ReadonlyArray<OptionBrief & OptionScore>
  readonly lines: readonly SharedLine[]
}

const q = (text: string): string => JSON.stringify(text)

/**
 * The one brief for the options and its lines, or null when there is none. A brief the call names
 * that can't be used is refused, naming the file and never its text.
 */
export function sharedBriefAnswer(project: Project, options: ReadonlyArray<{ readonly label: string; readonly file: string; readonly plan: FloorPlan }>, given: string | undefined): { readonly text: readonly string[]; readonly data: SharedBriefData } | null {
  let found
  try {
    found = findSharedBrief(project, options.map((one) => one.file), options.map((one) => one.label), given)
  } catch (error) {
    throw asRefusal(error)
  }
  if (found === null) return null
  if ('kind' in found) {
    if (found.kind === 'not-a-brief-file') throw new ToolRefusal(`brief names a brief file, <name>.brief.json, as grid_write_brief keeps one beside <name>.json; ${q(given!)} is not one.`)
    if (found.kind === 'missing') throw new ToolRefusal(`There is no brief at ${q(found.file)}: write one with grid_write_brief, or leave brief out to use the first option's.`)
    throw new ToolRefusal(`The brief ${q(found.file)} was not read: ${found.problem}.`)
  }
  const { lines, scores } = scoreSharedBrief(found.brief, options)
  const data: SharedBriefData = {
    file: found.file,
    from: found.from,
    beside: found.beside,
    options: found.options.map((own, i) => ({ ...own, ...scores[i]! })),
    lines,
  }
  return { text: sharedText(found, lines, scores), data }
}

function sharedText(found: SharedBrief, lines: readonly SharedLine[], scores: readonly OptionScore[]): string[] {
  const where = found.from === 'argument' ? 'named in the call' : `beside ${found.beside}`
  const owns = found.options.filter((own) => own.label !== found.beside).map(ownText).filter((text) => text !== '')
  const out = [`One brief for every option: ${q(found.file)}, ${where}${owns.length > 0 ? `; ${owns.join('; ')}` : ''}.`]
  if (lines.length === 0) {
    out.push('  It holds no wish to measure.')
    return out
  }
  out.push(`  ${scores.map((s) => `${s.label}: ${s.met} met, ${s.missed} missed${s.open > 0 ? `, ${s.open} open` : ''}${s.differs > 0 ? `, ${s.differs} differ` : ''}`).join('; ')}.`)
  const labels = scores.map((s) => s.label)
  const differ = lines.filter((line) => new Set(labels.map((label) => line.states[label])).size > 1)
  if (differ.length > 0) {
    out.push('  Where the options differ:')
    out.push(...differ.slice(0, SHARED_LINES_SHOWN).map((line) => `    ${lineText(line, labels)}`))
    if (differ.length > SHARED_LINES_SHOWN) out.push(`    And ${differ.length - SHARED_LINES_SHOWN} more in the data.`)
  }
  const missedInAll = lines.filter((line) => labels.every((label) => line.states[label] === 'missed'))
  if (missedInAll.length > 0) {
    const named = missedInAll.slice(0, MISSED_IN_ALL_SHOWN).map((line) => wishName(line)).join('; ')
    out.push(`  Missed in every option: ${named}${missedInAll.length > MISSED_IN_ALL_SHOWN ? `; and ${missedInAll.length - MISSED_IN_ALL_SHOWN} more in the data` : ''}.`)
  }
  const same = lines.length - differ.length - missedInAll.length
  if (same > 0) out.push(`  ${same} more line${same === 1 ? '' : 's'} the same in every option, in the data.`)
  out.push(`  ${MET_IS_NOT_ALLOWED}`)
  return out
}

/** How an option's own brief stands to the one brief; nothing when it is the same. */
function ownText(own: OptionBrief): string {
  if (own.own === 'none') return `${own.label} keeps none of its own`
  if (own.own === 'unread') return `${own.label}'s own (${q(own.file)}) was not read`
  if (own.own === 'same') return ''
  const parts = [own.lacks.length > 0 ? `lacks ${own.lacks.length} of its wishes` : '', own.adds.length > 0 ? `adds ${own.adds.length}` : ''].filter((part) => part !== '')
  return `${own.label}'s own (${q(own.file)}) has drifted from it: ${parts.join(' and ')}`
}

/** A wish by what it is about and what was asked: "\"X-ray\" (must), asked 12 m²". */
function wishName(line: SharedLine): string {
  return `${q(line.about)}${line.level === null ? '' : ` (${line.level})`}${line.asked === null ? '' : `, asked ${line.asked}${line.unit === null ? '' : ` ${line.unit}`}`}`
}

function lineText(line: SharedLine, labels: readonly string[]): string {
  const each = labels.map((label) => {
    const state = line.states[label] ?? 'not measured'
    const drawn = line.drawn[label]
    return `${label} ${state}${drawn === null || drawn === undefined ? '' : ` (${drawn})`}`
  })
  return `${wishName(line)}: ${each.join(', ')}.`
}
