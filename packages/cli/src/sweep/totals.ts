/**
 * CMD-124: a sweep's totals, one row a variant, and the table they make. Each written plan is
 * measured by `optionRow`, as `grid_compare` measures options, so the two never disagree. A row
 * Grid refused keeps its values and its problem, and no figures.
 */
import type { FloorPlan } from '@ongrid/floorplan/geometry'
import type { Table, TableCell } from '../export/table'
import { optionRow } from '../quantities/compare'
import { surveyPlan } from '../quantities/survey'

/** The figures of one variant written. Areas in square metres, shares 0 to 1. */
export interface SweepFigures {
  readonly rooms: number
  readonly bedrooms: number
  readonly net: number
  readonly grossInternal: number | null
  readonly grossExternal: number | null
  readonly netToGross: number | null
  readonly circulationShare: number | null
  /** What grid_check lists for the plan written: the record's count. */
  readonly toLookAt: number
}

/** One row of the table: the variant, its values, and its figures or the problem it was refused with. */
export interface SweepTotal {
  readonly variant: string
  /** The plan written, from the project folder; null when the row was refused. */
  readonly file: string | null
  readonly values: Readonly<Record<string, string>>
  readonly figures: SweepFigures | null
  readonly problem: string | null
}

/** The figure columns, in the table's order. */
export const FIGURE_COLUMNS = ['rooms', 'bedrooms', 'net', 'grossInternal', 'grossExternal', 'netToGross', 'circulationShare', 'toLookAt'] as const satisfies readonly (keyof SweepFigures)[]

const twoPlaces = (value: number): number => Math.round(value * 100) / 100
const orNull = (value: number | null, round: (value: number) => number): number | null => (value === null ? null : round(value))

/** A plan's figures, as written; `toLookAt` is what the write counted. */
export function sweepFigures(plan: FloorPlan, toLookAt: number): SweepFigures {
  const row = optionRow('', surveyPlan(plan))
  const share = (value: number): number => Math.round(value * 1000) / 1000
  return {
    rooms: row.rooms,
    // CMD-126 leaves a plan that is no home without a bedroom count: none counted.
    bedrooms: row.bedrooms ?? 0,
    net: twoPlaces(row.net),
    grossInternal: orNull(row.grossInternal, twoPlaces),
    grossExternal: orNull(row.grossExternal, twoPlaces),
    netToGross: orNull(row.netToGross, share),
    circulationShare: orNull(row.circulationShare, share),
    toLookAt,
  }
}

/** The table of a sweep: variant, file, each placeholder, each figure, and the problem. */
export function sweepTable(placeholders: readonly string[], totals: readonly SweepTotal[]): Table {
  const header = ['variant', 'file', ...placeholders, ...FIGURE_COLUMNS, 'problem']
  const rows = totals.map((total): TableCell[] => [
    total.variant,
    total.file,
    ...placeholders.map((name) => {
      const value = total.values[name] ?? null
      // A value that is a plain number goes in as one, so a spreadsheet can sort and chart it.
      return value !== null && /^-?\d+(\.\d+)?$/.test(value) ? Number(value) : value
    }),
    ...FIGURE_COLUMNS.map((column) => total.figures?.[column] ?? null),
    total.problem,
  ])
  return { header, rows }
}
