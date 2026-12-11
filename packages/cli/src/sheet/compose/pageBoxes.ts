/**
 * SHT-82: each page of the PDF its exact size. Skia's PDF writer makes a page a whole number of
 * points, so an A3 page asked for at 1190.55 by 841.89 points is written 1191 by 842. Its drawing
 * is set from the top-left corner, at the page's top, so this writes each page's box as the size
 * asked for, hung from that same top: `[0 842-841.89 1190.55 842]`. Nothing drawn moves.
 *
 * It knows only the file Skia writes: a classic cross reference table, the page tree, a page's
 * box written `[0 0 w h]`. A file not shaped so is returned as it came.
 */

/** A number as a PDF writes it: at most four decimals, no exponent. */
const written = (n: number): string => {
  const r = Math.round(n * 1e4) / 1e4
  return r === 0 ? '0' : String(r)
}

/** The PDF with each page, in page order, its size in points from `sizes`. */
export function exactPageBoxes(pdf: Uint8Array, sizes: readonly { readonly width: number; readonly height: number }[]): Uint8Array {
  const file = Buffer.from(pdf).toString('latin1')
  const startxref = /startxref\s+(\d+)\s+%%EOF\s*$/.exec(file)
  if (!startxref) return pdf
  const at = Number(startxref[1])
  const table = /^xref\n0 (\d+)\n((?:\d{10} \d{5} [nf] ?\n)+)(trailer[\s\S]*?)startxref/.exec(file.slice(at))
  if (!table) return pdf
  const entries = [...table[2]!.matchAll(/(\d{10}) (\d{5}) ([nf])/g)].map((m, id) => ({ id, offset: Number(m[1]), gen: m[2]!, used: m[3] === 'n' }))
  if (entries.length !== Number(table[1])) return pdf
  const live = entries.filter((e) => e.used).sort((a, b) => a.offset - b.offset)
  const first = live[0]
  if (!first) return pdf
  const segments = new Map<number, string>()
  live.forEach((entry, i) => segments.set(entry.id, file.slice(entry.offset, live[i + 1]?.offset ?? at)))

  // The pages in order: the page tree's kids, from its root down.
  const dict = (segment: string): string => {
    const stream = segment.indexOf('stream')
    return stream === -1 ? segment : segment.slice(0, stream)
  }
  const root = [...segments.entries()].find(([, segment]) => /\/Type\s*\/Pages\b/.test(dict(segment)) && !/\/Parent\b/.test(dict(segment)))
  if (!root) return pdf
  const pages: number[] = []
  const visit = (id: number, depth: number): void => {
    const segment = segments.get(id)
    if (segment === undefined || depth > 64) return
    const kids = /\/Kids\s*\[([^\]]*)\]/.exec(dict(segment))
    if (kids === null) {
      pages.push(id)
      return
    }
    for (const [, kid] of kids[1]!.matchAll(/(\d+)\s+0\s+R/g)) visit(Number(kid), depth + 1)
  }
  visit(root[0], 0)
  if (pages.length !== sizes.length) return pdf
  for (const [k, id] of pages.entries()) {
    const segment = segments.get(id)!
    const size = sizes[k]!
    const box = /\/MediaBox\s*\[\s*0\s+0\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)\s*\]/.exec(segment)
    if (box === null) return pdf
    const top = Number(box[2])
    segments.set(id, segment.replace(box[0], `/MediaBox [0 ${written(top - size.height)} ${written(size.width)} ${written(top)}]`))
  }

  let out = file.slice(0, first.offset)
  const moved = new Map<number, number>()
  for (const entry of live) {
    moved.set(entry.id, out.length)
    out += segments.get(entry.id)!
  }
  const rows = entries.map((e) => `${String(e.used ? moved.get(e.id) : e.offset).padStart(10, '0')} ${e.gen} ${e.used ? 'n' : 'f'} \n`).join('')
  const xref = out.length
  out += `xref\n0 ${entries.length}\n${rows}${table[3]}startxref\n${xref}\n%%EOF\n`
  return new Uint8Array(Buffer.from(out, 'latin1'))
}
