/**
 * VEW-7: the words of a client sheet (`sheet.json`), written by the author, never by Grid.
 *
 * Every string follows the plan's own text rule (MSG-9): no line break, control character,
 * direction character or lone surrogate. One paragraph is one string. A refusal names the
 * field and the limit, never the text.
 *
 * A text is taken in its composed form (NFC), and its length is counted in characters (code
 * points) of that form: an emoji, or a letter written with a combining accent, is one
 * character, and the sheet prints the composed form. JSON Schema's `maxLength` counts code
 * points of the text as sent, so the schema a tool shows and this check agree for text already
 * in NFC; a decomposed text may pass here and not there.
 */
import { z } from 'zod'
import { IMAGE_PATH_MAX, NAME_MAX, quoted, UNSAFE_TEXT } from './planText'

export const SHEET_HEADLINE_MAX = 200
export const SHEET_PARAGRAPH_MAX = 1200
export const SHEET_PARAGRAPHS_MAX = 3
/** SHT-41: the most characters of a drawing number or a revision index. */
export const SHEET_CODE_MAX = 40
/** SHT-41: a revision's day, as written: `2026-01-31`. */
export const SHEET_DAY = /^\d{4}-\d{2}-\d{2}$/
/** SHT-46: the most characters of a disclaimer, a view's caption, and the most views a sheet prints. */
export const SHEET_DISCLAIMER_MAX = 300
export const SHEET_CAPTION_MAX = 200
export const SHEET_VIEWS_MAX = 12
/** SHT-75: the most characters of one short line of the cover's lists (assumed, to decide, notes), and the most lines a list holds. */
export const SHEET_LINE_MAX = 300
export const SHEET_LINES_MAX = 20
/** SHT-46: the papers a client sheet is laid out on: A3 landscape for print, A4 portrait and square for portals and screens. */
export const SHEET_PAPERS = ['A3 landscape', 'A4 portrait', 'square'] as const
export type SheetPaper = (typeof SHEET_PAPERS)[number]
/** SHT-46: how many saved views a views page holds, at least and at most. */
export const VIEWS_PER_PAGE = { min: 2, max: 4 } as const
const BRAND_COLOUR = /^#[0-9a-fA-F]{6}$/
const LOGO_ENDING = /\.(?:png|jpe?g)$/i
/** SHT-86: the composed set is named by its PDF. */
const COMPOSED_ENDING = /\.pdf$/i

/** SHT-46: a saved view of the plan printed on the sheet, by its name, with a caption under it. */
export interface SheetView {
  readonly view: string
  readonly caption?: string
}

/** SHT-55: the pages of a client sheet the author can place, by name. */
export const SHEET_PAGE_NAMES = ['site', 'cover', 'floors', 'elevations', 'sections', 'areas'] as const
export type SheetPageName = (typeof SHEET_PAGE_NAMES)[number]

export interface SheetWords {
  readonly version: '1'
  readonly name?: string
  readonly headline?: string
  /** SHT-18: the title of a drawing at a scale, in its title block; Grid's own title when left out. */
  readonly drawing?: string
  /**
   * SHT-41: the title block's own fields, the person's words printed as written: the client, the
   * architect, the drawing's number, its revision index and that revision's day (`YYYY-MM-DD`,
   * only with `revision`), and the phase of the work.
   */
  readonly client?: string
  readonly architect?: string
  readonly number?: string
  readonly revision?: string
  readonly revisionDate?: string
  readonly phase?: string
  readonly intro?: readonly string[]
  readonly floors?: Readonly<Record<string, readonly string[]>>
  /** SHT-46: the author or studio, on the cover and in every footer. */
  readonly author?: string
  /** SHT-46: a PNG or JPEG in the project folder, on the cover and in every footer. */
  readonly logo?: string
  /** SHT-46: the brand colour, `#rrggbb`: a bar at each page's top and the tables' headings. */
  readonly brand?: string
  /** SHT-46: the author's disclaimer, above every footer. */
  readonly disclaimer?: string
  /** SHT-46: the paper; A3 landscape when left out. */
  readonly paper?: SheetPaper
  /** SHT-46: the saved views to print, in order; every saved view, captioned by its name, when left out. */
  readonly views?: readonly SheetView[]
  /** SHT-46: views to a page, 2 to 4; 4 when left out. */
  readonly viewsPerPage?: number
  /** SHT-55: the order of the client sheet's pages; pages left out follow in Grid's order. */
  readonly pages?: readonly SheetPageName[]
  /** SHT-66: the construction set's settings (C47); the plan's own `sheets` wins field by field. SHT-75: and the set's own list of sheets. */
  readonly sheets?: SheetFileSettings
  /** SHT-75: the design idea, in the author's words: paragraphs under the project's name on the set's cover. */
  readonly idea?: readonly string[]
  /** SHT-75: each assumption for the person to confirm, one short line each. */
  readonly assumed?: readonly string[]
  /** SHT-75: each item still to decide with the person or their architect, one short line each. */
  readonly toDecide?: readonly string[]
  /** SHT-75: general notes for the set, one short line each. */
  readonly notes?: readonly string[]
  /** SHT-86: the PDF of the set composed with `grid compose`, in the project; `grid ci` then checks that set, not Grid's own. */
  readonly composed?: string
}

export class SheetWordsRefused extends Error {
  override readonly name = 'SheetWordsRefused'
}

/** A sheet text's length: the characters (code points) of its composed form. */
function textLength(text: string): number {
  return [...text.normalize('NFC')].length
}

function textProblem(where: string, value: unknown, max: number): string | null {
  if (typeof value !== 'string') return `${where} must be text`
  if (value.length === 0) return `${where} is empty`
  if (textLength(value) > max) return `${where} is longer than ${max} characters`
  if (UNSAFE_TEXT.test(value)) {
    return `${where} holds a character Grid does not take: a line break, a control or direction character, or half of a character pair`
  }
  return null
}

/** SHT-75: a list of short lines, such as the assumptions on the cover. */
function linesProblem(where: string, value: unknown): string | null {
  if (!Array.isArray(value)) return `${where} must be a list of short lines`
  if (value.length > SHEET_LINES_MAX) return `${where} has more than ${SHEET_LINES_MAX} lines`
  for (let i = 0; i < value.length; i++) {
    const problem = textProblem(`${where}[${i}]`, value[i], SHEET_LINE_MAX)
    if (problem) return problem
  }
  return null
}

/** SHT-75: the cover's lists of short lines, by field. */
const LINE_FIELDS = ['assumed', 'toDecide', 'notes'] as const

function paragraphsProblem(where: string, value: unknown): string | null {
  if (!Array.isArray(value)) return `${where} must be a list of paragraphs`
  if (value.length > SHEET_PARAGRAPHS_MAX) return `${where} has more than ${SHEET_PARAGRAPHS_MAX} paragraphs`
  for (let i = 0; i < value.length; i++) {
    const problem = textProblem(`${where}[${i}]`, value[i], SHEET_PARAGRAPH_MAX)
    if (problem) return problem
  }
  return null
}

/** SHT-41: the title block's text fields and the most characters each takes. */
const TITLE_FIELDS: readonly (readonly [string, number])[] = [
  ['client', NAME_MAX], ['architect', NAME_MAX], ['number', SHEET_CODE_MAX], ['revision', SHEET_CODE_MAX], ['phase', NAME_MAX],
]
const FIELDS = new Set(['version', 'name', 'headline', 'drawing', ...TITLE_FIELDS.map(([field]) => field), 'revisionDate', 'intro', 'floors', 'author', 'logo', 'brand', 'disclaimer', 'paper', 'views', 'viewsPerPage', 'pages', 'sheets', 'idea', 'composed', ...LINE_FIELDS])

/** SHT-41: a revision's day: written `YYYY-MM-DD`, and a day the calendar has. */
function dayProblem(where: string, value: unknown): string | null {
  if (typeof value !== 'string' || !SHEET_DAY.test(value)) return `${where} must be a day written YYYY-MM-DD, such as 2026-01-31`
  const day = new Date(`${value}T00:00:00Z`)
  if (Number.isNaN(day.getTime()) || day.toISOString().slice(0, 10) !== value) return `${where} is not a day of the calendar`
  return null
}
/** A key short and plain enough to print back; anything else is named without its text. */
const PLAIN_KEY = /^[A-Za-z0-9_.-]{1,64}$/

/**
 * Null when the words are fine; else one line naming the field and the limit. With `floorIds`
 * null only the shape and limits are checked: the caller does not know the plan's floors yet.
 */
export function sheetWordsProblem(raw: unknown, floorIds: readonly string[] | null): string | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return 'it must be a JSON object'
  const given = raw as Record<string, unknown>
  for (const key of Object.keys(given)) {
    if (!FIELDS.has(key)) return PLAIN_KEY.test(key) ? `${quoted(key)} is not a field of a sheet` : 'it holds a field a sheet does not have'
  }
  if (given['version'] !== '1') return 'version must be "1"'
  if ('name' in given) {
    const problem = textProblem('name', given['name'], NAME_MAX)
    if (problem) return problem
  }
  if ('headline' in given) {
    const problem = textProblem('headline', given['headline'], SHEET_HEADLINE_MAX)
    if (problem) return problem
  }
  if ('drawing' in given) {
    const problem = textProblem('drawing', given['drawing'], NAME_MAX)
    if (problem) return problem
  }
  for (const [field, max] of TITLE_FIELDS) {
    if (!(field in given)) continue
    const problem = textProblem(field, given[field], max)
    if (problem) return problem
  }
  if ('revisionDate' in given) {
    const problem = dayProblem('revisionDate', given['revisionDate'])
    if (problem) return problem
    if (!('revision' in given)) return 'revisionDate is the day of a revision: give revision, its index, with it'
  }
  if ('intro' in given) {
    const problem = paragraphsProblem('intro', given['intro'])
    if (problem) return problem
  }
  // SHT-75: the cover's own words.
  if ('idea' in given) {
    const problem = paragraphsProblem('idea', given['idea'])
    if (problem) return problem
  }
  for (const field of LINE_FIELDS) {
    if (!(field in given)) continue
    const problem = linesProblem(field, given[field])
    if (problem) return problem
  }
  if ('pages' in given) {
    const pages = given['pages']
    if (!Array.isArray(pages)) return 'pages must be a list of page names'
    const seen = new Set<string>()
    for (const [i, page] of pages.entries()) {
      if (typeof page !== 'string' || !(SHEET_PAGE_NAMES as readonly string[]).includes(page)) return `pages[${i}] must be one of ${SHEET_PAGE_NAMES.join(', ')}`
      if (seen.has(page)) return `pages names ${quoted(page)} twice`
      seen.add(page)
    }
  }
  if ('floors' in given) {
    const floors = given['floors']
    if (typeof floors !== 'object' || floors === null || Array.isArray(floors)) return 'floors must be an object keyed by floor id'
    for (const [i, [id, paragraphs]] of Object.entries(floors).entries()) {
      if (floorIds !== null && !floorIds.includes(id)) {
        return PLAIN_KEY.test(id) ? `floors names ${quoted(id)}, which is not a floor of the plan` : 'floors names a floor the plan does not have'
      }
      // A key that is not plain may be anything the author or an agent wrote: it is named by its place.
      const problem = paragraphsProblem(PLAIN_KEY.test(id) ? `floors[${quoted(id)}]` : `floors (key ${i + 1})`, paragraphs)
      if (problem) return problem
    }
  }
  return brandProblem(given) ?? settingsProblem(given['sheets'], 'sheets', SheetFileSettingsSchema) ?? listProblem(given['sheets'])
}

/** SHT-75: a sheet file's list of sheets names each family once. */
function listProblem(sheets: unknown): string | null {
  const list = (sheets as { list?: readonly string[] } | undefined)?.list
  return list !== undefined && new Set(list).size !== list.length ? 'sheets.list names a family twice' : null
}

/**
 * SHT-66: the sheet settings, wherever they are kept, or null when they are fine. Names the field,
 * never the text. SHT-75: `schema` is the settings as that place keeps them (a sheet file's take a list).
 */
export function settingsProblem(value: unknown, where: string, schema: typeof SheetSettingsSchema | typeof SheetFileSettingsSchema = SheetSettingsSchema): string | null {
  if (value === undefined) return null
  const read = schema.safeParse(value)
  if (read.success) return null
  const issue = read.error.issues[0]!
  const at = issue.path.length === 0 ? where : `${where}.${issue.path.join('.')}`
  if (issue.code === 'unrecognized_keys') return `${at} holds a field the sheet settings do not have: they take ${Object.keys(schema.shape).join(', ')}`
  if (issue.code === 'invalid_enum_value') return `${at} must be one of ${issue.options.join(', ')}`
  if (issue.code === 'invalid_type') return `${at} must be ${issue.expected === 'object' ? 'an object' : issue.expected === 'array' ? 'a list' : issue.expected === 'boolean' ? 'true or false' : issue.expected === 'number' ? 'a number' : 'text'}`
  if (issue.code === 'too_big' || issue.code === 'too_small') return `${at} is ${issue.code === 'too_big' ? 'more' : 'less'} than ${issue.code === 'too_big' ? issue.maximum : issue.minimum}${issue.type === 'string' ? ' characters' : issue.type === 'array' ? ' items' : ''}`
  return `${at} is not taken: ${issue.message}`
}

/** SHT-46: the author, logo, brand colour, disclaimer, paper and views, or null when they are fine. */
function brandProblem(given: Record<string, unknown>): string | null {
  for (const [field, max] of [['author', NAME_MAX], ['logo', IMAGE_PATH_MAX], ['disclaimer', SHEET_DISCLAIMER_MAX]] as const) {
    if (!(field in given)) continue
    const problem = textProblem(field, given[field], max)
    if (problem) return problem
  }
  if ('composed' in given) {
    const problem = textProblem('composed', given['composed'], IMAGE_PATH_MAX)
    if (problem) return problem
    if (!COMPOSED_ENDING.test(given['composed'] as string)) return 'composed must name the .pdf grid compose wrote, in the project folder'
  }
  if ('logo' in given && !LOGO_ENDING.test(given['logo'] as string)) return 'logo must name a .png, .jpg or .jpeg file in the project folder'
  if ('brand' in given && (typeof given['brand'] !== 'string' || !BRAND_COLOUR.test(given['brand']))) return 'brand must be a colour written #rrggbb, such as #1f5f8b'
  if ('paper' in given && !(SHEET_PAPERS as readonly unknown[]).includes(given['paper'])) return `paper must be one of ${SHEET_PAPERS.map((p) => `"${p}"`).join(', ')}`
  if ('viewsPerPage' in given) {
    const count = given['viewsPerPage']
    if (typeof count !== 'number' || !Number.isInteger(count) || count < VIEWS_PER_PAGE.min || count > VIEWS_PER_PAGE.max) return `viewsPerPage must be a whole number from ${VIEWS_PER_PAGE.min} to ${VIEWS_PER_PAGE.max}`
  }
  if ('views' in given) {
    const views = given['views']
    if (!Array.isArray(views)) return 'views must be a list of saved views'
    if (views.length > SHEET_VIEWS_MAX) return `views has more than ${SHEET_VIEWS_MAX} views`
    for (const [i, view] of views.entries()) {
      if (typeof view !== 'object' || view === null || Array.isArray(view)) return `views[${i}] must be an object with view and caption`
      for (const key of Object.keys(view)) if (key !== 'view' && key !== 'caption') return PLAIN_KEY.test(key) ? `${quoted(key)} is not a field of views[${i}]` : `views[${i}] holds a field a view does not have`
      const problem = textProblem(`views[${i}].view`, (view as Record<string, unknown>)['view'], NAME_MAX)
        ?? ('caption' in view ? textProblem(`views[${i}].caption`, (view as Record<string, unknown>)['caption'], SHEET_CAPTION_MAX) : null)
      if (problem) return problem
    }
  }
  return null
}

/** The length limits of each sheet text, for `jsonSchemaOf`: zod keeps them inside a function. */
const TEXT_LIMITS = new WeakMap<z.ZodTypeAny, { readonly min: number; readonly max: number }>()

/** A sheet text: its composed form, of 1 to `max` characters counted as `textLength` counts. */
function sheetText(max: number): z.ZodTypeAny {
  const text = z
    .string()
    .transform((value) => value.normalize('NFC'))
    .superRefine((value, ctx) => {
      const length = [...value].length
      if (length < 1) ctx.addIssue({ code: z.ZodIssueCode.too_small, minimum: 1, type: 'string', inclusive: true })
      if (length > max) ctx.addIssue({ code: z.ZodIssueCode.too_big, maximum: max, type: 'string', inclusive: true })
    })
  TEXT_LIMITS.set(text, { min: 1, max })
  return text
}

// ── SHT-66 (C47): the settings of the construction set, kept in the plan ──

/** SHT-66: the two drafting templates a construction set is drawn to: ISO (A sizes, metric, `A-01`) and US (ANSI sizes, ft-in, `A-101`). */
export const SET_TEMPLATES = ['iso', 'us'] as const
export type SetTemplate = (typeof SET_TEMPLATES)[number]
/** SHT-66: the schedules a set may print, by name. */
export const SET_SCHEDULES = ['doors-windows', 'rooms'] as const
export type SetSchedule = (typeof SET_SCHEDULES)[number]
/** SHT-66: the most characters of a status, a paper's name or a person's name in the title block. */
export const SET_TEXT_MAX = 80
/** SHT-66: the largest N a set's scale may have, as `grid sheet --scale` takes. */
export const SET_SCALE_MAX = 1000

const setScale = z.number().int().min(1).max(SET_SCALE_MAX)

/**
 * SHT-66 (C47): the sheet settings: the template, the paper, the scale of each kind of view (N in
 * 1:N), whether plans carry a north arrow, which dimension chains the plans carry, which schedules
 * the set prints, and the title block's status, drawn by and checked by. Every field may be left
 * out; the set then takes the template's own (`sheet/set/settings.ts`).
 */
export const SheetSettingsSchema = z
  .object({
    template: z.enum(SET_TEMPLATES).optional(),
    paper: sheetText(SET_TEXT_MAX).optional(),
    scales: z.object({ plan: setScale.optional(), elevation: setScale.optional(), section: setScale.optional() }).strict().optional(),
    north: z.boolean().optional(),
    dimensions: z.object({ overall: z.boolean().optional(), rooms: z.boolean().optional() }).strict().optional(),
    schedules: z.array(z.enum(SET_SCHEDULES)).max(SET_SCHEDULES.length).optional(),
    status: sheetText(SET_TEXT_MAX).optional(),
    drawnBy: sheetText(SET_TEXT_MAX).optional(),
    checkedBy: sheetText(SET_TEXT_MAX).optional(),
  })
  .strict()

export type SheetSettings = z.infer<typeof SheetSettingsSchema>

/**
 * SHT-66: the names of the construction set's families, in the set's order: the names a sheet
 * list may give (`list`, in a sheet file or a firm's file). SHT-75: kept here, beside the
 * schema that takes them; the set's registry (`sheet/set/families.ts`) holds a slot for each.
 */
export const SET_FAMILY_NAMES = [
  'cover', 'site', 'setting-out', 'plans', 'roof', 'services', 'elevations', 'sections',
  'interior-elevations', 'wall-types', 'details', 'structure', 'schedules', 'take-off',
] as const

export type SetFamilyName = (typeof SET_FAMILY_NAMES)[number]

/**
 * SHT-75: the settings as a sheet file beside the plan keeps them: the plan's own, and `list`,
 * the families this plan's set prints, in its order, as a firm's list names them. Kept in the
 * sheet file only, never in the plan.
 */
export const SheetFileSettingsSchema = SheetSettingsSchema.extend({
  list: z.array(z.enum(SET_FAMILY_NAMES)).max(SET_FAMILY_NAMES.length).optional(),
}).strict()

export type SheetFileSettings = z.infer<typeof SheetFileSettingsSchema>

const PARAGRAPHS = z.array(sheetText(SHEET_PARAGRAPH_MAX)).max(SHEET_PARAGRAPHS_MAX)
/** SHT-75: a list of short lines. */
const LINES = z.array(sheetText(SHEET_LINE_MAX)).max(SHEET_LINES_MAX)

export const SheetWordsSchema = z
  .object({
    version: z.literal('1'),
    name: sheetText(NAME_MAX).optional(),
    headline: sheetText(SHEET_HEADLINE_MAX).optional(),
    drawing: sheetText(NAME_MAX).optional(),
    client: sheetText(NAME_MAX).optional(),
    architect: sheetText(NAME_MAX).optional(),
    number: sheetText(SHEET_CODE_MAX).optional(),
    revision: sheetText(SHEET_CODE_MAX).optional(),
    revisionDate: z.string().regex(SHEET_DAY).optional(),
    phase: sheetText(NAME_MAX).optional(),
    intro: PARAGRAPHS.optional(),
    floors: z.record(z.string(), PARAGRAPHS).optional(),
    author: sheetText(NAME_MAX).optional(),
    logo: sheetText(IMAGE_PATH_MAX).optional(),
    brand: z.string().regex(BRAND_COLOUR).optional(),
    disclaimer: sheetText(SHEET_DISCLAIMER_MAX).optional(),
    paper: z.enum(SHEET_PAPERS).optional(),
    views: z.array(z.object({ view: sheetText(NAME_MAX), caption: sheetText(SHEET_CAPTION_MAX).optional() }).strict()).max(SHEET_VIEWS_MAX).optional(),
    viewsPerPage: z.number().int().min(VIEWS_PER_PAGE.min).max(VIEWS_PER_PAGE.max).optional(),
    pages: z.array(z.enum(SHEET_PAGE_NAMES)).max(SHEET_PAGE_NAMES.length).optional(),
    sheets: SheetFileSettingsSchema.optional(),
    idea: PARAGRAPHS.optional(),
    assumed: LINES.optional(),
    toDecide: LINES.optional(),
    notes: LINES.optional(),
    composed: sheetText(IMAGE_PATH_MAX).optional(),
  })
  .strict()

/** The words of a sheet, or throws `SheetWordsRefused` naming the field and the limit. */
export function parseSheetWords(raw: unknown, floorIds: readonly string[]): SheetWords {
  const problem = sheetWordsProblem(raw, floorIds)
  if (problem !== null) throw new SheetWordsRefused(problem)
  return SheetWordsSchema.parse(raw) as SheetWords
}

type Json = Record<string, unknown>

/**
 * JSON Schema for the zod types the sheet schema uses: a strict object, a string with limits or a pattern, a
 * sheet text, a literal, an array with a limit, a record, optional fields and (SHT-46) a list of words and
 * a number with limits. Any other zod type throws, so a
 * new kind of field fails a test instead of being left out of the schema a tool shows.
 */
export function jsonSchemaOf(schema: z.ZodTypeAny): Json {
  const def = schema._def as { typeName: string } & Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
  switch (def.typeName) {
    case 'ZodObject': {
      if (def.unknownKeys !== 'strict') throw new Error('jsonSchemaOf: only a strict object is handled')
      const shape = (schema as z.AnyZodObject).shape as Record<string, z.ZodTypeAny>
      const required = Object.entries(shape).filter(([, field]) => field._def.typeName !== 'ZodOptional').map(([key]) => key)
      return {
        type: 'object',
        properties: Object.fromEntries(Object.entries(shape).map(([key, field]) => [key, jsonSchemaOf(field)])),
        ...(required.length > 0 ? { required } : {}),
        additionalProperties: false,
      }
    }
    case 'ZodOptional':
      return jsonSchemaOf(def.innerType)
    case 'ZodString': {
      const out: Json = { type: 'string' }
      for (const check of def.checks as { kind: string; value: number }[]) {
        if (check.kind === 'min') out['minLength'] = check.value
        else if (check.kind === 'max') out['maxLength'] = check.value
        // SHT-41: a day's pattern, as a revision's day has it.
        // SHT-46: a pattern, such as the brand colour's.
        else if (check.kind === 'regex') out['pattern'] = (check as unknown as { regex: RegExp }).regex.source
        else throw new Error(`jsonSchemaOf: a string check "${check.kind}" is not handled`)
      }
      return out
    }
    case 'ZodEffects': {
      // Only a sheet text: a string whose limits are kept beside it.
      const limits = TEXT_LIMITS.get(schema)
      if (!limits) throw new Error('jsonSchemaOf: a zod effect is handled only on a sheet text')
      return { type: 'string', minLength: limits.min, maxLength: limits.max }
    }
    // SHT-46: one of a list of words, such as the paper.
    case 'ZodEnum':
      return { type: 'string', enum: [...(def.values as string[])] }
    // SHT-46: a number, whole and within limits when it says so.
    case 'ZodNumber': {
      const out: Json = { type: 'number' }
      for (const check of def.checks as { kind: string; value?: number }[]) {
        if (check.kind === 'int') out['type'] = 'integer'
        else if (check.kind === 'min') out['minimum'] = check.value
        else if (check.kind === 'max') out['maximum'] = check.value
        else throw new Error(`jsonSchemaOf: a number check "${check.kind}" is not handled`)
      }
      return out
    }
    case 'ZodLiteral':
      return { type: typeof def.value, const: def.value }
    case 'ZodArray':
      return {
        type: 'array',
        items: jsonSchemaOf(def.type),
        ...(def.maxLength ? { maxItems: def.maxLength.value } : {}),
        ...(def.minLength ? { minItems: def.minLength.value } : {}),
      }
    case 'ZodRecord':
      return { type: 'object', additionalProperties: jsonSchemaOf(def.valueType) }
    // SHT-66: a yes or no, such as whether plans carry a north arrow.
    case 'ZodBoolean':
      return { type: 'boolean' }
    default:
      throw new Error(`jsonSchemaOf: the zod type ${def.typeName} is not handled`)
  }
}

/** The schema of a sheet file as JSON Schema, for a tool that takes the words as an argument. */
export function sheetWordsJsonSchema(): Json {
  return jsonSchemaOf(SheetWordsSchema)
}


/** SHT-66: the sheet settings as JSON Schema, for the firm's file and the tools that show it. */
export function sheetSettingsJsonSchema(): Json {
  return jsonSchemaOf(SheetSettingsSchema)
}
