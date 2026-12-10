/**
 * SHT-38: the papers and scales of a drawing for a person who works in feet and inches, apart
 * from the layout (`drawingSheet.ts`) and the ISO papers (`drawingPapers.ts`), which read them
 * through small hooks.
 *
 * Every imperial scale is a whole 1:N underneath (`1/4" = 1'-0"` is 1:48): the layout, the pen
 * sets and the files only ever see N. How N is written is decided here, by the scales below.
 */
import { tolerance } from '@ongrid/floorplan/geometry/tolerances'
import { LengthRefused, readLength } from '@ongrid/floorplan/types/units'

/** Exact by definition: an inch is 25.4 mm. */
const INCH_MM = 25.4
const FOOT_M = (12 * INCH_MM) / 1000

const inches = (width: number, height: number) => ({ width: width * INCH_MM, height: height * INCH_MM })

/** The US papers, in millimetres, short side first: the office sizes and the architectural (ARCH) series. */
export const US_PAPERS = {
  Letter: inches(8.5, 11),
  Legal: inches(8.5, 14),
  Tabloid: inches(11, 17),
  'ARCH A': inches(9, 12),
  'ARCH B': inches(12, 18),
  'ARCH C': inches(18, 24),
  'ARCH D': inches(24, 36),
  'ARCH E': inches(36, 48),
  // SHT-66: the ANSI series a US construction set is printed on (ANSI A is Letter, ANSI B Tabloid).
  'ANSI A': inches(8.5, 11),
  'ANSI B': inches(11, 17),
  'ANSI C': inches(17, 22),
  'ANSI D': inches(22, 34),
  'ANSI E': inches(34, 44),
} as const
export type UsPaperName = keyof typeof US_PAPERS
export const US_PAPER_NAMES = Object.keys(US_PAPERS) as UsPaperName[]

/** The US papers a drawing tries, smallest first, when none is asked for: the ones offices print on. */
export const US_PAPERS_TRIED: readonly UsPaperName[] = ['Letter', 'Tabloid', 'ARCH C', 'ARCH D', 'ARCH E']

/** The imperial scales, as N in 1:N and as written: architectural (a fraction of an inch to the foot), then engineering (an inch to so many feet). */
export const IMPERIAL_SCALES: readonly { readonly scale: number; readonly text: string }[] = [
  { scale: 12, text: `1" = 1'-0"` },
  { scale: 16, text: `3/4" = 1'-0"` },
  { scale: 24, text: `1/2" = 1'-0"` },
  { scale: 32, text: `3/8" = 1'-0"` },
  { scale: 48, text: `1/4" = 1'-0"` },
  { scale: 64, text: `3/16" = 1'-0"` },
  { scale: 96, text: `1/8" = 1'-0"` },
  { scale: 128, text: `3/32" = 1'-0"` },
  { scale: 192, text: `1/16" = 1'-0"` },
  { scale: 120, text: `1" = 10'` },
  { scale: 240, text: `1" = 20'` },
  { scale: 360, text: `1" = 30'` },
  { scale: 480, text: `1" = 40'` },
  { scale: 600, text: `1" = 50'` },
  { scale: 720, text: `1" = 60'` },
]
/** Every imperial N, smallest first: the scales a refusal may offer for a plan in feet. */
export const IMPERIAL_COMMON: readonly number[] = IMPERIAL_SCALES.map((one) => one.scale).sort((a, b) => a - b)
/** The scales a drawing of a plan in feet tries, in turn, when none is asked for: 1/4", 1/8", 1/16" to the foot, then 1" = 40'. */
export const IMPERIAL_TRIED: readonly number[] = [48, 96, 192, 480]

/** The imperial words for N, or null when N is not one of the imperial scales. */
export function imperialScaleText(scale: number): string | null {
  return IMPERIAL_SCALES.find((one) => one.scale === scale)?.text ?? null
}

/** Why a typed imperial scale was not taken. */
export class ScaleRefused extends Error {
  override readonly name = 'ScaleRefused'
}

/**
 * An imperial scale as typed, `1/4"=1'-0"`, `1/8 in = 1 ft`, `1" = 20'`, as N in 1:N; null when
 * the text is not two lengths joined by `=`. The two lengths are read as every length is
 * (`readLength`); the drawn one must give a whole N of the real one.
 */
export function readImperialScale(text: string): number | null {
  const sides = text.split('=')
  if (sides.length !== 2) return null
  let drawn: number
  let real: number
  try {
    drawn = readLength(sides[0]!.trim())
    real = readLength(sides[1]!.trim())
  } catch (error) {
    if (error instanceof LengthRefused) return null
    throw error
  }
  if (!(drawn > 0) || !(real > drawn)) throw new ScaleRefused('the length on paper must be shorter than the length it stands for')
  const scale = Math.round(real / drawn)
  if (Math.abs(real - scale * drawn) > tolerance('lengthEqual')) throw new ScaleRefused(`it is 1:${(real / drawn).toFixed(2)}, not a whole 1:N`)
  return scale
}

/** A paper's name as the person may type it, in any case and with or without its space: `letter`, `arch-d`, `ARCHD`. */
export const paperKey = (name: string): string => name.toUpperCase().replace(/[\s_-]+/g, '')

/** The paper's name as a file name writes it: no space (`ARCH-D`). */
export const paperInFileName = (name: string): string => name.replace(/\s+/g, '-')

/**
 * The papers and scales a drawing chooses among. The scales are imperial for a plan in feet
 * (`feet`); the papers are the one asked for, else the US papers for a plan in feet or an
 * imperial scale asked for, else the ISO papers (`iso`). `family` is the papers a refusal may
 * offer, smallest first: the US ones for a US paper or the cases above, else the ISO ones.
 */
export function drawingChoices<P extends string>(asked: { readonly scale?: number; readonly paper?: P | UsPaperName }, feet: boolean, iso: { readonly papers: readonly P[]; readonly tried: readonly number[]; readonly common: readonly number[] }): { papers: readonly (P | UsPaperName)[]; family: readonly (P | UsPaperName)[]; tried: readonly number[]; common: readonly number[] } {
  const usAsked = asked.paper !== undefined && (US_PAPER_NAMES as readonly string[]).includes(asked.paper)
  const us = asked.paper !== undefined ? usAsked : feet || (asked.scale !== undefined && imperialScaleText(asked.scale) !== null)
  const family = us ? US_PAPERS_TRIED : iso.papers
  const papers = asked.paper !== undefined ? [asked.paper] : family
  const tried = asked.scale !== undefined ? [asked.scale] : feet ? IMPERIAL_TRIED : iso.tried
  return { papers, family, tried, common: feet ? IMPERIAL_COMMON : iso.common }
}

/**
 * The scale bar's length: 1, 2 or 5 times a power of ten metres, or feet for a plan in feet, about
 * `target` millimetres long on the paper at 1:N. `figure` is the length in its unit, `metres` the
 * same length in metres.
 */
export function scaleBarLength(scale: number, feet: boolean, target: number): { figure: number; metres: number; unit: 'm' | 'ft' } {
  const unitMetres = feet ? FOOT_M : 1
  const most = (target * scale) / 1000 / unitMetres
  const power = 10 ** Math.floor(Math.log10(most))
  const figure = [5, 2, 1].map((step) => step * power).find((length) => length <= most) ?? power
  return { figure, metres: figure * unitMetres, unit: feet ? 'ft' : 'm' }
}
