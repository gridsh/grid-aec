/**
 * SHT-82: one page an agent composed itself, read and held to what Grid draws on it
 * (`docs/composed-sets.md`): the elements and attributes `vector.ts` draws, each length made a
 * number in the page's own units, a `style` attribute read as the attributes it sets. Anything
 * else is refused with the page, the element and its line named, so nothing is left off the PDF
 * in silence. `title`, `desc` and `metadata` draw nothing anywhere and are passed over.
 *
 * The page's size is its outermost `svg`'s width and height in mm; its `viewBox` (or, with none,
 * CSS pixels, 96 to the inch) gives the units inside. Lengths written with a unit are those units
 * as CSS reads them in the page's units: `mm` inside a page whose viewBox is in mm is 96 / 25.4
 * of them, as in a browser.
 *
 * Pure but for the colour check, which the caller gives.
 */
import { say, type MessageKey, type Values } from '@ongrid/floorplan/messages'
import type { Attrs, SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import { SANS, SERIF } from '../fonts'
import { VECTOR_TAGS, vectorAttribute, vectorIgnores } from '../vector'
import { readSvgText, SvgUnread, type ReadNode } from './svgText'

/** A composed page is refused: one line, naming the page. */
export class ComposeRefused extends Error {
  override readonly name = 'ComposeRefused'
}

export interface ComposedPage {
  /** The page's file name, as the set names it. */
  readonly file: string
  /** Its size in millimetres. */
  readonly width: number
  readonly height: number
  /** The page as one `svg` on a sheet whose units are millimetres, as `drawVector` draws it. */
  readonly nodes: readonly SvgNode[]
  /** The font families the page names that Grid does not carry, each once, in the order met. */
  readonly notCarried: readonly string[]
}

/** The elements a composed page may hold: the ones `vector.ts` draws. */
export const COMPOSE_TAGS: readonly string[] = VECTOR_TAGS

/** Elements that draw nothing in any viewer, passed over. */
const SILENT = new Set(['title', 'desc', 'metadata'])

/** Attributes that say what a part is or which file format it is, never how it looks. */
const NAMING = new Set(['id', 'version', 'baseProfile'])

/** The largest side of a PDF page: 200 inches. */
export const PAGE_SIDE_MOST = 5080

/** A CSS length's unit in CSS pixels, the page's own units where it has no viewBox. */
const UNIT: Readonly<Record<string, number>> = { '': 1, px: 1, mm: 96 / 25.4, cm: 960 / 25.4, in: 96, pt: 96 / 72, pc: 16 }

const LENGTHS = new Set(['x', 'y', 'width', 'height', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'dx', 'dy', 'stroke-width', 'font-size'])
const SIZES = new Set(['width', 'height', 'r', 'rx', 'ry', 'stroke-width', 'font-size'])
const POSITIONS = new Set(['x', 'y', 'dx', 'dy'])

const NUMBER = '[-+]?(?:\\d+\\.?\\d*|\\.\\d+)(?:[eE][-+]?\\d+)?'
const LENGTH = new RegExp(`^\\s*(${NUMBER})\\s*(px|mm|cm|in|pt|pc)?\\s*$`)
const PAGE_MM = new RegExp(`^\\s*(${NUMBER})\\s*mm\\s*$`)
const NUMBERS = new RegExp(NUMBER, 'g')

const WORDS: Readonly<Record<string, readonly string[]>> = {
  'stroke-linecap': ['butt', 'round', 'square'],
  'stroke-linejoin': ['miter', 'round', 'bevel'],
  'fill-rule': ['nonzero', 'evenodd'],
  'text-anchor': ['start', 'middle', 'end'],
  'font-weight': ['normal', 'bold', '100', '200', '300', '400', '500', '600', '700', '800', '900'],
}

const OPACITIES = new Set(['opacity', 'fill-opacity', 'stroke-opacity'])

/** The families Grid carries, by the names a page may give them, and the face each is drawn in. */
const CARRIED: Readonly<Record<string, string>> = {
  'grid sheet sans': SANS,
  'source sans 3': SANS,
  'source sans pro': SANS,
  'sans-serif': SANS,
  'grid sheet serif': SERIF,
  'source serif 4': SERIF,
  'source serif pro': SERIF,
  serif: SERIF,
}

/**
 * The face a `font-family` list is drawn in: the first family Grid carries, else the sans; and
 * the families named before it that Grid does not carry.
 */
export function composedFace(family: string | null): { readonly face: string; readonly notCarried: readonly string[] } {
  if (family === null) return { face: SANS, notCarried: [] }
  const named = family.split(',').map((name) => name.trim().replace(/^(["'])(.*)\1$/, '$2').trim()).filter((name) => name !== '')
  const notCarried: string[] = []
  for (const name of named) {
    const face = CARRIED[name.toLowerCase()]
    if (face !== undefined) return { face, notCarried }
    notCarried.push(name)
  }
  return { face: SANS, notCarried }
}

/** Whether the canvas reads a text as a colour; the caller's, from the canvas that draws. */
export type IsColour = (value: string) => boolean

/** Reads one page. Throws `ComposeRefused`. */
export function readComposedPage(file: string, text: string, isColour: IsColour, language = 'en'): ComposedPage {
  const refuse = (key: MessageKey, values: Values = {}): never => {
    throw new ComposeRefused(say(language, key, { file: { name: file }, ...values }))
  }
  let root: ReadNode
  try {
    root = readSvgText(text, language)
  } catch (error) {
    if (error instanceof SvgUnread) return refuse('compose.page.unread', { why: error.message })
    throw error
  }
  if (root.tag !== 'svg') refuse('compose.page.root', { tag: root.tag })
  const width = PAGE_MM.exec(String(root.attrs['width'] ?? ''))?.[1]
  const height = PAGE_MM.exec(String(root.attrs['height'] ?? ''))?.[1]
  if (width === undefined || height === undefined || !(Number(width) > 0) || !(Number(height) > 0)) refuse('compose.page.size')
  const w = Number(width)
  const h = Number(height)
  if (w > PAGE_SIDE_MOST || h > PAGE_SIDE_MOST) refuse('compose.page.large', { width: w, height: h, most: PAGE_SIDE_MOST })
  const notCarried: string[] = []

  const value = (node: ReadNode, attribute: string, given: string, why: MessageKey, values: Values = {}): never =>
    refuse('compose.value', { tag: node.tag, attribute, value: given, line: node.line, why: say(language, why, values) })

  /** One attribute's value, held to what is drawn, with a length as a number in the page's units. */
  const checked = (node: ReadNode, name: string, given: string, root: boolean): string | number => {
    if (root && (name === 'width' || name === 'height')) return name === 'width' ? w : h
    if (LENGTHS.has(name)) {
      if (POSITIONS.has(name) && (node.tag === 'text' || node.tag === 'tspan') && (given.trim().match(NUMBERS) ?? []).length > 1) value(node, name, given, 'compose.why.list')
      const m = LENGTH.exec(given)
      if (m === null) return value(node, name, given, 'compose.why.length')
      const n = Number(m[1]) * UNIT[m[2] ?? '']!
      if (SIZES.has(name) && n < 0) value(node, name, given, 'compose.why.positive')
      return n
    }
    if (name === 'fill' || name === 'stroke') {
      const colour = given.trim()
      if (colour !== 'none' && !isColour(colour)) value(node, name, given, 'compose.why.colour')
      return colour
    }
    if (OPACITIES.has(name)) {
      if (!new RegExp(`^\\s*${NUMBER}\\s*$`).test(given)) value(node, name, given, 'compose.why.number')
      return Number(given)
    }
    const words = WORDS[name]
    if (words !== undefined) {
      if (!words.includes(given.trim())) value(node, name, given, 'compose.why.word', { words: words.join(', ') })
      return given.trim()
    }
    if (name === 'stroke-dasharray') {
      if (given.trim() === 'none') return 'none'
      const parts = given.trim().split(/[\s,]+/)
      const lengths = parts.map((part) => LENGTH.exec(part))
      if (lengths.some((m) => m === null)) value(node, name, given, 'compose.why.length')
      return lengths.map((m) => Number(m![1]) * UNIT[m![2] ?? '']!).join(' ')
    }
    if (name === 'transform') {
      const rest = given.replace(/(translate|scale|rotate|matrix)\s*\(([^)]*)\)/g, (whole, fn: string, args: string) => {
        const count = (args.match(NUMBERS) ?? []).length
        const fits = fn === 'translate' || fn === 'scale' ? count === 1 || count === 2 : fn === 'rotate' ? count === 1 || count === 3 : count === 6
        const clean = args.replace(NUMBERS, '').replace(/[\s,]/g, '') === ''
        return fits && clean ? ' ' : whole
      })
      if (rest.replace(/[\s,]/g, '') !== '') value(node, name, given, 'compose.why.transform')
      return given
    }
    if (name === 'viewBox') {
      const box = (given.match(NUMBERS) ?? []).map(Number)
      if (given.replace(NUMBERS, '').replace(/[\s,]/g, '') !== '' || box.length !== 4 || !(box[2]! > 0) || !(box[3]! > 0)) value(node, name, given, 'compose.why.viewBox')
      return given
    }
    if (name === 'preserveAspectRatio') {
      if (!/^\s*xMidYMid(\s+meet)?\s*$/.test(given)) value(node, name, given, 'compose.why.aspect')
      return given
    }
    if (name === 'd') {
      if (given.replace(NUMBERS, '').replace(/[MmLlHhVvCcSsQqTtAaZz\s,]/g, '') !== '') value(node, name, given, 'compose.why.path')
      return given
    }
    if (name === 'font-family') {
      for (const family of composedFace(given).notCarried) if (!notCarried.includes(family)) notCarried.push(family)
      return given
    }
    return given
  }

  /** An element's attributes: its `style` read as attributes, which it overrides, then each one checked. */
  const attrsOf = (node: ReadNode, root: boolean): Attrs => {
    const given: Record<string, string> = {}
    for (const [name, raw] of Object.entries(node.attrs)) if (name !== 'style' && raw !== undefined) given[name] = String(raw)
    const style = node.attrs['style']
    if (style !== undefined) {
      for (const declaration of String(style).split(';')) {
        if (declaration.trim() === '') continue
        const at = declaration.indexOf(':')
        if (at <= 0 || /!important/i.test(declaration)) value(node, 'style', String(style), 'compose.why.style')
        given[declaration.slice(0, at).trim()] = declaration.slice(at + 1).trim()
      }
    }
    const out: Record<string, string | number> = {}
    for (const [name, raw] of Object.entries(given)) {
      // What a part is stays on it, for the parts file to read; it draws nothing.
      if (name.startsWith('data-')) out[name] = raw
      if (vectorIgnores(name) || NAMING.has(name) || name.startsWith('xmlns:')) continue
      if (!vectorAttribute(node.tag, name)) refuse('compose.attribute', { tag: node.tag, attribute: name, line: node.line })
      out[name] = checked(node, name, raw, root)
    }
    return out
  }

  const walk = (node: ReadNode, inText: boolean, root: boolean): SvgNode => {
    if (!COMPOSE_TAGS.includes(node.tag)) refuse('compose.element', { tag: node.tag, line: node.line, tags: COMPOSE_TAGS.map((tag) => `<${tag}>`).join(', ') })
    if (node.tag === 'tspan' && !inText) refuse('compose.element.tspan', { line: node.line })
    if (inText && node.tag !== 'tspan') refuse('compose.element', { tag: node.tag, line: node.line, tags: '<tspan>' })
    const attrs = attrsOf(node, root)
    const text = inText || node.tag === 'text'
    const children = node.children
      .filter((child) => typeof child === 'string' || !SILENT.has(child.tag))
      .map((child) => (typeof child === 'string' ? child : walk(child, text, false)))
    return { tag: node.tag, attrs, children }
  }

  const page = walk(root, false, true)
  // The page on the sheet: at its corner, its size in mm, its units fitted into it as SVG fits a
  // viewBox; with none, CSS pixels.
  const viewBox = page.attrs['viewBox'] ?? `0 0 ${(w * 96) / 25.4} ${(h * 96) / 25.4}`
  const sheet: SvgNode = { tag: 'svg', attrs: { ...page.attrs, x: 0, y: 0, width: w, height: h, viewBox }, children: page.children }
  return { file, width: w, height: h, nodes: [sheet], notCarried }
}
