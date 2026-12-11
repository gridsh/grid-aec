/**
 * SHT-82: `grid compose` and `grid_compose`: the SVG pages of a folder inside the project made
 * into one PDF (`composeSet.ts`), with `<set>.parts.json` beside it. Both are checked writable
 * before anything is drawn, and written only once every page is read.
 */
import path from 'path'
import { say } from '@ongrid/floorplan/messages'
import type { Project } from '../../fs/projectFiles'
import { COMPOSE_PAGES_MOST, composeSetPdf, inPageOrder, type ComposePageInput, type SetParts } from './composeSet'
import { ComposeRefused } from './page'

/** The most a page's SVG file may hold. */
export const PAGE_BYTES_MOST = 32 * 1024 * 1024

export interface ComposeRequest {
  /** The folder of pages, inside the project. */
  readonly folder: string
  /** The PDF to write; `<folder>.pdf` beside the folder when left out. */
  readonly out?: string
  readonly title?: string
  readonly language?: string
}

export interface ComposeDone {
  /** The real paths written. */
  readonly pdf: string
  readonly partsFile: string
  readonly parts: SetParts
  readonly notCarried: readonly string[]
  /** The answer's lines, in the language asked for. */
  readonly lines: readonly string[]
}

/** The parts file beside a PDF: `set.pdf` gives `set.parts.json`. */
export function partsFileOf(pdf: string): string {
  return pdf.replace(/\.pdf$/i, '.parts.json')
}

/** The figure as the answer prints it: up to two decimals, no trailing zeros. */
const shown = (n: number): string => String(Math.round(n * 100) / 100)

/** The set made: its PDF and parts file written into the project. Throws `ComposeRefused` or the project's own refusals. */
export async function composeFolder(project: Project, request: ComposeRequest): Promise<ComposeDone> {
  const language = request.language ?? 'en'
  const folder = request.folder.replace(/[\\/]+$/, '')
  // The folder first, so a refusal of it names the folder, not the PDF named after it.
  const names = inPageOrder(project.folderNames(folder).filter((name) => /\.svg$/i.test(name)).map((name) => ({ name })))
  const out = request.out ?? `${folder}.pdf`
  if (!/\.pdf$/i.test(out)) throw new ComposeRefused(say(language, 'compose.out.pdf', { out: { name: out } }))
  const partsOut = partsFileOf(out)
  project.writable(out)
  project.writable(partsOut)
  if (names.length === 0) throw new ComposeRefused(say(language, 'compose.folder.empty', { folder: { name: folder } }))
  if (names.length > COMPOSE_PAGES_MOST) throw new ComposeRefused(say(language, 'compose.folder.tooMany', { folder: { name: folder }, count: names.length, most: COMPOSE_PAGES_MOST }))
  const pages: ComposePageInput[] = names.map(({ name }) => ({ name, svg: project.readText(path.posix.join(folder.split(path.sep).join('/'), name), PAGE_BYTES_MOST).text }))
  const title = request.title ?? path.basename(out).replace(/\.pdf$/i, '')
  const set = await composeSetPdf(pages, { title, language })
  const pdf = project.writeFile(out, set.pdf)
  const pdfName = path.basename(pdf)
  const partsFile = project.writeFile(partsOut, `${JSON.stringify({ pdf: pdfName, ...set.parts }, null, 2)}\n`)
  const count = set.parts.pages.length
  const lines = [
    count === 1 ? say(language, 'compose.done.one', { pdf: { name: project.shown(pdf) } }) : say(language, 'compose.done', { count, pdf: { name: project.shown(pdf) } }),
    ...set.parts.pages.map((page) => `  ${say(language, 'compose.page.line', {
      page: page.page,
      file: page.file,
      width: shown(page.width),
      height: shown(page.height),
      parts: page.parts.length === 0
        ? say(language, 'compose.page.noParts')
        : page.parts.map((part) => (part.placedScale === null
          ? say(language, 'compose.part', { part: part.part })
          : part.scale !== null && Math.abs(part.placedScale - part.scale) > 0.005
            ? say(language, 'compose.part.rescaled', { part: part.part, placed: shown(part.placedScale), scale: shown(part.scale) })
            : say(language, 'compose.part.scale', { part: part.part, placed: shown(part.placedScale) }))).join('; '),
    })}`),
    say(language, 'compose.wrote', { pdf: { name: project.shown(pdf) }, parts: { name: project.shown(partsFile) } }),
    ...(set.notCarried.length === 0 ? [] : [say(language, 'compose.fonts', { families: set.notCarried.join(', ') })]),
  ]
  return { pdf, partsFile, parts: set.parts, notCarried: set.notCarried, lines }
}

/** What a set answers, as data: the same for the command's `--json` and the tool's answer. */
export function composeData(project: Project, done: ComposeDone): Record<string, unknown> {
  return {
    pdf: project.relative(done.pdf),
    parts: project.relative(done.partsFile),
    pages: done.parts.pages.map((page) => ({
      page: page.page,
      file: page.file,
      width: page.width,
      height: page.height,
      parts: page.parts.map((part) => ({ part: part.part, scale: part.scale, placedScale: part.placedScale, box: part.box })),
      texts: page.texts.length,
    })),
    notCarried: done.notCarried,
  }
}
