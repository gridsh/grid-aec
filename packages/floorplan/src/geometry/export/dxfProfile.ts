/**
 * HND-1: the DXF's export profile. Which layer each of Grid's categories goes on, and the pen of
 * that layer: its colour, line weight and line type, and the scale the file's paper layout and
 * text sizes are for.
 *
 * Grid has one neutral profile, `NEUTRAL_DXF_PROFILE`: its own `GRID-` layer names, every line in
 * the drawing's foreground colour, and line weights from the technical look's pens at 1:100. An
 * office that wants its own names and pens writes them once, in a profile file (the command reads
 * `dxf-layers.json` in the project folder); `readDxfProfile` reads it. A category the file leaves
 * out keeps its neutral pen, so a profile may name only the layers the office cares about.
 *
 * The categories, the names and the pens are Grid's own, in its own words: no office's or
 * standard's layer naming is copied here. Pure: a value in, a profile or the problems out.
 */

/** Grid's categories, in the order the layer table lists them. */
export const DXF_CATEGORIES = [
  'walls-outside',
  'walls-inside',
  'dividing-lines',
  'wall-fill',
  // VEW-120: each wall material's pattern hatch, over the walls' fill.
  'wall-hatch',
  // CNT-10: a plan with phases puts each wall on its phase's layer, and a new wall's fill apart.
  'walls-existing',
  'walls-new',
  'walls-demolished',
  'wall-fill-new',
  'rooms',
  'room-tags',
  'doors',
  'door-swings',
  'windows',
  'openings',
  'openings-above',
  // CNT-10: an opening to be demolished, as a dashed outline where it stood.
  'openings-demolished',
  // VEW-104: a new door, window or opening in a plan with phases, on a layer of its own.
  'doors-new',
  'windows-new',
  'openings-new',
  'fixtures',
  // CNT-55: an item hung above the plan's cut (a wall unit, a hood), dashed.
  'fixtures-above',
  // CNT-16: the columns, cut through as the walls are, and the structural grid's lines and names.
  'columns',
  'structural-grid',
  // VEW-100: a stated stair's flights and landings, its treads' lines, its walking line, its up
  // arrow and the break line at the plan's cut; what lies above the cut on dashed layers of their
  // own; a lift shaft's outline and cross; a void's outline and cross.
  'stairs',
  'stair-treads',
  'stair-walking-line',
  'stair-arrows',
  'stair-cut',
  'stairs-above',
  'stair-treads-above',
  'stair-walking-line-above',
  'lift-shafts',
  'voids',
  // VEW-101: the parking bays, each its outline, number and kind's mark, and the ramps between
  // floors, each its outline, middle line, arrow and slope.
  'parking-bays',
  'ramps',
  // CMD-56: the plot and the site's things, on the floor the site is drawn on, and a massing
  // floor's outline with its height.
  'site-boundary',
  'setbacks',
  'paving',
  'paths',
  'fences',
  'pools',
  'trees',
  'massing',
  // SHT-29: a section's or an elevation's DXF: what is cut (its outline and its fill), what is
  // seen beyond it or on the face, the ground line, its words and what the section takes, dashed.
  'cut',
  'cut-fill',
  'seen',
  'ground',
  'side-text',
  'assumed',
  'dimensions',
  'notes',
  'sketch',
  'facts',
  'left-out',
  'label',
  'sheet',
  'viewport'
] as const

export type DxfCategory = (typeof DXF_CATEGORIES)[number]

/** The line types a profile may name, as the file spells them, and their names in the DXF. */
export const DXF_LINETYPES = { continuous: 'Continuous', dashed: 'DASHED', dotted: 'DOTTED', 'dash-dot': 'DASHDOT' } as const

export type DxfLinetype = keyof typeof DXF_LINETYPES

/**
 * The line weights a DXF can hold, in millimetres: the format stores one of these, in hundredths
 * of a millimetre, and nothing in between.
 */
export const DXF_LINEWEIGHTS = [0, 0.05, 0.09, 0.13, 0.15, 0.18, 0.2, 0.25, 0.3, 0.35, 0.4, 0.5, 0.53, 0.6, 0.7, 0.8, 0.9, 1, 1.06, 1.2, 1.4, 1.58, 2, 2.11] as const

/** One layer's name and pen. `colour` is a drawing colour number, 1 to 255 (7 is the foreground). */
export interface DxfPen {
  readonly layer: string
  readonly colour: number
  /** Millimetres on paper, one of `DXF_LINEWEIGHTS`. */
  readonly lineweight: number
  readonly linetype: DxfLinetype
}

/** CMD-70: the units a DXF may be written in. Inches and feet and inches are both written in inches. */
export const DXF_UNITS = ['mm', 'cm', 'm', 'in', 'ft-in'] as const

export type DxfUnit = (typeof DXF_UNITS)[number]

/**
 * VEW-115: what the blocks and their attributes are called. `prefix` starts every block Grid names
 * (`GRID-DOOR-900x2100-W200`, `GRID-BED-1400x2000`); `roomTag` is the room tag's block, and the
 * attribute tags are the ones a CAD program reads the room's and the opening's values by.
 */
export interface DxfBlockNames {
  readonly prefix: string
  readonly roomTag: string
  readonly roomTagAttributes: { readonly number: string; readonly name: string; readonly area: string }
  readonly openingAttributes: { readonly mark: string; readonly type: string; readonly width: string; readonly height: string; readonly sill: string }
}

/** Grid's own block and attribute names, the ones a file has always had. */
export const NEUTRAL_DXF_BLOCKS: DxfBlockNames = {
  prefix: 'GRID-',
  roomTag: 'GRID-ROOM-TAG',
  roomTagAttributes: { number: 'NUMBER', name: 'NAME', area: 'AREA' },
  openingAttributes: { mark: 'MARK', type: 'TYPE', width: 'WIDTH', height: 'HEIGHT', sill: 'SILL' }
}

export interface DxfProfile {
  /** CMD-70: the unit the file is written in; left out, the plan's display unit, else metres. */
  readonly units?: DxfUnit
  /** The scale the paper layout shows the plan at, and the text is sized for: 100 is 1:100. */
  readonly scale: number
  readonly pens: Readonly<Record<DxfCategory, DxfPen>>
  /** VEW-115: the block and attribute names; left out, `NEUTRAL_DXF_BLOCKS`. */
  readonly blocks?: DxfBlockNames
}

const pen = (layer: string, lineweight: number, colour = 7, linetype: DxfLinetype = 'continuous'): DxfPen => ({ layer, colour, lineweight, linetype })

/**
 * Grid's neutral profile. The layer names that were in the file before HND-1 are kept, so a tool
 * keyed to them still finds them. The sketch's layer is a prefix: each category goes on
 * `GRID-SKETCH-` and its name. The viewport's layer is not plotted.
 */
export const NEUTRAL_DXF_PROFILE: DxfProfile = {
  scale: 100,
  pens: {
    'walls-outside': pen('GRID-WALLS-EXTERIOR', 0.5),
    'walls-inside': pen('GRID-WALLS-INTERIOR', 0.35),
    'dividing-lines': pen('GRID-WALLS-VIRTUAL', 0.18, 7, 'dashed'),
    'wall-fill': pen('GRID-WALLS-FILL', 0, 8),
    // VEW-120: a material's hatch in the finest pen, as the technical look draws it.
    'wall-hatch': pen('GRID-WALLS-HATCH', 0.13),
    'walls-existing': pen('GRID-WALLS-EXISTING', 0.35),
    'walls-new': pen('GRID-WALLS-NEW', 0.5),
    'walls-demolished': pen('GRID-WALLS-DEMOLISHED', 0.25, 7, 'dashed'),
    'wall-fill-new': pen('GRID-WALLS-FILL-NEW', 0),
    rooms: pen('GRID-ROOMS', 0.13),
    'room-tags': pen('GRID-ROOM-TAGS', 0.18),
    doors: pen('GRID-DOORS', 0.25),
    'door-swings': pen('GRID-DOOR-SWINGS', 0.13),
    windows: pen('GRID-WINDOWS', 0.18),
    openings: pen('GRID-OPENINGS', 0.18),
    // CNT-14: what a door's or window's symbol shows above the cut or hidden in the wall, dashed,
    // in the technical look's pen for what lies above (fine, 0.18 at 1:100).
    'openings-above': pen('GRID-OPENINGS-ABOVE', 0.18, 7, 'dashed'),
    'openings-demolished': pen('GRID-OPENINGS-DEMOLISHED', 0.18, 7, 'dashed'),
    // VEW-104: the new doors, windows and openings, each with its kind's pen.
    'doors-new': pen('GRID-DOORS-NEW', 0.25),
    'windows-new': pen('GRID-WINDOWS-NEW', 0.18),
    'openings-new': pen('GRID-OPENINGS-NEW', 0.18),
    fixtures: pen('GRID-FIXTURES', 0.13),
    // CNT-55: what hangs above the cut, dashed, as what an opening's symbol shows above it.
    'fixtures-above': pen('GRID-FIXTURES-ABOVE', 0.13, 7, 'dashed'),
    // CNT-16: a column with the outside walls' pen, filled; the grid's lines a fine chain line.
    columns: pen('GRID-COLUMNS', 0.5),
    'structural-grid': pen('GRID-STRUCTURAL-GRID', 0.13, 7, 'dash-dot'),
    // VEW-100: a stair's outline in an inside wall's lighter pen, its lines inside it fine, and
    // what lies above the cut dashed, as the technical look draws it.
    stairs: pen('GRID-STAIRS', 0.25),
    'stair-treads': pen('GRID-STAIR-TREADS', 0.13),
    'stair-walking-line': pen('GRID-STAIR-WALKLINE', 0.13),
    'stair-arrows': pen('GRID-STAIR-ARROWS', 0.13),
    'stair-cut': pen('GRID-STAIR-CUT', 0.18),
    'stairs-above': pen('GRID-STAIRS-ABOVE', 0.18, 7, 'dashed'),
    'stair-treads-above': pen('GRID-STAIR-TREADS-ABOVE', 0.13, 7, 'dashed'),
    'stair-walking-line-above': pen('GRID-STAIR-WALKLINE-ABOVE', 0.13, 7, 'dashed'),
    'lift-shafts': pen('GRID-LIFT-SHAFTS', 0.18),
    voids: pen('GRID-VOIDS', 0.18),
    // VEW-101: a bay's marking and a ramp in the stair's pen, as the technical look draws them.
    'parking-bays': pen('GRID-PARKING-BAYS', 0.18),
    ramps: pen('GRID-RAMPS', 0.25),
    // CMD-56: the plot's boundary a bold chain line, as a site plan draws it; the set-backs dashed
    // inside it; the things on the ground fine; a massing floor's outline as an outside wall's.
    'site-boundary': pen('GRID-SITE-BOUNDARY', 0.35, 7, 'dash-dot'),
    setbacks: pen('GRID-SITE-SETBACKS', 0.18, 7, 'dashed'),
    paving: pen('GRID-SITE-PAVING', 0.13),
    paths: pen('GRID-SITE-PATHS', 0.13),
    fences: pen('GRID-SITE-FENCES', 0.18),
    pools: pen('GRID-SITE-POOLS', 0.18),
    trees: pen('GRID-SITE-TREES', 0.13),
    massing: pen('GRID-MASSING', 0.5),
    // SHT-29: the cut heaviest, its fill in the walls' fill colour, the ground heavier still.
    cut: pen('GRID-CUT', 0.5),
    'cut-fill': pen('GRID-CUT-FILL', 0, 8),
    seen: pen('GRID-SEEN', 0.18),
    ground: pen('GRID-GROUND', 0.7),
    'side-text': pen('GRID-SIDE-TEXT', 0.18),
    assumed: pen('GRID-ASSUMED', 0.18, 7, 'dashed'),
    dimensions: pen('GRID-DIMENSIONS', 0.13),
    notes: pen('GRID-NOTES', 0.18),
    sketch: pen('GRID-SKETCH', 0.18),
    facts: pen('GRID-FACTS', 0.13),
    'left-out': pen('GRID-LEFT-OUT', 0.18),
    label: pen('GRID-LABELS', 0.18),
    sheet: pen('GRID-SHEET', 0.35),
    viewport: pen('GRID-VIEWPORT', 0.13)
  }
}

/**
 * VEW-115: the naming styles a profile may start from, `"preset"` in the file. Each is Grid's own
 * style, named by how it looks and not after any standard: `grid` (the layers and blocks as Grid
 * names them), `plain` (the same names without the `GRID-` start) and `discipline` (the same
 * names starting `A-`). A preset sets every layer's name and the blocks' prefix, never a pen.
 */
export const DXF_PRESETS = { grid: 'GRID-', plain: '', discipline: 'A-' } as const

export type DxfPreset = keyof typeof DXF_PRESETS

const presetName = (name: string, start: string): string => start + name.replace(/^GRID-/, '')

/** The scales a profile may state: 1:1 to 1:1000. */
export const DXF_SCALE_RANGE = { min: 1, max: 1000 } as const

/** The longest layer name a profile may give, in characters. */
export const DXF_LAYER_NAME_MAX = 255

/** What a layer name may not hold: the characters CAD programs keep for themselves. */
const LAYER_NAME_REFUSED = /[<>/\\":;?*|=,`\p{Cc}\p{Cf}]/u

/** One reading of a profile: the profile, or every problem with it, each naming the part. */
export type DxfProfileReading = { readonly profile: DxfProfile } | { readonly problems: readonly string[] }

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

/**
 * A profile as a file states it: `{ "scale": 100, "units": "mm", "layers": { "<category>": { "layer", "colour",
 * "lineweight", "linetype" } } }`, every part optional. Every unknown key and every value out of
 * range is a problem, named by where it is (`layers.doors.colour`) and what it may be; the text
 * of the value is never repeated.
 */
export function readDxfProfile(value: unknown): DxfProfileReading {
  const problems: string[] = []
  if (!isRecord(value)) return { problems: ['the profile must be an object with "scale" and "layers"'] }
  for (const key of Object.keys(value)) if (!['scale', 'layers', 'units', 'preset', 'blocks'].includes(key)) problems.push(`"${keyName(key)}" is not a part of a profile: use "scale", "units", "preset", "layers" and "blocks"`)

  let scale = NEUTRAL_DXF_PROFILE.scale
  if (value['scale'] !== undefined) {
    const given = value['scale']
    if (typeof given !== 'number' || !Number.isInteger(given) || given < DXF_SCALE_RANGE.min || given > DXF_SCALE_RANGE.max) {
      problems.push(`scale must be a whole number from ${DXF_SCALE_RANGE.min} to ${DXF_SCALE_RANGE.max} (100 is 1:100)`)
    } else scale = given
  }

  let units: DxfUnit | undefined
  if (value['units'] !== undefined) {
    const given = value['units']
    if (typeof given !== 'string' || !(DXF_UNITS as readonly string[]).includes(given)) problems.push(`units must be one of ${DXF_UNITS.join(', ')}`)
    else units = given as DxfUnit
  }

  let preset: DxfPreset | undefined
  if (value['preset'] !== undefined) {
    const given = value['preset']
    if (typeof given !== 'string' || !Object.hasOwn(DXF_PRESETS, given)) problems.push(`preset must be one of ${Object.keys(DXF_PRESETS).join(', ')}`)
    else preset = given as DxfPreset
  }
  const start = preset === undefined ? NEUTRAL_DXF_BLOCKS.prefix : DXF_PRESETS[preset]
  // A preset renames every layer, keeping Grid's pens; the file's own layers then win.
  const base: Record<DxfCategory, DxfPen> = { ...NEUTRAL_DXF_PROFILE.pens }
  if (preset !== undefined) for (const category of DXF_CATEGORIES) base[category] = { ...base[category], layer: presetName(base[category].layer, start) }
  const pens: Record<DxfCategory, DxfPen> = { ...base }
  const layers = value['layers']
  if (layers !== undefined && !isRecord(layers)) problems.push('layers must be an object, one entry per category')
  if (isRecord(layers)) {
    for (const [category, given] of Object.entries(layers)) {
      if (!(DXF_CATEGORIES as readonly string[]).includes(category)) {
        problems.push(`layers."${keyName(category)}" is not one of Grid's categories: ${DXF_CATEGORIES.join(', ')}`)
        continue
      }
      const read = readPen(`layers.${category}`, given, base[category as DxfCategory], problems)
      if (read !== null) pens[category as DxfCategory] = read
    }
  }

  // One layer, one pen: two categories may share a layer only when they draw it alike.
  const byLayer = new Map<string, DxfCategory>()
  for (const category of DXF_CATEGORIES) {
    const name = pens[category].layer.toUpperCase()
    const first = byLayer.get(name)
    if (first === undefined) byLayer.set(name, category)
    else if (!samePen(pens[first], pens[category])) problems.push(`layers.${first} and layers.${category} name the same layer with different pens: give them one pen, or a layer each`)
  }
  const blocks = readBlocks(value['blocks'], start, problems)
  if (problems.length > 0) return { problems }
  const stated = preset !== undefined || value['blocks'] !== undefined
  return { profile: { scale, pens, ...(units === undefined ? {} : { units }), ...(stated ? { blocks } : {}) } }
}

/** What a block or attribute name may not hold: as a layer's, and a space, which a tag cannot hold. */
const TAG_REFUSED = /[<>/\\":;?*|=,`\s\p{Cc}\p{Cf}]/u

const ROOM_TAG_PARTS = ['number', 'name', 'area'] as const
const OPENING_PARTS = ['mark', 'type', 'width', 'height', 'sill'] as const

/**
 * VEW-115: the file's `blocks`: `prefix` (empty is allowed), `roomTag`, `roomTagAttributes` and
 * `openingAttributes`. What is left out is Grid's name, with the prefix the preset gives; a
 * `roomTag` left out is the prefix and `ROOM-TAG`.
 */
function readBlocks(given: unknown, start: string, problems: string[]): DxfBlockNames {
  let prefix = start
  let roomTag: string | undefined
  const tags = { ...NEUTRAL_DXF_BLOCKS.roomTagAttributes }
  const marks = { ...NEUTRAL_DXF_BLOCKS.openingAttributes }
  if (given !== undefined) {
    if (!isRecord(given)) problems.push('blocks must be an object with "prefix", "roomTag", "roomTagAttributes" or "openingAttributes"')
    else {
      for (const key of Object.keys(given)) {
        if (!['prefix', 'roomTag', 'roomTagAttributes', 'openingAttributes'].includes(key)) problems.push(`blocks."${keyName(key)}" is not a part of blocks: use "prefix", "roomTag", "roomTagAttributes" or "openingAttributes"`)
      }
      const nameOk = (where: string, name: unknown, empty: boolean): name is string => {
        const ok = typeof name === 'string' && (empty || name.length > 0) && [...name].length <= DXF_LAYER_NAME_MAX && !LAYER_NAME_REFUSED.test(name) && !name.startsWith('*') && name.trim() === name
        if (!ok) problems.push(`${where} must be a name of ${empty ? 0 : 1} to ${DXF_LAYER_NAME_MAX} characters, with no space at either end, no * at the start and none of < > / \\ " : ; ? * | = , \` or a control character`)
        return ok
      }
      if (given['prefix'] !== undefined && nameOk('blocks.prefix', given['prefix'], true)) prefix = given['prefix'] as string
      if (given['roomTag'] !== undefined && nameOk('blocks.roomTag', given['roomTag'], false)) roomTag = given['roomTag'] as string
      const attributes = <K extends string>(key: string, parts: readonly K[], into: Record<K, string>): void => {
        const stated = given[key]
        if (stated === undefined) return
        if (!isRecord(stated)) return void problems.push(`blocks.${key} must be an object with ${parts.map((part) => `"${part}"`).join(', ')} (each optional)`)
        for (const part of Object.keys(stated)) {
          if (!(parts as readonly string[]).includes(part)) problems.push(`blocks.${key}."${keyName(part)}" is not an attribute: use ${parts.map((p) => `"${p}"`).join(', ')}`)
        }
        for (const part of parts) {
          const tag = stated[part]
          if (tag === undefined) continue
          if (typeof tag !== 'string' || tag.length === 0 || [...tag].length > DXF_LAYER_NAME_MAX || TAG_REFUSED.test(tag)) problems.push(`blocks.${key}.${part} must be a tag of 1 to ${DXF_LAYER_NAME_MAX} characters with no space and none of < > / \\ " : ; ? * | = , \` or a control character`)
          else into[part] = tag
        }
        const seen = new Map<string, K>()
        for (const part of parts) {
          const first = seen.get(into[part].toUpperCase())
          if (first !== undefined) problems.push(`blocks.${key}.${first} and blocks.${key}.${part} give the same tag: each attribute needs a tag of its own`)
          else seen.set(into[part].toUpperCase(), part)
        }
      }
      attributes('roomTagAttributes', ROOM_TAG_PARTS, tags)
      attributes('openingAttributes', OPENING_PARTS, marks)
    }
  }
  return { prefix, roomTag: roomTag ?? `${prefix}ROOM-TAG`, roomTagAttributes: tags, openingAttributes: marks }
}

/** A key as a problem names it: cut short, and without what could break the line. */
function keyName(key: string): string {
  const plain = key.replace(/[\p{Cc}\p{Cf}"\\]/gu, '?')
  return plain.length > 40 ? `${plain.slice(0, 40)}…` : plain
}

const samePen = (a: DxfPen, b: DxfPen): boolean => a.colour === b.colour && a.lineweight === b.lineweight && a.linetype === b.linetype

function readPen(where: string, given: unknown, neutral: DxfPen, problems: string[]): DxfPen | null {
  if (!isRecord(given)) {
    problems.push(`${where} must be an object with "layer", "colour", "lineweight" or "linetype"`)
    return null
  }
  const before = problems.length
  for (const key of Object.keys(given)) {
    if (!['layer', 'colour', 'lineweight', 'linetype'].includes(key)) problems.push(`${where}."${keyName(key)}" is not a part of a layer: use "layer", "colour", "lineweight" or "linetype"`)
  }
  const { layer = neutral.layer, colour = neutral.colour, lineweight = neutral.lineweight, linetype = neutral.linetype } = given
  if (typeof layer !== 'string' || layer.trim() !== layer || layer.length === 0 || [...layer].length > DXF_LAYER_NAME_MAX || LAYER_NAME_REFUSED.test(layer)) {
    problems.push(`${where}.layer must be a name of 1 to ${DXF_LAYER_NAME_MAX} characters, with no space at either end and none of < > / \\ " : ; ? * | = , \` or a control character`)
  }
  if (typeof colour !== 'number' || !Number.isInteger(colour) || colour < 1 || colour > 255) problems.push(`${where}.colour must be a whole number from 1 to 255 (7 is the drawing's foreground)`)
  if (typeof lineweight !== 'number' || !(DXF_LINEWEIGHTS as readonly number[]).includes(lineweight)) problems.push(`${where}.lineweight must be one of these millimetres: ${DXF_LINEWEIGHTS.join(', ')}`)
  if (typeof linetype !== 'string' || !Object.hasOwn(DXF_LINETYPES, linetype)) problems.push(`${where}.linetype must be one of ${Object.keys(DXF_LINETYPES).join(', ')}`)
  return problems.length > before ? null : { layer: layer as string, colour: colour as number, lineweight: lineweight as number, linetype: linetype as DxfLinetype }
}
