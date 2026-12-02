/**
 * CMD-90: one take-off table across several plans (the sizes of a design, or any plans), a
 * column per plan, and the difference between two such tables, row by row and plan by plan.
 *
 * Every figure is one the take-off already gives (`planTakeoff`, `wallTypeRuns`), measured the
 * same way, so a size's column reads as `grid_takeoff` reads that plan; the doors and windows are
 * counted by their type and size, else by kind and size, so a type made wider moves its count
 * from one row to the next. Rows are in one order whatever the plans' order;
 * a row a plan has none of reads 0 there. Pure: plans in, rows out.
 */
import { openingTypeOf, type FloorPlan } from '@ongrid/floorplan/geometry'
import { planTakeoff } from '../quantities/takeoff'
import { wallTypeRuns } from '../quantities/finishes'
import { surveyPlan } from '../quantities/survey'

/** A row's figure: metres, square metres or a count. */
export type RowUnit = 'm' | 'm2' | 'count'

export interface TableRow {
  /** Stable across plans and calls: what the difference pairs rows by. */
  readonly key: string
  readonly label: string
  readonly unit: RowUnit
  /** One per plan, in the table's order; 0 where the plan has none. */
  readonly values: readonly number[]
}

export interface SizesTable {
  /** The plans' labels, a column each. */
  readonly columns: readonly string[]
  readonly rows: readonly TableRow[]
}

export interface RowChange {
  readonly key: string
  readonly label: string
  readonly unit: RowUnit
  readonly column: string
  readonly before: number
  readonly after: number
  readonly change: number
}

/** A figure as the table holds it: to the centimetre or square centimetre, a count whole. */
const held = (value: number): number => Math.round(value * 100) / 100

const WALL_KIND_ORDER = ['exterior', 'separating', 'interior', 'partition', 'garden'] as const

/** The rows of one plan, by key, in the order they are made. */
function planRows(plan: FloorPlan): Map<string, Omit<TableRow, 'values'> & { readonly value: number }> {
  const survey = surveyPlan(plan)
  const takeoff = planTakeoff(survey)
  const rows = new Map<string, Omit<TableRow, 'values'> & { value: number }>()
  const add = (key: string, label: string, unit: RowUnit, value: number): void => {
    const was = rows.get(key)
    rows.set(key, { key, label, unit, value: held((was?.value ?? 0) + value) })
  }
  add('floor', 'Floor area (net)', 'm2', takeoff.totals.floorArea)
  add('ceiling', 'Ceiling', 'm2', takeoff.totals.ceiling)
  add('skirting', 'Skirting', 'm', takeoff.totals.skirting)
  add('wall-face', 'Wall face to finish', 'm2', takeoff.totals.wallFace)
  for (const run of [...takeoff.walls].sort((a, b) => WALL_KIND_ORDER.indexOf(a.kind) - WALL_KIND_ORDER.indexOf(b.kind))) {
    add(`walls:${run.kind}:gross`, `Walls, ${run.kind}, gross`, 'm', run.gross)
    add(`walls:${run.kind}:net`, `Walls, ${run.kind}, net of openings`, 'm', run.net)
  }
  for (const run of wallTypeRuns(survey)) {
    add(`wall-type:${run.type}:length`, `Wall type ${run.type} (${run.name}), length`, 'm', run.gross)
    add(`wall-type:${run.type}:face`, `Wall type ${run.type} (${run.name}), face`, 'm2', run.face)
  }
  for (const opening of survey.plan.openings) {
    const type = openingTypeOf(survey.plan, opening)
    const kind = opening.kind === undefined ? '' : `, ${opening.kind}`
    const size = `${opening.width.toFixed(2)} x ${opening.height.toFixed(2)}${opening.type === 'window' ? `, sill ${opening.sill.toFixed(2)}` : ''}`
    if (type !== null) add(`${opening.type}-type:${type.id}:${size}`, `${opening.type === 'door' ? 'Door' : 'Window'} type ${type.id} (${type.name}), ${size}`, 'count', 1)
    else add(`${opening.type}:${opening.kind ?? ''}:${size}`, `${opening.type === 'door' ? 'Door' : opening.type === 'window' ? 'Window' : 'Opening'}${kind}, ${size}`, 'count', 1)
  }
  let slab = 0
  let roof = 0
  for (const floor of takeoff.envelope.floors) {
    slab += floor.slab?.area ?? 0
    roof += floor.roof?.slopeArea ?? floor.roof?.area ?? 0
  }
  add('slab', 'Slab (assumed from the outline)', 'm2', slab)
  add('roof', 'Roof (assumed from the outline)', 'm2', roof)
  return rows
}

/** The table of the plans given, a column each, labelled as given. */
export function sizesTable(plans: readonly { readonly label: string; readonly plan: FloorPlan }[]): SizesTable {
  const each = plans.map((p) => planRows(p.plan))
  const order: string[] = []
  const first = new Map<string, Omit<TableRow, 'values'>>()
  for (const rows of each) {
    for (const row of rows.values()) {
      if (first.has(row.key)) continue
      first.set(row.key, { key: row.key, label: row.label, unit: row.unit })
      order.push(row.key)
    }
  }
  // The fixed rows in their order first, then walls, wall types, doors and windows by key.
  const rank = (key: string): number => (['floor', 'ceiling', 'skirting', 'wall-face'].includes(key) ? 0 : key.startsWith('walls:') ? 1 : key.startsWith('wall-type:') ? 2 : key === 'slab' || key === 'roof' ? 5 : key.startsWith('door') ? 3 : 4)
  const sorted = order.map((key, i) => ({ key, i })).sort((a, b) => rank(a.key) - rank(b.key) || (rank(a.key) >= 3 && rank(a.key) <= 4 ? (a.key < b.key ? -1 : a.key > b.key ? 1 : 0) : a.i - b.i))
  return {
    columns: plans.map((p) => p.label),
    rows: sorted.map(({ key }) => ({ ...first.get(key)!, values: each.map((rows) => rows.get(key)?.value ?? 0) })),
  }
}

/**
 * The rows whose figure differs between two tables, for each column both hold (by label). A row
 * one table lacks reads 0 there; a column only one table holds is left out.
 */
export function tableDifference(before: SizesTable, after: SizesTable): RowChange[] {
  const was = new Map(before.rows.map((row) => [row.key, row] as const))
  const keys = [...after.rows.map((row) => row.key), ...before.rows.map((row) => row.key).filter((key) => !after.rows.some((row) => row.key === key))]
  const out: RowChange[] = []
  for (const key of keys) {
    const now = after.rows.find((row) => row.key === key)
    const then = was.get(key)
    const row = now ?? then!
    for (const [i, column] of after.columns.entries()) {
      const j = before.columns.indexOf(column)
      if (j < 0) continue
      const b = then?.values[j] ?? 0
      const a = now?.values[i] ?? 0
      if (held(a) === held(b)) continue
      out.push({ key, label: row.label, unit: row.unit, column, before: b, after: a, change: held(a - b) })
    }
  }
  return out
}

const UNIT_WORD: Readonly<Record<RowUnit, string>> = { m: 'm', m2: 'm²', count: '' }

/** A figure as the table writes it. */
function figure(value: number, unit: RowUnit): string {
  return unit === 'count' ? String(value) : value.toFixed(2)
}

/** The table as text: a header of the plans, then a line per row, its unit after its label. */
export function tableLines(table: SizesTable): string[] {
  const head = ['', ...table.columns]
  const body = table.rows.map((row) => [`${row.label}${row.unit === 'count' ? '' : ` (${UNIT_WORD[row.unit]})`}`, ...row.values.map((v) => figure(v, row.unit))])
  const widths = head.map((_, i) => Math.max(...[head, ...body].map((line) => line[i]!.length)))
  const line = (cells: readonly string[]): string => cells.map((cell, i) => (i === 0 ? cell.padEnd(widths[i]!) : cell.padStart(widths[i]!))).join(' | ').trimEnd()
  return [line(head), ...body.map(line)]
}

/** The difference as text: one line per row and plan that changed. */
export function differenceLines(changes: readonly RowChange[]): string[] {
  return changes.map((c) => `${c.column}: ${c.label} ${figure(c.before, c.unit)} → ${figure(c.after, c.unit)}${c.unit === 'count' ? '' : ` ${UNIT_WORD[c.unit]}`} (${c.change > 0 ? '+' : ''}${figure(c.change, c.unit)}).`)
}
