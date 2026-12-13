/**
 * SHT-98: Grid's own construction set against the same set built from the version `--since`
 * names (`grid ci --since <version>`, `grid_ci` with `since`), sheet by sheet (`sinceCompare.ts`).
 * Both warn: a change may need them, so each names what changed and leaves it to the person.
 *
 * - `sheet/renumbered`: a sheet whose number or title changed, a sheet that came or went, or the
 *   drawings of some sheets now on others, where no drawing came or went that needs it; one line
 *   for each, with the sheets after it that moved. Where a drawing that came or went needs it (a
 *   new section), it is named only when the sheets after it moved, with that drawing as the reason.
 *   SHT-100: a sheet split or added that leaves every number before it as it was, and moves no
 *   sheet after it, is not named: the set kept its numbers, as it does after an issue.
 * - `sheet/rescaled`: a drawing printed at another scale than before, by its id, one line each.
 *
 * A sheet's drawings are read from what it prints (`../construction.ts`, `sheetDrawings`).
 */
import { joined, name, said, type Value } from '@ongrid/floorplan/messages'
import type { CiCheck, CiContext, CiSheet, CiSinceOwn } from '../context'
import { finding, fixOf, words, type CiFinding } from '../finding'
import { eventFound, scaleSaid, type SinceCounts } from './pagesSince'
import { builtSheets, sheetLabel, sheetWhere } from './sheetCommon'
import { compareSets, rescaled, type SetsCompared, type SheetSeen, type SinceEvent } from './sinceCompare'

/** A sheet as the comparison reads it, with the sheet beside. */
export interface SheetOfSet extends SheetSeen {
  readonly sheet: CiSheet
  readonly before: boolean
}

const seen = (sheets: readonly CiSheet[], before: boolean): SheetOfSet[] =>
  sheets.map((sheet, i) => ({ at: i + 1, number: sheet.number, title: sheet.title, drawings: sheet.drawings ?? [], sheet, before }))

const kept = new WeakMap<CiSinceOwn, { readonly compared: SetsCompared<SheetOfSet>; readonly after: readonly CiSheet[] }>()

/** Grid's own set compared with the one built from the earlier version, once for a check; null where either was not built. */
export function ownSince(context: CiContext): SetsCompared<SheetOfSet> | null {
  const since = context.set.since?.own
  const after = builtSheets(context)
  if (since === undefined || after === null || 'problem' in since.construction) return null
  const known = kept.get(since)
  if (known !== undefined && known.after === after) return known.compared
  const compared = compareSets(seen(since.construction.sheets, true), seen(after, false))
  kept.set(since, { compared, after })
  return compared
}

const whereOf = (sheets: readonly SheetOfSet[]): string[] => sheets.map((s) => (s.before ? `before:${sheetWhere(s.sheet)}` : sheetWhere(s.sheet)))

/**
 * SHT-100: a sheet split or added where every sheet before keeps its number and no sheet after it
 * moved: what the change needs went on numbers of its own (`A-301a`), as Grid's set holds them
 * after an issue, and nothing is renumbered.
 */
function numbersKept(event: SinceEvent<SheetOfSet>): boolean {
  if (event.kind !== 'regrouped' && event.kind !== 'came') return false
  return event.moved.length === 0 && event.group.before.every((b) => event.group.after.some((a) => a.sheet.number === b.sheet.number))
}

function renumberedFindings(compared: SetsCompared<SheetOfSet>): CiFinding[] {
  return compared.events.filter((e) => e.named && !numbersKept(e)).map((event: SinceEvent<SheetOfSet>) => {
    const about = event.group.after[0] ?? event.group.before[0]!
    return finding({
      code: 'sheet/renumbered',
      severity: 'warn',
      where: [...whereOf(event.group.after), ...whereOf(event.group.before), ...whereOf(event.moved.map((m) => m.after))],
      about: about.before ? said('ci.since.sheetBefore', { sheet: sheetLabel(about.sheet) }) : sheetLabel(about.sheet),
      found: eventFound(event, (sheets) => joinedSheets(sheets), (s) => s.sheet.number),
      fits: words(event.needs.length === 0 ? 'ci.fits.sinceKeep' : 'ci.fits.sinceInsert'),
      fix: fixOf('sheet/renumbered'),
    })
  })
}

/** Some sheets by their numbers, as a list names them. */
function joinedSheets(sheets: readonly SheetOfSet[]): Value {
  return joined(sheets.map((s) => name(s.sheet.number)), 'join.comma', 'join.and')
}

function rescaledFindings(context: CiContext, compared: SetsCompared<SheetOfSet>): CiFinding[] {
  const feet = context.display.length === 'ft-in'
  return rescaled(compared).map((pair) => finding({
    code: 'sheet/rescaled',
    severity: 'warn',
    where: [sheetWhere(pair.after.sheet.sheet), `before:${sheetWhere(pair.before.sheet.sheet)}`, pair.id],
    about: sheetLabel(pair.after.sheet.sheet),
    found: words('ci.found.sinceRescaled', {
      part: name(pair.id),
      was: scaleSaid(pair.before.drawing.scale!, feet),
      now: scaleSaid(pair.after.drawing.scale!, feet),
      before: name(pair.before.sheet.sheet.number),
    }),
    fits: words('ci.fits.sinceRescaled', { was: scaleSaid(pair.before.drawing.scale!, feet) }),
    fix: fixOf('sheet/rescaled'),
  }))
}

const printedWords = (sheet: CiSheet): string[] => sheet.printed.texts.map((t) => t.text.trim()).filter((t) => t !== '' && t !== sheet.number).sort()

/** How many sheets of Grid's own set changed, came and went: a sheet changed where its number, title, a scale on it or what it prints did. */
export function ownSinceCounts(context: CiContext): SinceCounts | null {
  const compared = ownSince(context)
  if (compared === null) return null
  const moved = new Set(rescaled(compared).map((p) => p.after.sheet))
  let changed = 0
  for (const group of compared.groups) {
    if (group.before.length === 0) continue
    if (group.before.length !== 1 || group.after.length !== 1) {
      changed += group.after.length
      continue
    }
    const [b, a] = [group.before[0]!.sheet, group.after[0]!]
    if (b.number !== a.sheet.number || b.title !== a.sheet.title || moved.has(a) || printedWords(b).join('\u0000') !== printedWords(a.sheet).join('\u0000')) changed += 1
  }
  return { changed, came: compared.sheetsCame, went: compared.sheetsWent }
}

export const sheetSinceCheck: CiCheck = {
  name: words('ci.check.sheetSince'),
  sheets: true,
  since: 'own',
  warnsOnly: true,
  run(context) {
    const compared = ownSince(context)
    if (compared === null) return []
    return [...renumberedFindings(compared), ...rescaledFindings(context, compared)]
  },
}
