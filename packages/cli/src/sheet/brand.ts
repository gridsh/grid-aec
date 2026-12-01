/**
 * SHT-46: what a client sheet reads beyond its words: the logo they name, read through the
 * project's files (`projectFiles.ts`) from the project folder as a trace image is, its header
 * checked; and the saved views they name, checked against the plan. Either refused by name
 * before anything is drawn. Branding takes only the person's own files: nothing is fetched.
 */
import { findView } from '@ongrid/floorplan/geometry'
import { joined, name, say, type Language } from '@ongrid/floorplan/messages'
import type { SheetWords } from '@ongrid/floorplan/types/sheet'
import { PlanRefused, type LoadedPlan } from '../command/plan'
import type { Project } from '../fs/projectFiles'
import { pictureHeader, type PictureKind } from '../trace/traceImage'

/** The most a logo file may hold, in bytes, and the most pixels on a side. */
export const LOGO_MAX_BYTES = 4 * 1024 * 1024
export const LOGO_MAX_SIDE = 8192

/** The logo as read: its bytes, kind and size in pixels. */
export interface SheetLogo {
  readonly bytes: Uint8Array
  readonly kind: PictureKind
  readonly width: number
  readonly height: number
}

/** The author's branding on a client sheet: only what the sheet words give. */
export interface SheetBrand {
  readonly author?: string
  /** `#rrggbb`. */
  readonly colour?: string
  readonly disclaimer?: string
  readonly logo?: SheetLogo
}

/** Reads the logo the words name, refusing a missing, outsized or false one by its path. */
export function readLogo(project: Project, path: string, language: Language): SheetLogo {
  const shown = name(path)
  let bytes: Uint8Array
  try {
    bytes = project.readBytes(project.resolve(path, 'project'), LOGO_MAX_BYTES)
  } catch (error) {
    const code = (error as { code?: unknown }).code
    if (code === 'ENOENT') throw new PlanRefused(say(language, 'sheet.logo.missing', { path: shown }))
    if (code === 'EISDIR') throw new PlanRefused(say(language, 'sheet.logo.folder', { path: shown }))
    if (code === 'EFBIG') throw new PlanRefused(say(language, 'sheet.logo.tooLarge', { path: shown, most: LOGO_MAX_BYTES / 1024 / 1024 }))
    throw error
  }
  const header = pictureHeader(bytes)
  if (header === null) throw new PlanRefused(say(language, 'sheet.logo.notPicture', { path: shown }))
  if (header.width > LOGO_MAX_SIDE || header.height > LOGO_MAX_SIDE) {
    throw new PlanRefused(say(language, 'sheet.logo.tooManyPixels', { path: shown, width: header.width, height: header.height, most: LOGO_MAX_SIDE }))
  }
  return { bytes, ...header }
}

/** Refuses a view the words name that the plan does not save, naming the ones it does. */
export function checkSheetViews(loaded: LoadedPlan, words: SheetWords, language: Language): void {
  const saved = loaded.plan.views ?? []
  for (const wanted of words.views ?? []) {
    if (findView(saved, wanted.view) !== null) continue
    const known = saved.length === 0
      ? say(language, 'sheet.views.noneSaved')
      : say(language, 'sheet.views.known', { views: joined(saved.slice(0, 20).map((v) => name(v.name)), 'join.comma') })
    throw new PlanRefused(say(language, 'sheet.views.unknown', { view: name(wanted.view), known }))
  }
}

/** SHT-46: what `sheetPages` takes from the project for a client sheet's words: the logo, once the views are checked. */
export function sheetBranding(project: Project, loaded: LoadedPlan, words: SheetWords | null, language: Language): { logo?: SheetLogo } {
  if (words === null) return {}
  checkSheetViews(loaded, words, language)
  return words.logo === undefined ? {} : { logo: readLogo(project, words.logo, language) }
}
