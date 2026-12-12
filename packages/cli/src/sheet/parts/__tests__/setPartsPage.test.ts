/**
 * SHT-81, by picture: every door and window type of the sample house composed on an A3 landscape
 * page from their parts alone, in a row on one floor line placed from their anchors, each with
 * its type mark written under it, drawn as a sheet draws its drawings (`sheet/vector.ts` on the
 * canvas of `draw/canvas.ts`) at 4 px a millimetre. No two parts' ink meets, each part's ink
 * stays inside the size it states, and each type mark stands under its own part and no other.
 */
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { describe, expect, it } from 'vitest'
import { el, type SvgChild } from '@ongrid/viewer/src/picture/svgNode'
import { readSvg, type SvgElement } from '@ongrid/viewer/src/picture/reference/svgRead'
import { drawPart } from '../../../api'
import { loadCanvas } from '../../../draw/canvas'
import { registerSheetFonts } from '../../fonts'
import { VIEW_PAPER_SCALES } from '../../drawingPapers'
import { SET_LOOK } from '../../set/look'
import { drawVector } from '../../vector'
import type { OpeningTypeAnchors, Part } from '..'

const repo = resolve(__dirname, '../../../../../..')
const PAGE = { width: 420, height: 297 }
const MARGIN_MM = 10
const PX_PER_MM = 4
const GAP_MM = 8
/** The type mark's height on the paper, and how far under its part it stands. */
const MARK_MM = 3.5
const MARK_GAP_MM = 3

type Box = { minX: number; minY: number; maxX: number; maxY: number }

function nodesOf(svg: string): SvgChild[] {
  const node = (e: SvgElement): SvgChild => el(e.tag, e.attrs, [...e.children.map(node), ...(e.text === '' ? [] : [e.text])])
  return readSvg(svg).children.map(node)
}

function inkPixels(data: Uint8ClampedArray, width: number, height: number): Box | null {
  let box: Box | null = null
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      if (data[i]! > 245 && data[i + 1]! > 245 && data[i + 2]! > 245) continue
      box = box === null ? { minX: x, minY: y, maxX: x + 1, maxY: y + 1 } : { minX: Math.min(box.minX, x), minY: Math.min(box.minY, y), maxX: Math.max(box.maxX, x + 1), maxY: Math.max(box.maxY, y + 1) }
    }
  }
  return box
}

const meet = (a: Box, b: Box): boolean => a.minX < b.maxX && b.minX < a.maxX && a.minY < b.maxY && b.minY < a.maxY

/** What goes on the page: each part's SVG at its place, or a type mark's words. */
type Placed = { readonly svg: string; readonly x: number; readonly y: number }

/** A type mark as an SVG of its own, centred on (0, 0) at its foot. */
const markSvg = (mark: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="40mm" height="10mm" viewBox="0 0 40 10"><text x="0" y="0" font-size="${MARK_MM}" text-anchor="middle" font-weight="600" font-family="${SET_LOOK.colors.font}" fill="#000000">${mark}</text></svg>`

async function drawPage(placed: readonly Placed[]): Promise<{ data: Uint8ClampedArray; width: number; height: number; png: () => Buffer }> {
  const canvas = await loadCanvas()
  registerSheetFonts(canvas)
  const width = PAGE.width * PX_PER_MM
  const height = PAGE.height * PX_PER_MM
  const page = canvas.createCanvas(width, height)
  const ctx = page.getContext('2d')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, width, height)
  for (const one of placed) {
    ctx.save()
    ctx.scale(PX_PER_MM, PX_PER_MM)
    ctx.translate(one.x, one.y)
    drawVector(ctx as Parameters<typeof drawVector>[0], canvas, nodesOf(one.svg))
    ctx.restore()
  }
  return { data: ctx.getImageData(0, 0, width, height).data, width, height, png: () => page.toBuffer('image/png') }
}

const typeOf = (part: Part): OpeningTypeAnchors => part.anchors.anchors as OpeningTypeAnchors

/**
 * Every door and window type of the sample house in a row at the largest usual scale they fit
 * across the page at, each standing on one floor line: a type's floor is where its transform puts
 * y = 0, its sill height up from it. Its type mark is written under the row, under its own part.
 */
export function typesPage(): { readonly parts: readonly Part[]; readonly at: readonly { x: number; y: number }[]; readonly marks: readonly Placed[]; readonly scale: number } {
  const text = readFileSync(resolve(repo, 'docs/samples/house.json'), 'utf8')
  const inner = { width: PAGE.width - 2 * MARGIN_MM, height: PAGE.height - 2 * MARGIN_MM }
  for (const scale of VIEW_PAPER_SCALES) {
    const parts: Part[] = []
    for (let number = 1; ; number++) {
      const drawn = drawPart(text, { kind: 'opening-type', type: `DT${number}`, scale })
      if (!drawn.ok) break
      parts.push(drawn)
    }
    for (let number = 1; ; number++) {
      const drawn = drawPart(text, { kind: 'opening-type', type: `WT${number}`, scale })
      if (!drawn.ok) break
      parts.push(drawn)
    }
    const across = parts.reduce((sum, part) => sum + part.anchors.size.width, 0) + GAP_MM * (parts.length - 1)
    // One floor line: each part hangs from it by its floor's height in the part (its transform's f).
    const above = Math.max(...parts.map((part) => part.anchors.transform[5]))
    const below = Math.max(...parts.map((part) => part.anchors.size.height - part.anchors.transform[5]))
    if (across > inner.width || above + below + MARK_GAP_MM + MARK_MM > inner.height) continue
    const floor = MARGIN_MM + (inner.height - above - below) / 2 + above
    let x = (PAGE.width - across) / 2
    const at = parts.map((part) => {
      const here = { x, y: floor - part.anchors.transform[5] }
      x += part.anchors.size.width + GAP_MM
      return here
    })
    const foot = floor + below + MARK_GAP_MM + MARK_MM
    const marks = parts.map((part, i) => {
      const drawing = typeOf(part).drawing
      return { svg: markSvg(typeOf(part).mark), x: at[i]!.x + drawing.x + drawing.width / 2, y: foot }
    })
    return { parts, at, marks, scale }
  }
  throw new Error('the types fit no usual scale in a row')
}

describe('every door and window type of the sample house on an A3 page from their parts', () => {
  it('sets them in a row with no two inks meeting, each inside its size, each type mark under its own part', async () => {
    const { parts, at, marks, scale } = typesPage()
    expect(parts.map((part) => typeOf(part).mark)).toEqual(['DT1', 'DT2', 'DT3', 'WT1', 'WT2', 'WT3', 'WT4', 'WT5', 'WT6', 'WT7', 'WT8'])
    expect(scale).toBe(50)
    const inks: Box[] = []
    for (const [i, part] of parts.entries()) {
      const alone = await drawPage([{ svg: part.svg, x: at[i]!.x, y: at[i]!.y }])
      const ink = inkPixels(alone.data, alone.width, alone.height)!
      inks.push(ink)
      // Inside the size it states, to a millimetre on every side.
      const tolerance = PX_PER_MM
      expect(ink.minX, typeOf(part).mark).toBeGreaterThanOrEqual(at[i]!.x * PX_PER_MM - tolerance)
      expect(ink.maxX, typeOf(part).mark).toBeLessThanOrEqual((at[i]!.x + part.anchors.size.width) * PX_PER_MM + tolerance)
      expect(ink.minY, typeOf(part).mark).toBeGreaterThanOrEqual(at[i]!.y * PX_PER_MM - tolerance)
      expect(ink.maxY, typeOf(part).mark).toBeLessThanOrEqual((at[i]!.y + part.anchors.size.height) * PX_PER_MM + tolerance)
      // Its door or window fills the box its anchors give, to a millimetre.
      const drawing = typeOf(part).drawing
      expect(drawing.width).toBeCloseTo(typeOf(part).width * 20, 6)
    }
    for (let i = 0; i < inks.length; i++) for (let j = i + 1; j < inks.length; j++) expect(meet(inks[i]!, inks[j]!), `${typeOf(parts[i]!).mark} and ${typeOf(parts[j]!).mark}`).toBe(false)
    for (const [i, mark] of marks.entries()) {
      const words = inkPixels((await drawPage([mark])).data, PAGE.width * PX_PER_MM, PAGE.height * PX_PER_MM)!
      // Under its own part: within its width, below its ink, and clear of every other part's ink.
      expect(words.minX, typeOf(parts[i]!).mark).toBeGreaterThanOrEqual(at[i]!.x * PX_PER_MM)
      expect(words.maxX, typeOf(parts[i]!).mark).toBeLessThanOrEqual((at[i]!.x + parts[i]!.anchors.size.width) * PX_PER_MM)
      expect(words.minY).toBeGreaterThanOrEqual(inks[i]!.maxY)
      for (const ink of inks) expect(meet(words, ink)).toBe(false)
    }
    const page = await drawPage([...parts.map((part, i) => ({ svg: part.svg, x: at[i]!.x, y: at[i]!.y })), ...marks])
    const ink = inkPixels(page.data, page.width, page.height)!
    expect(ink.minX).toBeGreaterThanOrEqual(MARGIN_MM * PX_PER_MM)
    expect(ink.maxX).toBeLessThanOrEqual((PAGE.width - MARGIN_MM) * PX_PER_MM)
  }, 120_000)
})
