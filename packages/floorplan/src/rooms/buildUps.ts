/**
 * WRT-120: a plan's build-ups (C35, SHT-65) written in rooms text and read back, one line each:
 *
 *   buildup <id> ["<name>"] [walls <wall id> ...] [slabs <floor> ...] [roofs <floor> ...]
 *       layers <material> <thickness> [<kind>], <material> <thickness> [<kind>], ...
 *
 * The layers come last and are parted by commas: a layer is its material (one word, or in quotes),
 * its thickness (a length, with its unit when written) and its kind when it states one (`solid`,
 * `cavity`, `insulation`, `screed`, `covering`, `membrane`). A wall's run from its outside face in,
 * a slab's and a roof's from the top down. `walls` names walls by the plan's ids, as `mark wall`
 * does; `slabs` and `roofs` name floors by id: the floor's `slabBuildUp` and `roofBuildUp`. With no
 * name, the id is the name.
 *
 * The parts are set on the plan once it is written (`finish`). A wall or floor the plan does not
 * have is refused with the ids nearest, as is a part two lines name, so nothing is dropped unseen.
 * The plan's check still says when a part and its layers disagree (`plan/build-up-thickness`).
 *
 * A text that writes no build-up line leaves a plan file's as they are when written over it
 * (`keptBuildUps`), with each wall's and floor's reference, as a text with no stair line leaves
 * the file's stairs.
 *
 * Pure: words in, the plan's `buildUps` and references out; a plan in, its lines out.
 */
import { BUILD_UP_LAYER_KINDS, BuildUpSchema, type BuildUp, type BuildUpLayer, type FloorPlan } from '../types/floorplan'
import { likelyMeant } from '../types/nearest'
import { english, joined, said, type Said } from '../messages/say'
import { metres, numberOf, PLAIN_METRES, quotedWordsOf, RoomsStop, type LineWord, type PlainNumbers } from './words'

/** The first word of the lines this file reads. */
export const BUILD_UP_LINE_WORDS: readonly string[] = ['buildup']

/** A build-up line's form, as its refusals show it. */
export const BUILD_UP_LINE_FORM = 'buildup <id> ["<name>"] [walls <wall id> ...] [slabs <floor> ...] [roofs <floor> ...] layers <material> <thickness> [<kind>], ...'

/** The words that start a list of the parts a build-up line names, and what each sets. */
const PART_WORDS = { walls: 'wall', slabs: 'slab', roofs: 'roof' } as const
type PartWord = keyof typeof PART_WORDS
type BuiltPart = (typeof PART_WORDS)[PartWord]
const isPartWord = (word: string): word is PartWord => Object.hasOwn(PART_WORDS, word)
type LayerKind = (typeof BUILD_UP_LAYER_KINDS)[number]
const isKind = (word: string): word is LayerKind => (BUILD_UP_LAYER_KINDS as readonly string[]).includes(word)

const stop = (code: string, at: number, sentence: Said): never => {
  throw new RoomsStop(code, english(sentence), at > 0 ? at : null)
}

/** One build-up line read: the build-up and the parts it names, by id. */
export interface BuildUpLine {
  readonly buildUp: BuildUp
  readonly walls: readonly string[]
  readonly slabs: readonly string[]
  readonly roofs: readonly string[]
}

/** The line without its comment, and where its layers start: after the first `layers` written outside quotes. */
function layersTail(line: string): string | null {
  let quote: string | null = null
  // A word with a quote in it is a name, never the word `layers`.
  let word = ''
  let named = false
  for (let i = 0; i <= line.length; i++) {
    const c = line[i] ?? ' '
    if (quote !== null) {
      if (c === quote) quote = null
      continue
    }
    if (c === '"' || c === "'") {
      quote = c
      named = true
      continue
    }
    if (c === '#') return null
    if (c === ' ' || c === '\t' || i === line.length) {
      if (!named && word.toLowerCase() === 'layers') return line.slice(i)
      word = ''
      named = false
      continue
    }
    word += c
  }
  return null
}

/** The layers' words, parted at each comma written outside quotes and followed by a space or the end (a decimal comma has none). */
export function layerPieces(tail: string): string[] {
  const pieces: string[] = []
  let quote: string | null = null
  let piece = ''
  for (let i = 0; i < tail.length; i++) {
    const c = tail[i]!
    if (quote !== null) {
      if (c === quote) quote = null
    } else if (c === '"' || c === "'") quote = c
    else if (c === '#') break
    else if (c === ',' && /^\s|^$/.test(tail.slice(i + 1, i + 2))) {
      pieces.push(piece)
      piece = ''
      continue
    }
    piece += c
  }
  pieces.push(piece)
  return pieces
}

/** Whether a word reads as a length, so a material word written so is taken for the next layer's thickness. */
function isLength(word: string, plain: PlainNumbers): boolean {
  try {
    numberOf(word, 0, plain)
    return true
  } catch {
    return false
  }
}

/** One layer's words: its material, its thickness and its kind when it states one. */
function layerOf(words: readonly LineWord[], at: number, plain: PlainNumbers): Record<string, unknown> {
  const refuse = (): never => stop('rooms/syntax', at, said('rooms.buildUp.layer', { line: at, words: words.map((w) => w.text).join(' '), kinds: joined(BUILD_UP_LAYER_KINDS, 'join.comma') }))
  let end = words.length
  const last = words[end - 1]
  const kind = last !== undefined && !last.quoted && isKind(last.text) ? last.text : undefined
  if (kind !== undefined) end--
  const thick = words[end - 1]
  if (thick === undefined || thick.quoted || end < 2) return refuse()
  const material = words.slice(0, end - 1)
  if (material.some((w) => !w.quoted && isLength(w.text, plain))) return refuse()
  let thickness: number
  try {
    thickness = numberOf(thick.text, at, plain)
  } catch {
    return refuse()
  }
  return { material: material.map((w) => w.text).join(' '), thickness, ...(kind === undefined ? {} : { kind }) }
}

/** One build-up line read, `buildup` first. Refused with its form, or with the schema's reason. */
export function buildUpOfLine(line: string, at = 0, plain: PlainNumbers = PLAIN_METRES): BuildUpLine {
  const usage = (): never => stop('rooms/syntax', at, said('rooms.buildUp.usage', { line: at, form: BUILD_UP_LINE_FORM }))
  const words = quotedWordsOf(line, at)
  const tail = layersTail(line)
  const head = words.slice(0, words.findIndex((w) => !w.quoted && w.text.toLowerCase() === 'layers'))
  if (tail === null || head.length < 2 || head[0]!.text !== 'buildup' || head[1]!.quoted || isPartWord(head[1]!.text)) return usage()
  const id = head[1]!.text
  let k = 2
  const name = head[k]?.quoted === true ? head[k++]!.text : id
  const parts: Record<PartWord, string[]> = { walls: [], slabs: [], roofs: [] }
  let list: PartWord | null = null
  for (; k < head.length; k++) {
    const w = head[k]!
    if (!w.quoted && isPartWord(w.text) && parts[w.text].length === 0) list = w.text
    else if (list === null) return usage()
    else parts[list].push(w.text)
  }
  if (list !== null && parts[list].length === 0) return usage()
  const pieces = layerPieces(tail).map((piece) => quotedWordsOf(piece, at))
  if (pieces.some((piece) => piece.length === 0)) return usage()
  const read = BuildUpSchema.safeParse({ id, name, layers: pieces.map((piece) => layerOf(piece, at, plain)) })
  if (!read.success) {
    const issue = read.error.issues[0]!
    return stop('rooms/syntax', at, said('rooms.buildUp.schema', { line: at, id, why: `${issue.path.length === 0 ? '' : `${issue.path.join('.')} `}${issue.message}` }))
  }
  return { buildUp: read.data, walls: parts.walls, slabs: parts.slabs, roofs: parts.roofs }
}

// ---------------------------------------------------------------------------------------------
// Read back

/** A word as a build-up line writes it: a material or a name always in quotes, so its capitals and spaces stay. */
const quoted = (text: string): string => (text.includes('"') ? `'${text}'` : `"${text}"`)

/** A thickness as the line writes it: to four decimals when that is the thickness, else in full. */
const thicknessWord = (value: number): string => (Number(metres(value)) === value ? metres(value) : String(value))

const layerWords = (layer: BuildUpLayer): string => [quoted(layer.material), thicknessWord(layer.thickness), ...(layer.kind === undefined ? [] : [layer.kind])].join(' ')

/** The plan's build-ups as rooms text writes them: a line each, in order, with the walls and floors that name it; nothing when it has none. */
export function buildUpLines(plan: Pick<FloorPlan, 'buildUps' | 'walls' | 'floors'>): string[] {
  return (plan.buildUps ?? []).map((b) => {
    const walls = plan.walls.filter((w) => w.buildUp === b.id).map((w) => w.id)
    const slabs = (plan.floors ?? []).filter((f) => f.slabBuildUp === b.id).map((f) => f.id)
    const roofs = (plan.floors ?? []).filter((f) => f.roofBuildUp === b.id).map((f) => f.id)
    const named = (word: PartWord, ids: readonly string[]): string[] => (ids.length === 0 ? [] : [word, ...ids])
    return ['buildup', b.id, quoted(b.name), ...named('walls', walls), ...named('slabs', slabs), ...named('roofs', roofs), 'layers', b.layers.map(layerWords).join(', ')].join(' ')
  })
}

/** The walls and floors of a plan stripped of the build-ups they name: what a text that writes no build-up line holds of them. */
export function withoutBuildUps<T extends Pick<FloorPlan, 'walls' | 'floors' | 'buildUps'>>(plan: T): T {
  const without = <P extends object>(part: P, keys: readonly string[]): P => Object.fromEntries(Object.entries(part).filter(([key]) => !keys.includes(key))) as P
  return {
    ...without(plan, ['buildUps']),
    walls: plan.walls.map((w) => (w.buildUp === undefined ? w : without(w, ['buildUp']))),
    ...(plan.floors === undefined ? {} : { floors: plan.floors.map((f) => without(f, ['slabBuildUp', 'roofBuildUp'])) }),
  } as T
}

/** Whether a plan holds any build-up or names one on a wall or floor. */
export const hasBuildUps = (plan: Pick<FloorPlan, 'walls' | 'floors' | 'buildUps'>): boolean =>
  (plan.buildUps ?? []).length > 0 || plan.walls.some((w) => w.buildUp !== undefined) || (plan.floors ?? []).some((f) => f.slabBuildUp !== undefined || f.roofBuildUp !== undefined)

/**
 * A plan written from rooms text that writes no build-up line, over a file that had build-ups:
 * each wall and floor the text writes with the id of one that named a build-up names it again. The
 * file's `buildUps` list stays as the file has it (the writer keeps what the text does not write).
 * The plan as it is when the text writes a build-up line or the file names none.
 */
export function keptBuildUps<T extends Pick<FloorPlan, 'walls' | 'floors' | 'buildUps'>>(before: Pick<FloorPlan, 'walls' | 'floors' | 'buildUps'>, plan: T): T {
  if (plan.buildUps !== undefined || !hasBuildUps(before)) return plan
  const walls = new Map(before.walls.flatMap((w) => (w.buildUp === undefined ? [] : [[w.id, w.buildUp] as const])))
  const floors = new Map((before.floors ?? []).map((f) => [f.id, f] as const))
  return {
    ...plan,
    walls: plan.walls.map((w) => (w.buildUp === undefined && walls.has(w.id) ? { ...w, buildUp: walls.get(w.id)! } : w)),
    ...(plan.floors === undefined
      ? {}
      : {
          floors: plan.floors.map((f) => {
            const was = floors.get(f.id)
            return was === undefined ? f : { ...f, ...(was.slabBuildUp === undefined || f.slabBuildUp !== undefined ? {} : { slabBuildUp: was.slabBuildUp }), ...(was.roofBuildUp === undefined || f.roofBuildUp !== undefined ? {} : { roofBuildUp: was.roofBuildUp }) }
          }),
        }),
  }
}

// ---------------------------------------------------------------------------------------------
// The build-ups of one text

/** A note on the lines, as the compiler records its others. */
export interface BuildUpNote {
  readonly code: string
  readonly line: number | null
  readonly message: string
}

type Written = { buildUps?: BuildUp[]; walls: Array<{ id: string; buildUp?: string }>; floors?: Array<{ id: string; slabBuildUp?: string; roofBuildUp?: string }> }

/** The build-up lines of one rooms text, set on the plan's walls and floors once it is written (`finish`). */
export class BuildUpLines {
  private readonly entries: Array<BuildUpLine & { readonly line: number }> = []

  get written(): boolean {
    return this.entries.length > 0
  }

  /** A build-up line, as written (its words with their quotes). */
  read(text: string, at: number, plain: PlainNumbers): void {
    const read = buildUpOfLine(text, at, plain)
    const first = this.entries.find((e) => e.buildUp.id === read.buildUp.id)
    if (first !== undefined) stop('rooms/duplicate-id', at, said('rooms.buildUp.twice', { line: at, id: read.buildUp.id, first: first.line }))
    this.entries.push({ ...read, line: at })
  }

  /** The plan's `buildUps`, and each wall and floor a line names given its build-up; a problem for each part the plan does not have or two lines name. */
  finish(plan: Written): BuildUpNote[] {
    if (this.entries.length === 0) return []
    const problems: BuildUpNote[] = []
    const walls = new Map(plan.walls.map((w) => [w.id, w]))
    const floors = new Map((plan.floors ?? []).map((f) => [f.id, f]))
    const given = new Map<string, string>()
    const named = (part: BuiltPart, id: string, entry: BuildUpLine & { readonly line: number }, known: readonly string[]): boolean => {
      const key = `${part} ${id}`
      const other = given.get(key)
      if (other !== undefined) {
        problems.push({ code: 'rooms/syntax', line: entry.line, message: english(said('rooms.buildUp.partTwice', { line: entry.line, part, name: id, id: entry.buildUp.id, other })) })
        return false
      }
      if (!known.includes(id)) {
        const nearest = likelyMeant(id, known)
        const values = { line: entry.line, id: entry.buildUp.id, part, name: id }
        problems.push({ code: part === 'wall' ? 'rooms/syntax' : 'rooms/unknown-floor', line: entry.line, message: english(nearest === null ? said('rooms.buildUp.noPart', values) : said('rooms.buildUp.noPart.nearest', { ...values, nearest })) })
        return false
      }
      given.set(key, entry.buildUp.id)
      return true
    }
    const wallIds = [...walls.keys()]
    const floorIds = [...floors.keys()]
    for (const entry of this.entries) {
      for (const id of entry.walls) if (named('wall', id, entry, wallIds)) walls.get(id)!.buildUp = entry.buildUp.id
      for (const id of entry.slabs) if (named('slab', id, entry, floorIds)) floors.get(id)!.slabBuildUp = entry.buildUp.id
      for (const id of entry.roofs) if (named('roof', id, entry, floorIds)) floors.get(id)!.roofBuildUp = entry.buildUp.id
    }
    plan.buildUps = this.entries.map((e) => e.buildUp)
    return problems
  }
}
