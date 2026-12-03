/**
 * SHT-6: the papers and scales of a sheet at a true scale, apart from its layout, so the command
 * and the tool server can check a request without loading the drawing (`drawingSheet.ts`, a
 * chunk of its own in the built file).
 */
import { imperialScaleText, US_PAPER_NAMES, US_PAPERS, type UsPaperName } from './usPapers'

/** The papers a sheet is printed on, in millimetres, short side first (ISO 216). */
export const PAPERS = {
  A4: { width: 210, height: 297 },
  A3: { width: 297, height: 420 },
  A2: { width: 420, height: 594 },
  A1: { width: 594, height: 841 },
  A0: { width: 841, height: 1189 },
} as const
export type IsoPaperName = keyof typeof PAPERS
export const PAPER_NAMES = Object.keys(PAPERS) as IsoPaperName[]
/** SHT-38: a paper by its name, ISO or US (`usPapers.ts`). */
export type PaperName = IsoPaperName | UsPaperName
/** SHT-38: every paper a drawing may be printed on: the ISO ones, then the US ones. */
export const EVERY_PAPER: readonly PaperName[] = [...PAPER_NAMES, ...US_PAPER_NAMES]
/** SHT-38: a paper's size in millimetres, short side first. */
export const paperSize = (name: PaperName): { readonly width: number; readonly height: number } =>
  name in PAPERS ? PAPERS[name as IsoPaperName] : US_PAPERS[name as UsPaperName]

/** The scales tried, in turn, when none is asked for: 1:100 first, as the card's prototype. */
export const SCALES_TRIED = [100, 200, 500] as const
/** The scales offered when a floor does not fit: the usual ones for a building. */
export const COMMON_SCALES = [20, 25, 50, 100, 200, 250, 500, 1000] as const
/** VEW-92: the scales an agent may draw an elevation or a section at in `grid_view`, as N in 1:N. */
export const VIEW_PAPER_SCALES = [50, 100, 200] as const
/** The largest N a scale may have: 1:1000, as the DXF's sheet allows. */
export const SCALE_MAX = 1000

/** The scale as written on the sheet: `1:100`; SHT-38: an imperial one as the person reads it, `1/4" = 1'-0"`. */
export const scaleText = (scale: number): string => imperialScaleText(scale) ?? `1:${scale}`
