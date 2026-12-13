/**
 * QAR-24: one unit on each sheet, the plan's (`sheet/unit-mixed`). Every figure a sheet prints
 * with its unit, and every unit a column's heading names, is in the plan's display: its lengths in
 * its length unit (metres, centimetres, millimetres, feet and inches, shaku or ken), its areas in
 * its area unit. A sheet that writes a length in another unit fails, naming the units and a figure
 * in each.
 *
 * FIX-12: a types or details sheet of a metric plan states its own unit, millimetres, in a line of
 * Grid's (`sheet/set/sheetUnit.ts`), and is held to that unit for its lengths in place of the plan's;
 * its areas stay the plan's. A sheet that states none is held to the plan's, as before.
 *
 * A drawing's scale (`1:100`, `1/4" = 1'-0"`) and the scale bar's figures are no lengths of the
 * building, and are left out; so is an angle's minute (`90°00′`), which is no foot.
 */
import { joined, name, said, type Value } from '@ongrid/floorplan/messages'
import { shownAreaUnit, statedDisplay } from '@ongrid/floorplan/types/units'
import type { PrintedText } from '../../sheet/set/printed'
import { SHEET_UNIT_FAMILIES, SHEET_UNIT_PART, statesMillimetres } from '../../sheet/set/sheetUnit'
import type { CiCheck, CiSheet } from '../context'
import { finding, fixOf, words, type CiFinding } from '../finding'
import { builtSheets, sheetLabel, sheetWhere } from './sheetCommon'

/** A unit as a sheet writes it, by what it measures. */
interface Unit { readonly of: 'length' | 'area'; readonly unit: string }

/** The words of the parts that print a scale, not a length of the building. */
const SCALE_PARTS = new Set(['scale-bar'])

/** A drawing's scale, written either way: `1:100`, `1/4" = 1'-0"`, `1" = 20'`. */
const SCALE = /\d+(?:\/\d+)?"\s*=\s*\d+'(?:-\d+(?:\s\d+\/\d+)?")?|\b1\s?:\s?\d+\b/g

/** An area figure and its unit, or a unit named in a heading: `12.40 m²`, `133.5 sq ft`, `(m²)`. */
const AREA = /(?:\d\s?|\()(m²|m2|sq ft|ft²|tsubo|jo|坪|畳)(?![\p{L}\d])/gu
/** A length figure and its metric or Japanese unit, or the unit named in a heading: `2.40 m`, `900 mm`, `(mm)`. */
const LENGTH = /(?:\d\s?|\()(mm|cm|m|shaku|ken|尺|間)(?![\p{L}\d²])/gu
/** A length in feet and inches: `7'-10"`, `48"`, `3/4"`, `12'`. */
const FEET = /\d+'(?:-\d+(?:\s\d+\/\d+)?")?|\d+(?:\s\d+\/\d+)?"|\d+\/\d+"/g

/** The same unit by its other spellings. */
const SAME: Readonly<Record<string, string>> = { m2: 'm²', 'ft²': 'sq ft', 坪: 'tsubo', 畳: 'jo', 尺: 'shaku', 間: 'ken' }

/** The units a text writes its figures in. */
export function unitsIn(text: string): Unit[] {
  const plain = text.replace(SCALE, ' ')
  const out: Unit[] = []
  for (const m of plain.matchAll(AREA)) out.push({ of: 'area', unit: SAME[m[1]!] ?? m[1]! })
  for (const m of plain.matchAll(LENGTH)) out.push({ of: 'length', unit: SAME[m[1]!] ?? m[1]! })
  if (FEET.test(plain)) out.push({ of: 'length', unit: 'ft-in' })
  FEET.lastIndex = 0
  return out
}

/** The plan's units as a sheet writes them. */
export interface PlannedUnits { readonly length: string; readonly area: string }

/** The plan's units as a sheet writes them. SHT-90: a composed set's pages are held to them too. */
export function plannedUnits(sheetsPlan: { readonly display?: Parameters<typeof statedDisplay>[0] | undefined }): PlannedUnits {
  const display = statedDisplay(sheetsPlan.display ?? {})
  const area = shownAreaUnit(display)
  return { length: display.length, area: area === 'm2' ? 'm²' : area === 'ft2' ? 'sq ft' : area }
}

/** A unit for a line: feet and inches by its name, the rest as written. */
export const unitSaid = (unit: string): Value => (unit === 'ft-in' ? said('ci.unit.feet') : unit)

/**
 * The units other than the plan's that the texts write, each with the first text that writes it,
 * as a line names them; null when every figure is in the plan's units. SHT-90: a composed set's
 * pages are read by it too.
 */
export function otherUnits(texts: readonly string[], planned: PlannedUnits): Value | null {
  const other = new Map<string, { unit: Unit; texts: string[] }>()
  for (const text of texts) {
    for (const unit of unitsIn(text)) {
      if (unit.unit === (unit.of === 'length' ? planned.length : planned.area)) continue
      const key = `${unit.of}:${unit.unit}`
      const kept = other.get(key)
      if (kept === undefined) other.set(key, { unit, texts: [text] })
      else if (!kept.texts.includes(text)) kept.texts.push(text)
    }
  }
  if (other.size === 0) return null
  return joined([...other.values()].map(({ unit, texts: written }) => said('ci.unit.in', { unit: unitSaid(unit.unit), text: name(written[0]!) })), 'join.comma', 'join.and')
}

/**
 * FIX-12: whether a sheet states its own length unit: a types or details sheet of a metric plan
 * that carries Grid's own line saying its thicknesses and dimensions are in millimetres. The line
 * is told by its part name, which no words file can give a text, and by the sheet's family, so a
 * line the person wrote, or one on another sheet, states nothing.
 */
export function statesUnit(sheet: CiSheet, planned: PlannedUnits): boolean {
  return SHEET_UNIT_FAMILIES.has(sheet.family) && statesMillimetres(planned) && (sheet.printed.texts as readonly PrintedText[]).some((text) => text.parts[0] === SHEET_UNIT_PART)
}

function mixed(sheet: CiSheet, plans: PlannedUnits): CiFinding[] {
  const stated = statesUnit(sheet, plans)
  const planned: PlannedUnits = stated ? { ...plans, length: 'mm' } : plans
  const texts = (sheet.printed.texts as readonly PrintedText[]).filter((text) => !text.parts.some((part) => SCALE_PARTS.has(part))).map((text) => text.text)
  const units = otherUnits(texts, planned)
  if (units === null) return []
  return [
    finding({
      code: 'sheet/unit-mixed',
      severity: 'fail',
      where: [sheetWhere(sheet)],
      about: sheetLabel(sheet),
      found: words('ci.found.unitMixed', { units }),
      fits: words(stated ? 'ci.fits.unitMixed.stated' : 'ci.fits.unitMixed', { length: unitSaid(planned.length), area: unitSaid(planned.area) }),
      fix: fixOf('sheet/unit-mixed'),
    }),
  ]
}

export const sheetUnitsCheck: CiCheck = {
  name: words('ci.check.sheetUnits'),
  sheets: true,
  run(context) {
    const sheets = builtSheets(context)
    const built = context.set.construction
    if (sheets === null || built === undefined || 'problem' in built) return []
    const planned = plannedUnits(built.plan)
    return sheets.flatMap((sheet) => mixed(sheet, planned))
  },
}
