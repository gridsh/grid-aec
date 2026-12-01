import { readFileSync } from 'fs'
import { resolve } from 'path'
import { describe, expect, it } from 'vitest'
import { validatePlan } from '@ongrid/floorplan/geometry'
import { FloorPlanSchema } from '@ongrid/floorplan/types/floorplan'
import { loadCanvas } from '../../draw/canvas'
import type { LoadedPlan } from '../../command/plan'
import { layoutSheet, sheetPdf } from '../pdf'
import { sheetPages } from '../pages'

/**
 * SHT-31: the "Drawn from" page: the trace image beside the plan, after the floor pages, on the
 * client and the check sheet, and only when the image was read.
 */
const raw = JSON.parse(readFileSync(resolve(__dirname, '../../../fixtures/two-floor-house.json'), 'utf8')) as Record<string, unknown>
const date = new Date('2026-11-21T12:00:00Z')

function loaded(): LoadedPlan {
  const plan = FloorPlanSchema.parse({ ...raw, referenceImage: { path: 'scan.png', floor: 'ground', scale: 0.02 } })
  const { issues, broken } = validatePlan(plan)
  return { file: 'plan.json', plan, issues, broken }
}

async function trace() {
  const { createCanvas } = await loadCanvas()
  const canvas = createCanvas(300, 200)
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#cc0000'
  ctx.fillRect(0, 0, 300, 200)
  return { floor: 'ground', picture: { href: `data:image/png;base64,${canvas.toBuffer('image/png').toString('base64')}`, width: 300, height: 200 }, line: 'The trace image scan.png is drawn under the plan.' }
}

describe('the drawn-from page (SHT-31)', () => {
  it('is after the last floor page on the client and the check sheet, with the line about the image', async () => {
    const given = await trace()
    for (const layout of ['client', 'check'] as const) {
      const sheet = sheetPages(loaded(), null, layout, { name: 'plan', date, trace: given })
      const kinds = sheet.pages.map((p) => `${p.kind}:${p.title}`)
      const at = sheet.pages.findIndex((p) => p.title === 'Drawn from')
      expect(at, kinds.join()).toBeGreaterThan(0)
      expect(sheet.pages[at - 1]!.kind).toBe('floor')
      expect(sheet.pages[at]!.picture).toMatchObject({ kind: 'trace', floor: 'ground' })
      expect(sheet.pages[at]!.notes).toEqual([given.line])
    }
  })

  it('is left out when the image was not read, and from the access sheet', async () => {
    expect(sheetPages(loaded(), null, 'client', { name: 'plan', date }).pages.some((p) => p.title === 'Drawn from')).toBe(false)
    const given = await trace()
    expect(sheetPages(loaded(), null, 'access', { name: 'plan', date, trace: given }).pages.some((p) => p.title === 'Drawn from')).toBe(false)
    expect(sheetPages(loaded(), null, 'client', { name: 'plan', date, trace: { ...given, floor: 'nowhere' } }).pages.some((p) => p.title === 'Drawn from')).toBe(false)
  })

  it('is drawn into the PDF, one page more than without it', async () => {
    const given = await trace()
    const without = await layoutSheet(sheetPages(loaded(), null, 'client', { name: 'plan', date }))
    const sheet = sheetPages(loaded(), null, 'client', { name: 'plan', date, trace: given })
    const made = await sheetPdf(loaded().plan, sheet, { previews: true })
    expect(made.sheet.pages).toHaveLength(without.pages.length + 1)
    expect(made.previews).toHaveLength(made.sheet.pages.length)
    expect(made.pdf.length).toBeGreaterThan(1000)
  })
})
