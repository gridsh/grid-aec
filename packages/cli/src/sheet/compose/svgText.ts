/**
 * SHT-82: an SVG page's text read into the element tree Grid draws (`SvgNode`), as XML reads it:
 * elements, their attributes and the text inside `text` and `tspan`. It knows XML's five named
 * entities and numeric character references, comments, CDATA, processing instructions and a
 * DOCTYPE with no declarations of its own, and nothing else: a page that needs more is refused,
 * the line named, so nothing on it is read wrong in silence.
 *
 * Text is spaced as SVG spaces it by default: line breaks and tabs are spaces, runs of spaces
 * are one, and a text's first and last spaces go. Text outside a `text` draws nothing in SVG and
 * is not kept.
 *
 * Pure: no file, no canvas.
 */
import { say, type MessageKey, type Values } from '@ongrid/floorplan/messages'
import type { SvgNode } from '@ongrid/viewer/src/picture/svgNode'

/** An element read, with the line its start tag is on, for a refusal to name. */
export interface ReadNode extends SvgNode {
  readonly line: number
  readonly children: readonly (ReadNode | string)[]
}

/** The page is not XML Grid reads. `message` says why, in the language asked for. */
export class SvgUnread extends Error {
  override readonly name = 'SvgUnread'
}

/** Elements nested deeper than this are refused: no drawing needs it, and a hostile file could. */
export const DEPTH_MOST = 256

const NAMED: Readonly<Record<string, string>> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" }

const NAME = /[A-Za-z_][\w.:-]*/y
const SPACE = /[ \t\r\n]*/y
const ATTRIBUTE = /([A-Za-z_][\w.:-]*)[ \t\r\n]*=[ \t\r\n]*("([^"<]*)"|'([^'<]*)')/y

/** Reads an SVG page into its root element. Throws `SvgUnread`. */
export function readSvgText(text: string, language = 'en'): ReadNode {
  const fail = (key: MessageKey, values: Values = {}): never => {
    throw new SvgUnread(say(language, key, values))
  }
  const source = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
  const lineAt = (index: number): number => {
    let n = 1
    for (let i = source.indexOf('\n'); i !== -1 && i < index; i = source.indexOf('\n', i + 1)) n++
    return n
  }
  const decode = (raw: string, start: number): string =>
    raw.replace(/&([^;&\s]*);?/g, (whole, name: string, offset: number) => {
      if (!whole.endsWith(';')) return fail('compose.parse.entity', { name: `&${name}`, line: lineAt(start + offset) })
      if (Object.hasOwn(NAMED, name)) return NAMED[name]!
      const code = /^#x([0-9a-fA-F]+)$/.exec(name)?.[1] ?? null
      const decimal = /^#(\d+)$/.exec(name)?.[1] ?? null
      const point = code !== null ? Number.parseInt(code, 16) : decimal !== null ? Number.parseInt(decimal, 10) : Number.NaN
      if (!Number.isFinite(point) || point > 0x10ffff || point === 0) return fail('compose.parse.entity', { name: whole, line: lineAt(start + offset) })
      return String.fromCodePoint(point)
    })

  interface Open { tag: string; attrs: Record<string, string>; children: (ReadNode | string)[]; line: number }
  const stack: Open[] = []
  let root: ReadNode | null = null
  let i = 0
  const close = (open: Open): void => {
    const node: ReadNode = { tag: open.tag, attrs: open.attrs, children: open.children, line: open.line }
    const parent = stack[stack.length - 1]
    if (parent) parent.children.push(node)
    else if (root === null) root = node
    else fail('compose.parse.twoRoots', { line: open.line })
  }
  while (i < source.length) {
    const lt = source.indexOf('<', i)
    const textEnd = lt === -1 ? source.length : lt
    if (textEnd > i) {
      const piece = source.slice(i, textEnd)
      if (stack.length > 0) stack[stack.length - 1]!.children.push(decode(piece, i))
      else if (piece.trim() !== '') fail('compose.parse.syntax', { line: lineAt(i) })
      i = textEnd
      continue
    }
    if (source.startsWith('<!--', i)) {
      const end = source.indexOf('-->', i + 4)
      if (end === -1) fail('compose.parse.end')
      i = end + 3
      continue
    }
    if (source.startsWith('<![CDATA[', i)) {
      const end = source.indexOf(']]>', i + 9)
      if (end === -1) fail('compose.parse.end')
      if (stack.length > 0) stack[stack.length - 1]!.children.push(source.slice(i + 9, end))
      i = end + 3
      continue
    }
    if (source.startsWith('<?', i)) {
      const end = source.indexOf('?>', i + 2)
      if (end === -1) fail('compose.parse.end')
      i = end + 2
      continue
    }
    if (source.startsWith('<!DOCTYPE', i)) {
      const end = source.indexOf('>', i)
      if (end === -1) fail('compose.parse.end')
      if (source.slice(i, end).includes('[')) fail('compose.parse.doctype')
      i = end + 1
      continue
    }
    if (source.startsWith('</', i)) {
      NAME.lastIndex = i + 2
      const name = NAME.exec(source)?.[0]
      const end = source.indexOf('>', i)
      if (name === undefined || end === -1 || source.slice(i + 2 + name.length, end).trim() !== '') fail('compose.parse.syntax', { line: lineAt(i) })
      const open = stack.pop()
      if (open === undefined || open.tag !== name) fail('compose.parse.close', { tag: name!, line: lineAt(i) })
      close(open!)
      i = end + 1
      continue
    }
    // A start tag.
    const start = i
    NAME.lastIndex = i + 1
    const tag = NAME.exec(source)?.[0]
    if (tag === undefined) fail('compose.parse.syntax', { line: lineAt(i) })
    i += 1 + tag!.length
    const attrs: Record<string, string> = {}
    for (;;) {
      SPACE.lastIndex = i
      SPACE.exec(source)
      i = SPACE.lastIndex
      if (source.startsWith('/>', i) || source[i] === '>') break
      ATTRIBUTE.lastIndex = i
      const m = ATTRIBUTE.exec(source)
      if (m === null || ATTRIBUTE.lastIndex === i) fail('compose.parse.syntax', { line: lineAt(i) })
      const name = m![1]!
      if (Object.hasOwn(attrs, name)) fail('compose.parse.syntax', { line: lineAt(i) })
      attrs[name] = decode(m![3] ?? m![4] ?? '', i)
      i = ATTRIBUTE.lastIndex
      if (i < source.length && !/[ \t\r\n/>]/.test(source[i]!)) fail('compose.parse.syntax', { line: lineAt(i) })
    }
    if (i >= source.length) fail('compose.parse.end')
    const open: Open = { tag: tag!, attrs, children: [], line: lineAt(start) }
    if (stack.length >= DEPTH_MOST) fail('compose.parse.deep', { most: DEPTH_MOST })
    if (source.startsWith('/>', i)) {
      close(open)
      i += 2
    } else {
      stack.push(open)
      i += 1
    }
  }
  if (stack.length > 0) fail('compose.parse.unclosed', { tag: stack[stack.length - 1]!.tag, line: stack[stack.length - 1]!.line })
  if (root === null) fail('compose.parse.empty')
  return spaced(root!)
}

const TEXTS = new Set(['text', 'tspan'])

/** The tree with text spaced as SVG spaces it, and text outside a `text` left out. */
function spaced(node: ReadNode): ReadNode {
  if (node.tag === 'text') return spaceText(node)
  return { ...node, children: node.children.filter((child): child is ReadNode => typeof child !== 'string').map(spaced) }
}

/**
 * One `text`: every piece in it, through its `tspan`s, spaced as one run of words, so a space
 * between two pieces is kept once and the text's own first and last spaces go.
 */
function spaceText(text: ReadNode): ReadNode {
  let lastSpace = true
  const pieces: { holder: (ReadNode | string)[]; index: number }[] = []
  const walk = (node: ReadNode): ReadNode => {
    const children: (ReadNode | string)[] = []
    for (const child of node.children) {
      if (typeof child !== 'string') {
        children.push(TEXTS.has(child.tag) ? walk(child) : child)
        continue
      }
      let piece = child.replace(/[\t\r\n]/g, ' ').replace(/ {2,}/g, ' ')
      if (lastSpace && piece.startsWith(' ')) piece = piece.slice(1)
      if (piece === '') continue
      lastSpace = piece.endsWith(' ')
      pieces.push({ holder: children, index: children.length })
      children.push(piece)
    }
    return { ...node, children }
  }
  const done = walk(text)
  const last = pieces[pieces.length - 1]
  if (last !== undefined) {
    const piece = (last.holder[last.index] as string).replace(/ $/, '')
    if (piece === '') last.holder.splice(last.index, 1)
    else last.holder[last.index] = piece
  }
  return done
}
