/**
 * SHT-82: the pages an agent composed itself, SVG files with Grid's parts placed on them, made
 * into one PDF through the canvas that writes every sheet (Skia's PDF writer): each page the size
 * its root gives in mm, drawn as vector paths and text in the faces Grid ships (`vector.ts`), and
 * beside it what is on each page (`sidecar.ts`), for the checks that read the finished set.
 *
 * The same pages give the same bytes: the PDF holds no time and names no program.
 */
import type { SKRSContext2D } from '@napi-rs/canvas'
import { loadCanvas } from '../../draw/canvas'
import { registerSheetFonts, sheetFont } from '../fonts'
import { trueCodePoints } from '../pdfText'
import { drawVector, type FaceOf } from '../vector'
import { exactPageBoxes } from './pageBoxes'
import { composedFace, readComposedPage, type ComposedPage, type IsColour } from './page'
import { pageParts, type InkOf, type PageParts, type TextInk } from './sidecar'

type Canvas = typeof import('@napi-rs/canvas')

const POINTS_PER_MM = 72 / 25.4

/** One page as given: its file name, which orders the set, and its SVG text. */
export interface ComposePageInput {
  readonly name: string
  readonly svg: string
}

export interface ComposeOptions {
  /** The title in the PDF's properties; none when left out. */
  readonly title?: string
  /** The language of a refusal; English when left out. */
  readonly language?: string
}

/** What is on each page of the set, as the parts file beside the PDF holds it. */
export interface SetParts {
  /** Every length and position is in millimetres on the page, from its top-left corner, y down. */
  readonly units: 'mm'
  readonly pages: readonly PageParts[]
}

export interface ComposedSet {
  readonly pdf: Uint8Array
  readonly parts: SetParts
  /** The font families the pages name that Grid does not carry, drawn in the sans: each once. */
  readonly notCarried: readonly string[]
}

/** The most pages one set takes. */
export const COMPOSE_PAGES_MOST = 500

/** File-name order, numbers counted as numbers, so page-10 comes after page-9 on every machine. */
const ORDER = new Intl.Collator('en', { numeric: true, sensitivity: 'variant' })

export function inPageOrder<T extends { readonly name: string }>(pages: readonly T[]): T[] {
  return [...pages].sort((a, b) => ORDER.compare(a.name, b.name) || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
}

const faceOf: FaceOf = (family) => composedFace(family).face

/** Whether the canvas reads a text as a colour: it keeps its last colour for one it does not. */
function colourCheck(canvas: Canvas): IsColour {
  const ctx = canvas.createCanvas(1, 1).getContext('2d')
  return (value) => {
    const kept = ['#010203', '#040506'].map((mark) => {
      ctx.fillStyle = mark
      ctx.fillStyle = value
      return ctx.fillStyle !== mark
    })
    return kept[0]! && kept[1]!
  }
}

/** The size text is measured at; the measure is given at size 1. */
const SET_AT = 100

function inkMeasure(canvas: Canvas): InkOf {
  const ctx = canvas.createCanvas(10, 10).getContext('2d')
  // No ligatures, as the PDF draws them (`vector.ts`).
  ctx.textRendering = 'optimizeSpeed'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  const known = new Map<string, TextInk>()
  return (text, face, bold) => {
    const key = `${face}\u0000${bold ? 'b' : 'r'}\u0000${text}`
    const kept = known.get(key)
    if (kept !== undefined) return kept
    ctx.font = sheetFont(face, SET_AT, bold ? 600 : 400)
    const m = ctx.measureText(text)
    const ink: TextInk = {
      width: m.width / SET_AT,
      left: m.actualBoundingBoxLeft / SET_AT,
      right: m.actualBoundingBoxRight / SET_AT,
      ascent: m.actualBoundingBoxAscent / SET_AT,
      descent: m.actualBoundingBoxDescent / SET_AT,
    }
    known.set(key, ink)
    return ink
  }
}

/** Reads the pages and checks each, in the set's order, before anything is drawn. Throws `ComposeRefused`. */
export async function readComposedPages(pages: readonly ComposePageInput[], language = 'en'): Promise<ComposedPage[]> {
  const canvas = await loadCanvas()
  const isColour = colourCheck(canvas)
  return inPageOrder(pages).map((page) => readComposedPage(page.name, page.svg, isColour, language))
}

/**
 * Draws a page onto a canvas whose units are the page's millimetres: the PDF's page scaled from
 * points, or a PNG's from pixels. The sheet's fonts are registered first.
 */
export function drawComposedPage(ctx: SKRSContext2D, canvas: Canvas, page: ComposedPage): void {
  registerSheetFonts(canvas)
  drawVector(ctx, canvas, page.nodes, { face: faceOf })
}

/**
 * The set: one PDF of the pages, in file-name order, and what is on each. Throws
 * `ComposeRefused` for a page Grid does not draw, naming it; nothing is drawn then.
 */
export async function composeSetPdf(pages: readonly ComposePageInput[], options: ComposeOptions = {}): Promise<ComposedSet> {
  const read = await readComposedPages(pages, options.language)
  const canvas = await loadCanvas()
  registerSheetFonts(canvas)
  // SHT-66: the PDF's metadata holds its title and nothing of the program that wrote it.
  const doc = new canvas.PDFDocument({ title: options.title ?? '', creator: '', producer: '' })
  const ink = inkMeasure(canvas)
  const sides: PageParts[] = []
  for (const [i, page] of read.entries()) {
    const ctx = doc.beginPage(page.width * POINTS_PER_MM, page.height * POINTS_PER_MM) as SKRSContext2D
    ctx.scale(POINTS_PER_MM, POINTS_PER_MM)
    drawComposedPage(ctx, canvas, page)
    doc.endPage()
    sides.push(pageParts(page, i + 1, ink, faceOf))
  }
  const notCarried: string[] = []
  for (const page of read) for (const family of page.notCarried) if (!notCarried.includes(family)) notCarried.push(family)
  const exact = exactPageBoxes(new Uint8Array(doc.close()), read.map((page) => ({ width: page.width * POINTS_PER_MM, height: page.height * POINTS_PER_MM })))
  return { pdf: trueCodePoints(exact), parts: { units: 'mm', pages: sides }, notCarried }
}
