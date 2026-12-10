/**
 * MSG-40: every refusal as a record a program reads without parsing a sentence: the tool
 * server's `structuredContent.error` on a result marked `isError`, and `grid <command> --json`'s
 * `{ "error": ... }` on standard output. The refusal's text is its `message`, as it was; the
 * record adds what a program acts on.
 *
 * A refusal's code comes from the refusal itself (a `code` it carries, as rooms text's
 * `rooms/syntax` or a drawing's `drawing/not-read`), else from the refusal it was made from
 * (`cause`), else from its kind, through `REFUSAL_CODES`. These codes are not result lines: they
 * are not in the rules catalogue, and `docs/result-contract.md` lists them under "Refusals".
 */
import { say, type MessageKey } from '@ongrid/floorplan/messages'
import { ID_PATTERN } from '@ongrid/floorplan/types/floorplan'

/** Where the record is: `structuredContent.error`, and `{ "error": ... }` from a command run with `--json`. */
export const REFUSAL_DATA_NAME = 'error'

/** The record a refusal carries, the same through the tool server and the command. */
export interface RefusalRecord {
  /** Stable: `<thing>/<what>`. Match on it, never on `message`. */
  readonly code: string
  /** The refusal's own text, word for word. */
  readonly message: string
  /** The line, from 1, of the text or file the call gave that the refusal is about; null when it is about none. */
  readonly line: number | null
  /** The parts of the plan the message names by id (a room may be named by its name), in its order. */
  readonly ids: readonly string[]
  /** What to do: the message's own instruction when it gives one, else its code's. */
  readonly fix: string
  /** True when the same call, sent again unchanged, may succeed. */
  readonly retryable: boolean
}

/**
 * One refusal code of Grid's own: its fix and whether the same call may succeed later. WRT-123: a
 * code for geometry that cannot exist names the sentence it is said with (`says`), which gives the
 * figure that would fit.
 */
interface RefusalCode {
  readonly fix: MessageKey
  readonly retryable: boolean
  readonly says?: MessageKey
}

/** Every refusal code Grid gives a refusal that has none of its own. */
export const REFUSAL_CODES = {
  'call/arguments': { fix: 'refusal.arguments.fix', retryable: false },
  'call/usage': { fix: 'refusal.usage.fix', retryable: false },
  'call/refused': { fix: 'refusal.refused.fix', retryable: false },
  'call/not-in-plan': { fix: 'refusal.notInPlan.fix', retryable: false },
  'call/no-plan': { fix: 'refusal.noPlan.fix', retryable: false },
  'call/plan-not-read': { fix: 'refusal.planNotRead.fix', retryable: false },
  'call/path': { fix: 'refusal.path.fix', retryable: false },
  'call/revision': { fix: 'refusal.revision.fix', retryable: false },
  'call/busy': { fix: 'refusal.busy.fix', retryable: true },
  'call/page': { fix: 'refusal.page.fix', retryable: false },
  'call/not-installed': { fix: 'refusal.notInstalled.fix', retryable: false },
  'call/write-failed': { fix: 'refusal.writeFailed.fix', retryable: false },
  'call/internal': { fix: 'refusal.internal.fix', retryable: false },
  'edit/refused': { fix: 'refusal.edit.fix', retryable: false },
  // WRT-123: what cannot exist, each said with the figure that would fit. A design choice is never refused.
  'edit/opening-fit': { fix: 'refusal.edit.openingFit.fix', retryable: false, says: 'edit.refused.openingFit' },
  'edit/sill-above-wall': { fix: 'refusal.edit.sillAboveWall.fix', retryable: false, says: 'edit.refused.sillAboveWall' },
  'edit/no-shared-wall': { fix: 'refusal.edit.noSharedWall.fix', retryable: false, says: 'edit.refused.noSharedWall' },
  'edit/dividing-line': { fix: 'refusal.edit.dividingLine.fix', retryable: false, says: 'edit.refused.dividingLine' },
  'edit/curve-radius': { fix: 'refusal.edit.curveRadius.fix', retryable: false, says: 'edit.curveRoom.refused.tooDeep' },
  'edit/zero-length': { fix: 'refusal.edit.zeroLength.fix', retryable: false, says: 'edit.refused.zeroLength' },
  'edit/openings-overlap': { fix: 'refusal.edit.openingsOverlap.fix', retryable: false, says: 'edit.refused.openingsOverlap' },
  'edit/no-inside': { fix: 'refusal.edit.noInside.fix', retryable: false, says: 'edit.refused.noInside' },
  'edit/no-room-to-stand': { fix: 'refusal.edit.noRoomToStand.fix', retryable: false, says: 'edit.refused.noRoomToStand' },
} as const satisfies Record<string, RefusalCode>

export type RefusalCodeName = keyof typeof REFUSAL_CODES

/** The shape every code takes, Grid's own and a refusal's (`rooms/syntax`). */
const CODE_SHAPE = /^[a-z]+\/[a-z0-9-]+$/

/**
 * The codes a refusal's kind gives it, when it carries none, by the kind's name (every refusal
 * class names itself), so this file imports none of them and nothing they draw or write with.
 */
const KIND_CODES: Readonly<Record<string, RefusalCodeName>> = {
  UsageError: 'call/usage',
  PlanBusy: 'call/busy',
  EditRefused: 'edit/refused',
  PlanRefused: 'call/plan-not-read',
  TextNotDecoded: 'call/plan-not-read',
  PathRefused: 'call/path',
  CanvasMissing: 'call/not-installed',
  FontsMissing: 'call/not-installed',
  ExportWriteFailed: 'call/write-failed',
  RevisionRefused: 'call/revision',
  PageRefused: 'call/page',
}

function codeOfKind(error: unknown): RefusalCodeName | null {
  return error instanceof Error && Object.hasOwn(KIND_CODES, error.name) ? KIND_CODES[error.name]! : null
}

/** The code a refusal carries itself, as rooms text's refusals do. */
function ownCode(error: unknown): string | null {
  const code = (error as { code?: unknown } | null)?.code
  return typeof code === 'string' && CODE_SHAPE.test(code) ? code : null
}

/** The code of a refusal, from itself, the refusals it was made from, or its kind. */
function codeOf(error: unknown, otherwise: RefusalCodeName): string {
  const chain: unknown[] = []
  for (let at: unknown = error; at instanceof Error && chain.length < 4; at = at.cause) chain.push(at)
  for (const step of chain) {
    const own = ownCode(step)
    if (own !== null) return own
  }
  // A plan busy behind a revision refusal is the busy one: it is the one worth sending again.
  for (const step of chain) if (step instanceof Error && step.name === 'PlanBusy') return 'call/busy'
  for (const step of chain) {
    const kind = codeOfKind(step)
    if (kind !== null) return kind
  }
  return otherwise
}

/** The line a refusal is about: one it carries, else the first `line <n>` its message names. */
function lineOf(error: unknown, message: string): number | null {
  for (let at: unknown = error, steps = 0; at instanceof Error && steps < 4; at = at.cause, steps += 1) {
    const line = (at as { line?: unknown }).line
    if (typeof line === 'number' && Number.isInteger(line) && line > 0) return line
  }
  const named = /\bline (\d{1,7})\b/i.exec(message)
  return named === null ? null : Number(named[1])
}

/** The words a refusal names a part of the plan by, just before its quoted id. */
const PART_WORDS = 'walls?|rooms?|doors?|windows?|openings?|floors?|items?|fixtures?|stairs?|ramps?|bays?|columns?|notes?|buildings?|flats?|zones?|patterns?|views?|site things?|grids?'
/** One quoted id, with the note a list may give it in brackets (`"k1" ("Kitchen")`), which is no id. */
const QUOTED = '"[^"\\n]{1,128}"(?:\\s*\\([^)\\n]*\\))?'
const PART_ID = new RegExp(`\\b(?:(?:${PART_WORDS}):?|id is)\\s+(${QUOTED}(?:(?:,\\s*|,?\\s+and\\s+|,?\\s+or\\s+)${QUOTED})*)`, 'gi')
const PLAIN_ID = new RegExp(ID_PATTERN)

/** The ids a message names, each once, in its order: the quoted ones after a part's word. */
function idsOf(message: string): string[] {
  const ids: string[] = []
  for (const match of message.matchAll(PART_ID)) {
    for (const quoted of match[1]!.replace(/\([^)\n]*\)/g, '').matchAll(/"([^"\n]{1,128})"/g)) {
      const id = quoted[1]!
      if (PLAIN_ID.test(id) && !ids.includes(id)) ids.push(id)
    }
  }
  return ids
}

/** The first words of a sentence that tells the caller what to do. */
const INSTRUCTION = /^(?:Pass|Use|Name|Give|Run|Call|Add|Take|Write|Read|Move|Set|Choose|Try|Ask|Put|Change|Send|Make|Start|Leave|Open|Install|Rename|Remove|Draw|Mark|Split|Join|Turn|Check|Save|Close)\b/

/** The message's own instruction: its sentences, after the first, that say what to do. */
function instructionOf(message: string): string | null {
  const sentences = message.replace(/\s+/g, ' ').trim().split(/(?<=[.:;])\s+(?=[A-Z])/)
  const told = sentences.slice(1).filter((sentence) => INSTRUCTION.test(sentence))
  return told.length === 0 ? null : told.join(' ')
}

/** The record of a refusal, from the error it was and the text it says (the error's message, or the server's wording of it). */
export function refusalRecord(error: unknown, message: string, otherwise: RefusalCodeName = 'call/refused'): RefusalRecord {
  const code = codeOf(error, otherwise)
  const own = Object.hasOwn(REFUSAL_CODES, code) ? REFUSAL_CODES[code as RefusalCodeName] : null
  return {
    code,
    message,
    line: lineOf(error, message),
    ids: idsOf(message),
    fix: instructionOf(message) ?? say('en', own?.fix ?? REFUSAL_CODES[otherwise].fix),
    retryable: own?.retryable ?? false,
  }
}
