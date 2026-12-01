/**
 * SHT-43: a small reader of the SVG Grid writes (`toSvg`): its elements, their attributes and their
 * words, and the points of a path. The reference set's checks read a drawing's file through it, as
 * a person's tools would, and never the picture's own tree.
 *
 * It reads what `toSvg` writes (every element closed by its end tag or `/>`, attributes in double
 * quotes, text escaped) and nothing more: no comments, no CDATA, no entities but the five.
 *
 * Pure: no DOM.
 */

export interface SvgElement {
  readonly tag: string
  readonly attrs: Readonly<Record<string, string>>
  readonly children: readonly SvgElement[]
  /** The element's own words, its children's left out. */
  readonly text: string
}

interface Building {
  tag: string
  attrs: Record<string, string>
  children: SvgElement[]
  text: string
}

const unescape = (text: string): string => text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')

/** The SVG's root element. Throws on markup it cannot read. */
export function readSvg(svg: string): SvgElement {
  const root: Building = { tag: '#root', attrs: {}, children: [], text: '' }
  const open: Building[] = [root]
  const token = /<(\/?)([A-Za-z][\w:.-]*)((?:\s+[\w:.-]+="[^"]*")*)\s*(\/?)>|<\?[^>]*\?>|([^<]+)/g
  let at = 0
  for (let m = token.exec(svg); m !== null; m = token.exec(svg)) {
    if (m.index !== at) throw new SyntaxError(`svg-read: ${at}`)
    at = token.lastIndex
    const [, closing, tag, attrText, selfClosing, words] = m
    const top = open[open.length - 1]!
    if (words !== undefined) {
      top.text += unescape(words)
      continue
    }
    if (tag === undefined) continue
    if (closing === '/') {
      if (top.tag !== tag || open.length === 1) throw new SyntaxError(`svg-read: </${tag}>`)
      open.pop()
      open[open.length - 1]!.children.push(top)
      continue
    }
    const attrs: Record<string, string> = {}
    for (const a of (attrText ?? '').matchAll(/([\w:.-]+)="([^"]*)"/g)) attrs[a[1]!] = unescape(a[2]!)
    const element: Building = { tag, attrs, children: [], text: '' }
    if (selfClosing === '/') top.children.push(element)
    else open.push(element)
  }
  if (at !== svg.length || open.length !== 1) throw new SyntaxError('svg-read: unclosed')
  const first = root.children[0]
  if (first === undefined) throw new SyntaxError('svg-read: empty')
  return first
}

/** Every element under `root`, itself first, in the file's order. */
export function allElements(root: SvgElement): SvgElement[] {
  const out: SvgElement[] = []
  const walk = (e: SvgElement): void => {
    out.push(e)
    for (const c of e.children) walk(c)
  }
  walk(root)
  return out
}

/** The elements under `root` whose `data-part` is `part`. */
export function partsOf(root: SvgElement, part: string): SvgElement[] {
  return allElements(root).filter((e) => e.attrs['data-part'] === part)
}

/** An element's words and its children's, in order. */
export function wordsOf(e: SvgElement): string {
  return e.text + e.children.map(wordsOf).join('')
}

export interface Point {
  readonly x: number
  readonly y: number
}

/**
 * The points of a path's `d`, one list a subpath, in the file's units (y down). It reads the
 * commands Grid writes, M, L, H, V and Z, absolute or relative.
 */
export function pathPoints(d: string): Point[][] {
  const out: Point[][] = []
  let current: Point[] = []
  let here: Point = { x: 0, y: 0 }
  let start: Point = here
  for (const m of d.matchAll(/([MLHVZmlhvz])([^MLHVZmlhvz]*)/g)) {
    const command = m[1]!
    const numbers = (m[2]!.match(/-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) ?? []).map(Number)
    const relative = command === command.toLowerCase()
    const upper = command.toUpperCase()
    if (upper === 'Z') {
      if (current.length > 0) current.push(start)
      here = start
      continue
    }
    if (upper === 'H' || upper === 'V') {
      for (const n of numbers) {
        here = upper === 'H' ? { x: relative ? here.x + n : n, y: here.y } : { x: here.x, y: relative ? here.y + n : n }
        current.push(here)
      }
      continue
    }
    for (let i = 0; i + 1 < numbers.length; i += 2) {
      const p = relative ? { x: here.x + numbers[i]!, y: here.y + numbers[i + 1]! } : { x: numbers[i]!, y: numbers[i + 1]! }
      if (upper === 'M' && i === 0) {
        if (current.length > 0) out.push(current)
        current = [p]
        start = p
      } else current.push(p)
      here = p
    }
  }
  if (current.length > 0) out.push(current)
  return out
}

/** A number attribute, or null when it is missing or no number. */
export function numberAttr(e: SvgElement, name: string): number | null {
  const text = e.attrs[name]
  if (text === undefined || text.trim() === '') return null
  const value = Number(text)
  return Number.isFinite(value) ? value : null
}

/** A `translate(a b) scale(s)` transform as its three numbers; null for any other. */
export function translateScale(transform: string | undefined): { readonly x: number; readonly y: number; readonly scale: number } | null {
  const m = /^\s*translate\(\s*(-?[\d.e+-]+)[\s,]+(-?[\d.e+-]+)\s*\)\s*scale\(\s*(-?[\d.e+-]+)\s*\)\s*$/i.exec(transform ?? '')
  if (m === null) return null
  const [x, y, scale] = [Number(m[1]), Number(m[2]), Number(m[3])]
  return Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(scale) ? { x, y, scale } : null
}
