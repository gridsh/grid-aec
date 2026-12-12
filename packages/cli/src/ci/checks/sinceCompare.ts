/**
 * SHT-98: a set of sheets compared with the same set before a change, for the checks of a
 * composed set (`pagesSince.ts`, `pages/*`) and of Grid's own (`sheetSince.ts`, `sheet/*`). Each
 * side is a list of sheets in the set's order, each with its number, its title and the drawings
 * on it, by id (`section:A`, `plan:ground`) and the scale each prints at.
 *
 * - **A drawing** is paired with itself in the other set by its id. Where an id is on as many
 *   sheets before as after, they pair in order; where it is not, those at one scale pair first.
 *   A drawing whose id the other set has nowhere came or went with the change: it needs a sheet.
 * - **The sheets** that hold one drawing before and after are one group: one sheet before and one
 *   after is the sheet kept; one before on three after is a split, two on one a merge. A sheet with
 *   no drawing (a cover, a notes sheet) is paired by its title, else by its number.
 * - **What changed**, group by group: a group of other than one sheet on each side (`regrouped`),
 *   a sheet that came or went, a kept sheet titled otherwise (`retitled`). A kept sheet whose number
 *   changed was moved by the group before it, and is counted with it; one with no group before it
 *   was renumbered on its own (`renumbered`).
 *
 * A group that holds a drawing that came or went is needed by the change: it is named only when
 * the sheets after it moved, with the drawing as the reason. Every other group is named.
 *
 * Pure: two lists in, the groups and what changed out.
 */
import { sheetKey } from './pagesRead'
import { sameScale } from './pagesWhole'

/** A drawing on a sheet: its id, and N in 1:N of the scale it prints at; null where it has none. */
export interface DrawingSeen {
  readonly id: string
  readonly scale: number | null
}

/** A sheet of a set, as the comparison reads it. */
export interface SheetSeen {
  /** Its place in its set, from 1. */
  readonly at: number
  readonly number: string | null
  readonly title: string | null
  readonly drawings: readonly DrawingSeen[]
}

/** One drawing in both sets: the sheet and the drawing before, and after. */
export interface DrawingPair<S extends SheetSeen> {
  readonly id: string
  readonly before: { readonly sheet: S; readonly drawing: DrawingSeen }
  readonly after: { readonly sheet: S; readonly drawing: DrawingSeen }
}

/** Sheets that hold the same drawings before and after. */
export interface SheetGroup<S extends SheetSeen> {
  readonly before: readonly S[]
  readonly after: readonly S[]
}

export type SinceKind = 'regrouped' | 'came' | 'went' | 'renumbered' | 'retitled'

/** A sheet moved by a change before it: kept, and numbered otherwise. */
export interface SheetMoved<S extends SheetSeen> {
  readonly before: S
  readonly after: S
}

/** A change to the sheets: a group, what it is, the drawings that came or went with it, and the kept sheets after it that moved. */
export interface SinceEvent<S extends SheetSeen> {
  readonly kind: SinceKind
  readonly group: SheetGroup<S>
  /** The drawings, by id, that came or went with the group: what needs it. Empty where nothing does. */
  readonly needs: readonly string[]
  readonly moved: readonly SheetMoved<S>[]
  /** Whether it is named: always where nothing needs it, else only where sheets after it moved. */
  readonly named: boolean
}

export interface SetsCompared<S extends SheetSeen> {
  readonly pairs: readonly DrawingPair<S>[]
  readonly groups: readonly SheetGroup<S>[]
  readonly events: readonly SinceEvent<S>[]
  /** The drawing ids only the set after has, and only the set before. */
  readonly came: ReadonlySet<string>
  readonly went: ReadonlySet<string>
  /** How many sheets came and went: a group of one before on three after counts two that came. */
  readonly sheetsCame: number
  readonly sheetsWent: number
}

interface Seen<S extends SheetSeen> {
  readonly sheet: S
  readonly drawing: DrawingSeen
}

/** Each drawing id with every place it stands, in the set's order. */
function placesOf<S extends SheetSeen>(sheets: readonly S[]): Map<string, Seen<S>[]> {
  const out = new Map<string, Seen<S>[]>()
  for (const sheet of sheets) for (const drawing of sheet.drawings) out.set(drawing.id, [...(out.get(drawing.id) ?? []), { sheet, drawing }])
  return out
}

const oneScale = (a: number | null, b: number | null): boolean => (a === null || b === null ? a === b : sameScale(a, b))

/** The places of one id paired: in order where both sets have as many, else those at one scale first, then in order. */
function paired<S extends SheetSeen>(before: readonly Seen<S>[], after: readonly Seen<S>[]): [Seen<S>, Seen<S>][] {
  if (before.length === after.length) return before.map((b, i) => [b, after[i]!])
  const out: [Seen<S>, Seen<S>][] = []
  const used = new Set<Seen<S>>()
  const left: Seen<S>[] = []
  for (const a of after) {
    const b = before.find((one) => !used.has(one) && oneScale(one.drawing.scale, a.drawing.scale))
    if (b === undefined) left.push(a)
    else {
      used.add(b)
      out.push([b, a])
    }
  }
  for (const a of left) {
    const b = before.find((one) => !used.has(one))
    if (b === undefined) break
    used.add(b)
    out.push([b, a])
  }
  return out
}

/** A title as two sets compare it: no case, one space between words. */
const titleKey = (title: string | null): string => (title ?? '').trim().replace(/\s+/g, ' ').toLowerCase()
const numberKey = (number: string | null): string => (number === null ? '' : sheetKey(number))

/** The two sets compared: the drawings paired, the sheets grouped and what changed. */
export function compareSets<S extends SheetSeen>(before: readonly S[], after: readonly S[]): SetsCompared<S> {
  const was = placesOf(before)
  const now = placesOf(after)
  const came = new Set([...now.keys()].filter((id) => !was.has(id)))
  const went = new Set([...was.keys()].filter((id) => !now.has(id)))
  // The groups: sheets joined by what they hold, each side's sheets apart.
  const parent = new Map<S, S>()
  const root = (sheet: S): S => {
    let at = sheet
    while (parent.get(at) !== undefined && parent.get(at) !== at) at = parent.get(at)!
    return at
  }
  const join = (a: S, b: S): void => {
    const [x, y] = [root(a), root(b)]
    if (x !== y) parent.set(x, y)
  }
  for (const sheet of [...before, ...after]) parent.set(sheet, sheet)
  const pairs: DrawingPair<S>[] = []
  for (const [id, places] of was) {
    const others = now.get(id)
    if (others === undefined) continue
    const made = paired(places, others)
    for (const [b, a] of made) {
      pairs.push({ id, before: b, after: a })
      join(b.sheet, a.sheet)
    }
    // A drawing on more sheets on one side than the other: its sheets of that side with no pair go with the first that has one.
    const pairedBefore = new Set(made.map(([b]) => b))
    const pairedAfter = new Set(made.map(([, a]) => a))
    for (const b of places) if (!pairedBefore.has(b) && made.length > 0) join(b.sheet, made[0]![0].sheet)
    for (const a of others) if (!pairedAfter.has(a) && made.length > 0) join(a.sheet, made[0]![1].sheet)
  }
  // The sheets with no drawing: paired by their title, else their number.
  const bare = (sheets: readonly S[]): S[] => sheets.filter((sheet) => sheet.drawings.length === 0)
  const leftBefore = bare(before)
  const leftAfter = bare(after)
  for (const key of [(s: S): string => titleKey(s.title), (s: S): string => numberKey(s.number)]) {
    for (const a of [...leftAfter]) {
      if (key(a) === '') continue
      const b = leftBefore.find((one) => key(one) === key(a))
      if (b === undefined) continue
      join(b, a)
      leftBefore.splice(leftBefore.indexOf(b), 1)
      leftAfter.splice(leftAfter.indexOf(a), 1)
    }
  }
  const byRoot = new Map<S, { before: S[]; after: S[] }>()
  const groupOf = (sheet: S): { before: S[]; after: S[] } => {
    const r = root(sheet)
    const group = byRoot.get(r) ?? { before: [], after: [] }
    byRoot.set(r, group)
    return group
  }
  for (const sheet of before) groupOf(sheet).before.push(sheet)
  for (const sheet of after) groupOf(sheet).after.push(sheet)
  // In the order of the set after; a group that went stands where the sheet after it now stands.
  const placeOf = new Map<SheetGroup<S>, number>()
  const groups: SheetGroup<S>[] = [...byRoot.values()]
  for (const group of groups) if (group.after.length > 0) placeOf.set(group, Math.min(...group.after.map((s) => s.at)))
  for (const group of groups) {
    if (group.after.length > 0) continue
    const at = Math.min(...group.before.map((s) => s.at))
    const next = groups.filter((g) => g.after.length > 0 && g.before.length > 0 && Math.min(...g.before.map((s) => s.at)) > at).map((g) => placeOf.get(g)!)
    placeOf.set(group, (next.length === 0 ? after.length + 1 : Math.min(...next)) - 0.5)
  }
  groups.sort((a, b) => placeOf.get(a)! - placeOf.get(b)! || Math.min(...a.before.map((s) => s.at), Infinity) - Math.min(...b.before.map((s) => s.at), Infinity))
  const needsOf = (group: SheetGroup<S>): string[] => {
    const ids = new Set<string>()
    for (const sheet of group.after) for (const d of sheet.drawings) if (came.has(d.id)) ids.add(d.id)
    for (const sheet of group.before) for (const d of sheet.drawings) if (went.has(d.id)) ids.add(d.id)
    return [...ids]
  }
  interface Open { kind: SinceKind; group: SheetGroup<S>; needs: string[]; moved: SheetMoved<S>[] }
  const events: Open[] = []
  let last: Open | null = null
  for (const group of groups) {
    const one = group.before.length === 1 && group.after.length === 1
    if (!one) {
      const kind: SinceKind = group.before.length === 0 ? 'came' : group.after.length === 0 ? 'went' : 'regrouped'
      last = { kind, group, needs: needsOf(group), moved: [] }
      events.push(last)
      continue
    }
    const [b, a] = [group.before[0]!, group.after[0]!]
    if (titleKey(b.title) !== titleKey(a.title)) {
      last = { kind: 'retitled', group, needs: needsOf(group), moved: [] }
      events.push(last)
      continue
    }
    if (numberKey(b.number) === numberKey(a.number)) continue
    if (last !== null) {
      last.moved.push({ before: b, after: a })
      continue
    }
    last = { kind: 'renumbered', group, needs: needsOf(group), moved: [] }
    events.push(last)
  }
  const sheetsCame = groups.reduce((sum, g) => sum + Math.max(0, g.after.length - g.before.length), 0)
  const sheetsWent = groups.reduce((sum, g) => sum + Math.max(0, g.before.length - g.after.length), 0)
  return {
    pairs,
    groups,
    events: events.map((e) => ({ ...e, named: e.needs.length === 0 || e.moved.length > 0 })),
    came,
    went,
    sheetsCame,
    sheetsWent,
  }
}

/** Each drawing in both sets that prints at another scale now, in the order of the set after. */
export function rescaled<S extends SheetSeen>(compared: SetsCompared<S>): DrawingPair<S>[] {
  return compared.pairs
    .filter((p) => p.before.drawing.scale !== null && p.after.drawing.scale !== null && !sameScale(p.before.drawing.scale, p.after.drawing.scale))
    .sort((a, b) => a.after.sheet.at - b.after.sheet.at)
}
