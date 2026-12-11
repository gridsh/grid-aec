import { mkdirSync, writeFileSync } from 'fs'
import path from 'path'
import { describe, expect, it } from 'vitest'
import { loadCanvas } from '../../../draw/canvas'
import { readPdf, pdfPageCount } from '../../__tests__/readPdf'
import { composeSetPdf, drawComposedPage, readComposedPages } from '../composeSet'
import { ComposeRefused, composedFace } from '../page'
import { SANS, SERIF } from '../../fonts'

/**
 * SHT-82: an agent's own SVG pages made into one PDF, and what is on each page read back in
 * page millimetres. The fixtures are written as an agent writes a page: an A3 sheet in mm, a plan
 * part placed on it as Grid's drawing parts are made (an svg in part millimetres whose root group
 * carries data-grid-part, data-grid-plan and data-grid-scale), a strip of text, a rule round it.
 */

const NS = 'xmlns="http://www.w3.org/2000/svg"'

/** A3 landscape, its units millimetres. */
const page = (body: string, attrs = ''): string =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<svg ${NS} width="420mm" height="297mm" viewBox="0 0 420 297"${attrs}>\n${body}\n</svg>\n`

/**
 * A plan part of 180 by 280 mm at 1:50: a 9.0 by 14.0 m floor. Its walls are 0.2 m thick, 4 mm on
 * the paper, filled; a door swing; a room name.
 */
const PART_BODY = [
  '<g data-grid-part="plan:ground" data-grid-plan="3f9c2a1b7d4e" data-grid-scale="50">',
  '  <path d="M 0 0 H 180 V 280 H 0 Z M 4 4 V 276 H 176 V 4 Z" fill="#000000" fill-rule="evenodd"/>',
  '  <rect x="4" y="138" width="172" height="4" fill="#000000"/>',
  '  <path d="M 40 138 A 18 18 0 0 0 22 120" fill="none" stroke="#000000" stroke-width="0.25"/>',
  '  <line x1="40" y1="138" x2="40" y2="120" stroke="#000000" stroke-width="0.35"/>',
  '  <text x="90" y="70" font-size="5" text-anchor="middle" font-family="Grid Sheet Sans">Living</text>',
  '  <text x="90" y="210" font-size="5" text-anchor="middle" font-family="Grid Sheet Sans">Kitchen</text>',
  '</g>',
].join('\n')

const placed = (transform: string): string => `<g transform="${transform}"><svg width="180" height="280" viewBox="0 0 180 280">${PART_BODY}</svg></g>`

/** The rule round the page, 5 mm in, and the strip of text down its right side. */
const RULE = '<rect x="5" y="5" width="410" height="287" fill="none" stroke="#000000" stroke-width="0.5"/>'
const STRIP = [
  '<line x1="330" y1="5" x2="330" y2="292" stroke="#000000" stroke-width="0.35"/>',
  '<g font-family="Grid Sheet Sans" fill="#000000">',
  '  <text x="335" y="20" font-size="6" font-weight="600">GARDEN STUDIO</text>',
  '  <text x="335" y="30" font-size="3.5">Ground floor plan</text>',
  '  <text x="335" y="40" font-size="3.5"><tspan>Scale </tspan><tspan font-weight="bold">1:50</tspan><tspan x="335" dy="6">at A3</tspan></text>',
  '  <text x="335" y="280" font-size="5" font-family="Grid Sheet Serif">A-101</text>',
  '</g>',
].join('\n')

const SET = [
  { name: '01-plan.svg', svg: page([RULE, placed('translate(20 10)'), STRIP].join('\n')) },
  { name: '02-notes.svg', svg: page([RULE, '<text x="20" y="30" font-size="5" font-family="Grid Sheet Sans">General notes</text>', '<circle cx="200" cy="150" r="40" fill="none" stroke="#000000" stroke-width="0.5"/>'].join('\n')) },
  { name: '03-key.svg', svg: page([RULE, '<ellipse cx="100" cy="100" rx="60" ry="30" fill="#bbbbbb"/>', '<polyline points="20,200 80,240 140,200" fill="none" stroke="#000000" stroke-width="0.5" stroke-dasharray="4 2"/>'].join('\n')) },
]

describe('composeSetPdf (SHT-82)', () => {
  it('makes an A3 landscape page 1190.55 by 841.89 points: 420 / 25.4 * 72 and 297 / 25.4 * 72', async () => {
    const { pdf } = await composeSetPdf([SET[0]!])
    // 420 mm = 16.5354 in = 1190.551 pt; 297 mm = 11.6929 in = 841.890 pt.
    expect((420 / 25.4) * 72).toBeCloseTo(1190.55, 2)
    expect((297 / 25.4) * 72).toBeCloseTo(841.89, 2)
    const box = /\/MediaBox\s*\[\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\]/.exec(Buffer.from(pdf).toString('latin1'))
    expect(box).not.toBeNull()
    const [llx, lly, urx, ury] = box!.slice(1).map(Number) as [number, number, number, number]
    expect(urx - llx).toBeCloseTo(1190.55, 2)
    expect(ury - lly).toBeCloseTo(841.89, 2)
    const read = readPdf(pdf)
    expect(read.width).toBeCloseTo(420, 1)
    expect(read.height).toBeCloseTo(297, 1)
    expect(read.hasImage).toBe(false)
  })

  it('finds a part of 180 by 280 mm placed with translate(20 10) at (20, 10, 200, 290), and with scale(0.5) at (20, 10, 110, 150), printing at 1:100', async () => {
    const { parts } = await composeSetPdf([
      { name: 'a.svg', svg: page(placed('translate(20 10)')) },
      { name: 'b.svg', svg: page(placed('translate(20 10) scale(0.5)')) },
    ])
    const [a, b] = parts.pages
    expect(a!.parts).toEqual([{ part: 'plan:ground', plan: '3f9c2a1b7d4e', scale: 50, placedScale: 50, transform: [1, 0, 0, 1, 20, 10], box: [20, 10, 200, 290] }])
    // Half size: 180 * 0.5 = 90 and 280 * 0.5 = 140 from (20, 10); drawn at 1:50, printed at 1:100.
    expect(b!.parts).toEqual([{ part: 'plan:ground', plan: '3f9c2a1b7d4e', scale: 50, placedScale: 100, transform: [0.5, 0, 0, 0.5, 20, 10], box: [20, 10, 110, 150] }])
  })

  it('gives a part placed with no svg round it the box of its ink', async () => {
    const svg = page(`<g transform="translate(20 10)">${PART_BODY}</g>`)
    const { parts } = await composeSetPdf([{ name: 'a.svg', svg }])
    // Its outer walls run from (0, 0) to (180, 280) in the part: (20, 10) to (200, 290) on the page.
    expect(parts.pages[0]!.parts[0]!.box).toEqual([20, 10, 200, 290])
  })

  it('reads each text with its box and size in page mm, and the lines outside the parts', async () => {
    const { parts } = await composeSetPdf([SET[0]!, SET[1]!])
    const one = parts.pages[0]!
    const texts = one.texts.map((text) => text.text)
    expect(texts).toEqual(['Living', 'Kitchen', 'GARDEN STUDIO', 'Ground floor plan', 'Scale 1:50', 'at A3', 'A-101'])
    const living = one.texts[0]!
    // Inside the part, which the page does not scale: 5 mm letters, centred on x 90 + 20 = 110, foot at 70 + 10 = 80.
    expect(living.part).toBe(0)
    expect(living.size).toBe(5)
    expect((living.box[0] + living.box[2]) / 2).toBeCloseTo(110, 0)
    // Its letters stand on the foot line at 80, the g's tail below it, under a third of the size.
    expect(living.box[3]).toBeGreaterThan(80)
    expect(living.box[3]).toBeLessThan(80 + 5 / 3)
    expect(living.box[1]).toBeGreaterThan(80 - 5)
    expect(living.box[1]).toBeLessThan(80 - 2.5)
    const title = one.texts[2]!
    expect(title.part).toBeUndefined()
    expect(title.size).toBe(6)
    expect(title.box[0]).toBeGreaterThanOrEqual(335)
    expect(title.box[0]).toBeLessThan(336)
    // The line after the tspan with its own x starts again at 335, 6 mm lower.
    const atA3 = one.texts[5]!
    expect(atA3.box[0]).toBeGreaterThanOrEqual(335)
    expect(atA3.box[3]).toBeLessThanOrEqual(46 + 3.5 / 3)
    expect(atA3.box[1]).toBeGreaterThan(40)
    // The rule's four sides and the strip's line; the part's own lines are not the page's.
    expect(one.lines).toEqual([[5, 5, 415, 5], [415, 5, 415, 292], [415, 292, 5, 292], [5, 292, 5, 5], [330, 5, 330, 292]])
    // The circle of the second page in short pieces, all 40 mm from its centre.
    const circle = parts.pages[1]!.lines.slice(4)
    expect(circle).toHaveLength(32)
    for (const [x, y] of circle) expect(Math.hypot(x - 200, y - 150)).toBeCloseTo(40, 1)
  })

  it('refuses a page holding a foreignObject, naming the page and the element', async () => {
    const svg = page(`${RULE}\n<foreignObject x="10" y="10" width="100" height="40"><div xmlns="http://www.w3.org/1999/xhtml">Hello</div></foreignObject>`)
    const made = composeSetPdf([SET[0]!, { name: '02-notes.svg', svg }])
    await expect(made).rejects.toBeInstanceOf(ComposeRefused)
    await expect(made).rejects.toThrow(/"02-notes\.svg" holds a <foreignObject> element \(line 4\)/)
  })

  it('refuses what it would otherwise leave off in silence, naming it', async () => {
    const refused = async (body: string, attrs = ''): Promise<string> => {
      try {
        await composeSetPdf([{ name: 'p.svg', svg: page(body, attrs) }])
      } catch (error) {
        if (error instanceof ComposeRefused) return error.message
        throw error
      }
      return 'drawn'
    }
    expect(await refused('<image href="a.png" width="10" height="10"/>')).toMatch(/<image> element/)
    expect(await refused('<rect width="10" height="10" clip-path="url(#c)"/>')).toMatch(/the attribute clip-path/)
    expect(await refused('<rect width="10" height="10" fill="url(#g)"/>')).toMatch(/fill="url\(#g\)".*a colour/)
    expect(await refused('<g transform="skewX(20)"><rect width="10" height="10"/></g>')).toMatch(/transform="skewX\(20\)"/)
    expect(await refused('<text x="1 2 3" y="5">abc</text>')).toMatch(/x="1 2 3".*one number/)
    expect(await refused('<rect width="10" height="10" style="fill: none; stroke: black; filter: blur(2px)"/>')).toMatch(/the attribute filter/)
    expect(await refused('<tspan>loose</tspan>')).toMatch(/<tspan> outside a <text>/)
    // The page's own size must be in mm.
    await expect(composeSetPdf([{ name: 'px.svg', svg: `<svg ${NS} width="1587" height="1123"></svg>` }])).rejects.toThrow(/"px\.svg" has no size in mm/)
    // What draws nothing anywhere is passed over; style is read as its attributes.
    expect(await refused('<title>Plan</title><desc>A page</desc><rect width="10" height="10" style="fill:none;stroke:#000;stroke-width:0.5"/>')).toBe('drawn')
  })

  it('gives the same bytes from three pages given twice', async () => {
    const first = await composeSetPdf(SET, { title: 'Garden studio' })
    const second = await composeSetPdf([...SET].reverse(), { title: 'Garden studio' })
    expect(pdfPageCount(first.pdf)).toBe(3)
    expect(Buffer.from(second.pdf).equals(Buffer.from(first.pdf))).toBe(true)
    expect(JSON.stringify(second.parts)).toBe(JSON.stringify(first.parts))
    // No time and no program in the file.
    const text = Buffer.from(first.pdf).toString('latin1')
    expect(text).not.toMatch(/CreationDate|ModDate|Skia/)
  })

  it('keeps text as text: every string on the pages reads back from the PDF', async () => {
    const { pdf } = await composeSetPdf(SET)
    const words = [0, 1, 2].map((i) => readPdf(pdf, i).texts.map((text) => text.text).join(' ').replace(/\s+/g, ' '))
    for (const said of ['Living', 'Kitchen', 'GARDEN STUDIO', 'Ground floor plan', 'Scale', '1:50', 'at A3', 'A-101']) expect(words[0]!.replace(/ /g, '')).toContain(said.replace(/ /g, ''))
    expect(words[1]!.replace(/ /g, '')).toContain('Generalnotes')
  })

  it('orders the pages by file name, numbers as numbers', async () => {
    const one = (label: string) => page(`<text x="10" y="10" font-size="4">${label}</text>`)
    const { parts } = await composeSetPdf([{ name: 'page-10.svg', svg: one('ten') }, { name: 'page-9.svg', svg: one('nine') }, { name: 'page-1.svg', svg: one('one') }])
    expect(parts.pages.map((p) => p.file)).toEqual(['page-1.svg', 'page-9.svg', 'page-10.svg'])
    expect(parts.pages.map((p) => p.texts[0]!.text)).toEqual(['one', 'nine', 'ten'])
  })

  it('draws a family Grid does not carry in the sans and names it once', async () => {
    expect(composedFace('Source Serif 4, serif')).toEqual({ face: SERIF, notCarried: [] })
    expect(composedFace("'Helvetica Neue', Arial, sans-serif")).toEqual({ face: SANS, notCarried: ['Helvetica Neue', 'Arial'] })
    const { notCarried } = await composeSetPdf([
      { name: 'a.svg', svg: page('<text x="10" y="10" font-family="Helvetica">a</text><text x="10" y="20" font-family="Helvetica">b</text>') },
      { name: 'b.svg', svg: page('<text x="10" y="10" font-family="Helvetica, Arial">c</text>') },
    ])
    expect(notCarried).toEqual(['Helvetica', 'Arial'])
  })

  it('reads a unit as CSS reads it: 1 mm in a page without a viewBox is 96 / 25.4 pixels', async () => {
    const svg = `<svg ${NS} width="100mm" height="100mm"><line x1="0" y1="10mm" x2="96" y2="10mm" stroke="#000" stroke-width="1"/></svg>`
    const { parts } = await composeSetPdf([{ name: 'a.svg', svg }])
    // 96 pixels is an inch, 25.4 mm; 10 mm is 10 mm.
    expect(parts.pages[0]!.lines).toEqual([[0, 10, 25.4, 10]])
  })
})

describe('a composed page by picture (SHT-82)', () => {
  it('draws page 1 as the canvas draws its SVG, differing in under 0.5 % of pixels at 4 px per mm', async () => {
    const canvas = await loadCanvas()
    const [first] = await readComposedPages([SET[0]!])
    const K = 4
    const w = 420 * K
    const h = 297 * K
    const ours = canvas.createCanvas(w, h)
    const octx = ours.getContext('2d')
    octx.fillStyle = '#ffffff'
    octx.fillRect(0, 0, w, h)
    octx.scale(K, K)
    drawComposedPage(octx, canvas, first!)
    // The source SVG, drawn by the canvas's own SVG reader at the same size.
    const sized = SET[0]!.svg.replace('width="420mm" height="297mm"', `width="${w}" height="${h}"`)
    const image = await canvas.loadImage(Buffer.from(sized))
    const theirs = canvas.createCanvas(w, h)
    const tctx = theirs.getContext('2d')
    tctx.fillStyle = '#ffffff'
    tctx.fillRect(0, 0, w, h)
    tctx.drawImage(image, 0, 0, w, h)
    const a = octx.getImageData(0, 0, w, h).data
    const b = tctx.getImageData(0, 0, w, h).data
    let differ = 0
    let inked = 0
    for (let i = 0; i < a.length; i += 4) {
      const most = Math.max(Math.abs(a[i]! - b[i]!), Math.abs(a[i + 1]! - b[i + 1]!), Math.abs(a[i + 2]! - b[i + 2]!))
      if (most > 64) differ++
      if (a[i]! < 128) inked++
    }
    const pixels = w * h
    // The page is drawn at all: the walls alone are 4 mm wide round 180 by 280 mm.
    expect(inked / pixels).toBeGreaterThan(0.02)
    expect(differ / pixels).toBeLessThan(0.005)
    const out = process.env['GRID_COMPOSE_PICTURES']
    if (out !== undefined && out !== '') {
      mkdirSync(out, { recursive: true })
      writeFileSync(path.join(out, 'SHT-82.pdf-page.png'), await ours.encode('png'))
      writeFileSync(path.join(out, 'SHT-82.svg-page.png'), await theirs.encode('png'))
      writeFileSync(path.join(out, 'SHT-82.differ.txt'), `${differ} of ${pixels} pixels differ, ${((differ / pixels) * 100).toFixed(3)} %\n`)
    }
  })
})
