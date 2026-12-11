/**
 * CMD-146: an answer's text short unless the details are asked for. Every answer of `grid serve`,
 * and of the commands that print a tool's answer, is at most `SHORT_LINES` lines of text by
 * default: what was found or changed and its count, then one line saying where the rest is. The
 * data (`structuredContent`) is never shortened here: only the text is.
 *
 * The rule is written once, here, for every tool: the first lines of the text, which say what the
 * answer is, then a line counting the lines left out. A tool whose first lines are not its answer
 * gives its own short form through one function in `SHORT_FORMS`, made from its text and data.
 * A text that is the thing asked for (rooms text to edit, a CSV table, grid_help) is given
 * as it is: it is the details.
 */
import { say, type Language, type MessageKey } from '@ongrid/floorplan/messages'
import type { GridTool } from './toolkit'

/** The most lines an answer's text has unless the call asks for the details. */
export const SHORT_LINES = 5

/** How the call asks for the details: the tool server's argument, or the command's option. */
export const DETAIL_ASKED_TOOL = 'detail=true'

type Data = Readonly<Record<string, unknown>>

/** What a tool's own short form is made from. */
interface ShortInput {
  readonly lines: readonly string[]
  readonly data: Data
  readonly language: Language
  /** `detail=true`, or `--detail` on the command line. */
  readonly how: string
  /** The most lines it may give. */
  readonly room: number
}

/**
 * A tool's own short form: its lines, at most `room`, or null to take the shared rule. Made from
 * the answer's text and data only, so the text says nothing the full answer does not.
 */
type ShortForm = (input: ShortInput) => readonly string[] | null

/**
 * The answers whose text is the thing asked for, and so is given whole: rooms text read back to
 * change and write again, a CSV table, grid_help (what the short tool list leaves out), and
 * grid_check's whole report, which `full` asks for.
 */
export function textIsContent(tool: Pick<GridTool, 'name'>, args: Readonly<Record<string, unknown>>): boolean {
  if (args['format'] === 'csv') return true
  if (tool.name === 'grid_describe' && args['as'] === 'rooms') return true
  if (tool.name === 'grid_check' && args['full'] === true) return true
  return tool.name === 'grid_help'
}

/** The literal words a message's wording starts with, before its first value: how its line is found in a text. */
function headOf(language: Language, key: MessageKey): string {
  // Said with no values, its placeholders stay as they are written: `{area}`.
  const text = say(language, key)
  const open = text.indexOf('{')
  return open === -1 ? text : text.slice(0, open)
}

/** The line a message made, by the words it starts with; undefined when the text has none, or the message starts with a value. */
function lineOf(lines: readonly string[], language: Language, key: MessageKey): string | undefined {
  const head = headOf(language, key)
  return head.trim() === '' ? undefined : lines.find((line) => line.startsWith(head))
}

/** A line's first sentence, to its first full stop followed by a space: "Net: 113.06 m²." of the net line. */
function firstSentenceOf(line: string): string {
  const end = line.indexOf('. ')
  return end === -1 ? line : line.slice(0, end + 1)
}

/** grid_areas: how many rooms on how many floors, the totals, and that each room's line is a call away. */
function areasShort({ lines, data, language, how }: ShortInput): readonly string[] | null {
  // A list the size budget cut would miscount the rooms: the shared rule then.
  if (data['left_out'] !== undefined) return null
  const floors = data['floors']
  const net = lineOf(lines, language, 'tool.areas.net')
  if (!Array.isArray(floors) || net === undefined) return null
  const rooms = floors.reduce<number>((sum, floor) => sum + (Array.isArray((floor as Data)['rooms']) ? ((floor as Data)['rooms'] as unknown[]).length : 0), 0)
  const totals = (['tool.areas.net', 'tool.areas.grossInternal', 'tool.areas.grossExternal'] as const).flatMap((key) => {
    const line = lineOf(lines, language, key)
    return line === undefined ? [] : [firstSentenceOf(line)]
  })
  return [say(language, 'tool.short.areas.count', { rooms, floors: floors.length }), totals.join(' '), say(language, 'tool.short.areas.more', { how })]
}

/** grid_check: the one line with how many lines there are to look at, and that each is named with its code on request. */
function checkShort({ lines, data, language, how }: ShortInput): readonly string[] | null {
  const head = lineOf(lines, language, 'tool.check.toLook') ?? lineOf(lines, language, 'report.toLook.none')
  if (head === undefined) return null
  const more = lines.filter((line) => line.trim() !== '').length - 1
  if (more <= 0) return [head]
  return [head, Number(data['count']) > 0 ? say(language, 'tool.short.check.more', { how }) : moreLine(language, more, how)]
}

/**
 * grid_describe for an agent: its PLAN line (the floors, rooms, area, walls and openings, and the
 * ways in) and its CHECKS line, not the key and the room lines between them.
 */
function describeShort({ lines, language, how, room }: ShortInput): readonly string[] | null {
  const said = lines.filter((line) => line.trim() !== '')
  if (!said[0]!.startsWith('PLAN ')) return null
  const checks = said.slice(1).filter((line) => line.startsWith('CHECKS '))
  const kept = [said[0]!, ...checks].slice(0, room - 1)
  return [...kept, moreLine(language, said.length - kept.length, how)]
}

/**
 * grid_diff with `lock`: its first line, the lock's line and as many of the parts that broke it as
 * fit, each with how far, so a broken lock is never left to the details.
 */
function diffShort({ lines, language, how, room }: ShortInput): readonly string[] | null {
  const said = lines.filter((line) => line.trim() !== '')
  const some = headOf(language, 'tool.lock.some')
  const none = headOf(language, 'tool.lock.none')
  const at = said.findIndex((line, i) => i > 0 && (line.startsWith(some) || line.startsWith(none)))
  if (at === -1) return null
  const kept = [said[0]!, ...(said[at]!.startsWith(none) ? [said[at]!] : said.slice(at, at + room - 2))]
  if (kept.length === said.length) return kept
  return [...kept, moreLine(language, said.length - kept.length, how)]
}

/** grid_ci: the first findings, the ones that fail first, and its last line, `ci: pass` or `ci: fail (n)`. */
function ciShort({ lines, language, how, room }: ShortInput): readonly string[] | null {
  const said = lines.filter((line) => line.trim() !== '')
  const last = said.at(-1)!
  if (!last.startsWith('ci: ')) return null
  const head = said.slice(0, room - 2)
  return [...head, moreLine(language, said.length - head.length - 1, how), last]
}

/** The tools with a short form of their own. */
const SHORT_FORMS: Readonly<Record<string, ShortForm>> = {
  grid_areas: areasShort,
  grid_check: checkShort,
  grid_describe: describeShort,
  grid_diff: diffShort,
  grid_ci: ciShort,
}

/** The line that ends a shortened text: how many lines were left out, and how to get them. */
function moreLine(language: Language, count: number, how: string): string {
  return say(language, count === 1 ? 'tool.short.more.one' : 'tool.short.more', { count, how })
}

/**
 * The answer's text, short: at most `SHORT_LINES` lines, `tail` (the closing line about its
 * language, said after it) among them. A text already that short, or one that is the thing asked
 * for, is given as it is.
 */
export function shortText(
  tool: Pick<GridTool, 'name'>,
  args: Readonly<Record<string, unknown>>,
  text: string,
  data: Data,
  language: Language,
  how: string = DETAIL_ASKED_TOOL,
  tail: readonly string[] = []
): string {
  const ends = tail.length > 0 && text.endsWith(tail.join('\n'))
  const body = ends ? text.slice(0, text.length - tail.join('\n').length).replace(/\n$/, '') : text
  const kept = ends ? tail : []
  const room = Math.max(1, SHORT_LINES - kept.length)
  const lines = body.split('\n')
  if (lines.length <= room || textIsContent(tool, args)) return text
  const own = SHORT_FORMS[tool.name]?.({ lines, data, language, how, room })
  const short = own === null || own === undefined || own.length > room ? sharedShort(lines, language, how, room) : own
  return [...short, ...kept].join('\n')
}

/** The shared rule: the first lines that say something, then one line counting the rest. */
function sharedShort(lines: readonly string[], language: Language, how: string, room: number): readonly string[] {
  const said = lines.filter((line) => line.trim() !== '')
  if (said.length <= room) return said
  const head = said.slice(0, room - 1)
  return [...head, moreLine(language, said.length - head.length, how)]
}
