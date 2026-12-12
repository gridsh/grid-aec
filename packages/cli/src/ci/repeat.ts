/**
 * QAR-24: `grid ci --repeat`, the same plan building the same bytes. It makes what a project hands
 * on from the plan twice: the construction set's PDF (`grid sheet`) and the plan drawn as an SVG
 * (`grid draw`), each time from a fresh read of the file, at one time stamp, the one `--date` would
 * give (`SOURCE_DATE_EPOCH` when set, else now), and compares them byte by byte. A file whose two builds differ fails (`sheet/bytes-differ`),
 * with the first byte at which they part.
 *
 * The suite holds the sample plans to the same, in two processes (`sheet/__tests__/sameBytes.test.ts`).
 */
import { checkDrawRequest, drawFile, type DrawRequest } from '../command/draw'
import { exportTime } from '../command/export'
import { loadPlan, PlanRefused } from '../command/plan'
import { CanvasMissing } from '../draw/canvas'
import type { Project } from '../fs/projectFiles'
import { FontsMissing } from '../sheet/fonts'
import { said } from '@ongrid/floorplan/messages'
import { finding, fixOf, words, type CiFinding } from './finding'

export const REPEAT_KINDS = ['pdf', 'svg'] as const
export type RepeatKind = (typeof REPEAT_KINDS)[number]

/** One build: each file's bytes, or null for the set Grid cannot make here (no canvas), or a file not asked for. */
export type RepeatBuild = Readonly<Record<RepeatKind, Uint8Array | null>>

const bytesOf = (data: string | Uint8Array): Uint8Array => (typeof data === 'string' ? new TextEncoder().encode(data) : data)

/**
 * A file Grid makes, or null when it cannot make it here: no canvas for the set, or a plan it
 * refuses to make the file of. `grid ci` says why elsewhere (`sheet/not-built`, the plan's checks).
 */
async function made(make: () => Promise<string | Uint8Array> | string | Uint8Array): Promise<Uint8Array | null> {
  try {
    return bytesOf(await make())
  } catch (error) {
    if (error instanceof PlanRefused || error instanceof CanvasMissing || error instanceof FontsMissing) return null
    throw error
  }
}

/** Builds the plan's files once, each from a fresh read of it, stamped `date`. */
export async function buildOnce(project: Project, file: string, date: string, kinds: readonly RepeatKind[] = REPEAT_KINDS): Promise<RepeatBuild> {
  const pdf = !kinds.includes('pdf') ? null : await made(async () => {
    const { readConstructionSet } = await import('../sheet/sheetFile')
    const { drawingSheetPdf } = await import('../sheet/drawingFiles')
    const { set, name } = await readConstructionSet(project, file, null, undefined, date, { read: loadPlan(project, file) })
    return drawingSheetPdf(set.pages, name)
  })
  const svg = !kinds.includes('svg') ? null : await made(async () => {
    const request: DrawRequest = { png: false }
    const { scale, look } = checkDrawRequest(request)
    return (await drawFile(loadPlan(project, file), request, scale, look, project)).file
  })
  return { pdf, svg }
}

/** The first byte at which two files part, or null when they are the same. */
export function firstDifference(a: Uint8Array, b: Uint8Array): number | null {
  const shorter = Math.min(a.length, b.length)
  for (let i = 0; i < shorter; i++) if (a[i] !== b[i]) return i
  return a.length === b.length ? null : shorter
}

/** A file kind as a line names it. */
const fileSaid = (kind: RepeatKind) => said(`ci.thing.build.${kind}`)

/** The findings of two builds: one for each file whose bytes differ. */
export function repeatFindingsOf(first: RepeatBuild, second: RepeatBuild): CiFinding[] {
  return REPEAT_KINDS.flatMap((kind) => {
    const a = first[kind]
    const b = second[kind]
    if (a === null || b === null) return []
    const at = firstDifference(a, b)
    if (at === null) return []
    return [
      finding({
        code: 'sheet/bytes-differ',
        severity: 'fail',
        where: [],
        about: fileSaid(kind),
        found: words('ci.found.bytesDiffer', { at, first: a.length, second: b.length }),
        fits: words('ci.fits.bytesDiffer'),
        fix: fixOf('sheet/bytes-differ'),
      }),
    ]
  })
}

/**
 * `grid ci --repeat`: the plan's files built twice at one time stamp, and what differs. SHT-86:
 * `kinds` leaves out Grid's own set (`pdf`) when a composed set is the one checked.
 */
export async function repeatFindings(project: Project, file: string, kinds: readonly RepeatKind[] = REPEAT_KINDS): Promise<CiFinding[]> {
  const date = exportTime(undefined).toISOString()
  const first = await buildOnce(project, file, date, kinds)
  const second = await buildOnce(project, file, date, kinds)
  return repeatFindingsOf(first, second)
}
