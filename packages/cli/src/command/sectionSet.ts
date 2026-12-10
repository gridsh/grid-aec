/**
 * SHT-34: a set of sections asked for at once, by `grid_view`'s `cuts` and by `grid draw`'s
 * `--section` given more than once: each a cut line with its own letter and, if given, its own
 * title. Light, as `section.ts` is: the tool server reads it without loading the drawing code.
 *
 * A section left without a letter takes the first of A, B, C… that no other section of the set
 * has, in the order given; two sections with one letter (whatever its case) are refused. A title
 * is one line, as a name is.
 */
import type { NamedSectionLine } from '@ongrid/floorplan/geometry/drawingMarks'
import type { SectionLine, SectionToward } from '@ongrid/floorplan/geometry/section'
import { DEFAULT_LANGUAGE, say } from '@ongrid/floorplan/messages'
import { SECTION_NAME } from '@ongrid/floorplan/types/floorplan'
import { textProblem } from './planText'
import { UsageError } from './options'
import { readSectionOption, sectionLineOf, towardOf } from './section'

/** The most sections one call draws or marks. */
export const SECTION_SET_MAX = 12

/** A section's letter: one to three letters or digits, in any script, as the plan's `sections` name one (SHT-71, C49). */
const LABEL = SECTION_NAME
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'

/** A section of a set: its line, its letter and, when given, its own title. */
export interface SectionCut extends NamedSectionLine {
  readonly title?: string
}

/** A section as asked for, before its letter is worked out. */
export interface SectionCutAsked {
  readonly line: SectionLine
  readonly label?: string
  readonly title?: string
}

/** A section's own title, checked: trimmed, one line; none when blank. */
function titleOf(given: string | undefined, name: string): string | undefined {
  const title = given?.trim()
  if (title === undefined || title === '') return undefined
  const problem = textProblem(title, 'name')
  if (problem !== null) throw new UsageError(say(DEFAULT_LANGUAGE, 'view.sections.title', { name, problem }))
  return title
}

/** The set, checked, each section with its letter: given, or the next free one of A to Z. */
export function sectionCuts(asked: readonly SectionCutAsked[], name: string): SectionCut[] {
  if (asked.length > SECTION_SET_MAX) throw new UsageError(say(DEFAULT_LANGUAGE, 'view.sections.tooMany', { name, max: SECTION_SET_MAX, count: asked.length }))
  const used = new Set<string>()
  for (const cut of asked) {
    if (cut.label === undefined) continue
    const label = cut.label.trim()
    if (!LABEL.test(label)) throw new UsageError(say(DEFAULT_LANGUAGE, 'view.sections.label', { name, label: JSON.stringify(cut.label) }))
    if (used.has(label.toUpperCase())) throw new UsageError(say(DEFAULT_LANGUAGE, 'view.sections.twice', { name, label }))
    used.add(label.toUpperCase())
  }
  return asked.map((cut) => {
    let label = cut.label?.trim()
    if (label === undefined) {
      label = [...LETTERS].find((letter) => !used.has(letter)) ?? String(used.size + 1)
      used.add(label)
    }
    const title = titleOf(cut.title, name)
    return { line: cut.line, label, ...(title === undefined ? {} : { title }) }
  })
}

/** `grid_view`'s `cuts`, read: each `{from, to, toward?, label?, title?}`. The tool's schema has checked their types. */
export function readCutsArg(value: readonly Record<string, unknown>[], name = 'cuts'): SectionCut[] {
  return sectionCuts(value.map((cut, i) => ({
    line: sectionLineOf(cut['from'] as [number, number], cut['to'] as [number, number], towardOf(cut['toward'] as string | undefined, `${name}[${i}].toward`), `${name}[${i}]`),
    ...(cut['label'] === undefined ? {} : { label: cut['label'] as string }),
    ...(cut['title'] === undefined ? {} : { title: cut['title'] as string }),
  })), name)
}

/**
 * `--section` given once or more, read: each `[<letter>[ <title>]=]x1,y1:x2,y2`, looking the way
 * `--toward` says. A line holds no `=`, so the text before the last one names the section.
 */
export function readSectionOptions(texts: readonly string[], toward: SectionToward): SectionCut[] {
  return sectionCuts(texts.map((text) => {
    const at = text.lastIndexOf('=')
    if (at === -1) return { line: readSectionOption(text, toward) }
    const head = text.slice(0, at).trim()
    if (head === '') throw new UsageError(say(DEFAULT_LANGUAGE, 'view.sections.text', { text: JSON.stringify(text) }))
    const space = head.search(/\s/)
    const label = space === -1 ? head : head.slice(0, space)
    const title = space === -1 ? undefined : head.slice(space + 1)
    return { line: readSectionOption(text.slice(at + 1), toward), label, ...(title === undefined ? {} : { title }) }
  }), '--section')
}

