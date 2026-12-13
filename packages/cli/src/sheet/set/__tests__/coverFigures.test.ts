import { createHash } from 'crypto'
import { readFileSync } from 'fs'
import { join, resolve } from 'path'
import { describe, expect, it } from 'vitest'
import { validatePlan } from '@ongrid/floorplan/geometry'
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import { toSvg } from '@ongrid/viewer/src/picture/svgNode'
import { keyFigures } from '../../../quantities/keyFigures'
import { sheetMeasure } from '../../drawingFiles'
import { constructionSet } from '../build'

/**
 * SHT-90: the cover's key figures come from `keyFigures`, the figures `grid_figures` gives, and the
 * cover is byte for byte the one Grid printed before they did: the sample house's cover in English
 * and Spanish, in metres and in feet and inches, hashed before the figures were factored out of it.
 * Hashed again after later sheet changes moved the cover's page, and after FIX-10 raised the title block's labels to 2 mm: the cover before and after the
 * factoring gives these same bytes there too. A change to the cover's page changes them. SHT-101:
 * on A3, stated, where these were hashed: with no paper stated the house's set is on A2.
 */
const root = resolve(__dirname, '../../../../../..')
const BEFORE: Readonly<Record<string, string>> = {
  'en metric': 'fc8129f1ca2bac51a88a91df543912cc948bd4913eeadc5d7df9ee25fc36f19d',
  'en ft-in': 'a7490a4ff448cd4296e66e7cd382d47c11da4b8cd8b044882a6fadf81d102f33',
  'es metric': '6490d7f59407bed7f483a6571bddafc01eb939769b925d45c7caaa59fdd3dc79',
  'es ft-in': 'a7490a4ff448cd4296e66e7cd382d47c11da4b8cd8b044882a6fadf81d102f33',
}

async function cover(language: 'en' | 'es', display?: { length: string }): Promise<{ svg: string; plan: ReturnType<typeof parseFloorPlan> }> {
  const raw = JSON.parse(readFileSync(join(root, 'docs', 'samples', 'house.json'), 'utf8')) as Record<string, unknown>
  if (display !== undefined) raw['display'] = display
  const plan = parseFloorPlan(raw)
  const set = await constructionSet({ file: 'house.json', plan, ...validatePlan(plan) }, { name: 'House by the lane', words: { version: '1', sheets: { paper: 'A3' } } as never, firm: null, language, date: new Date('2026-12-11T12:00:00Z'), measure: await sheetMeasure(), brief: null })
  return { svg: set.pages.filter((page) => page.family === 'cover').map((page) => toSvg(page.nodes)).join('\n'), plan }
}

describe('the cover\'s key figures (SHT-90)', () => {
  it('prints the same bytes as before they came from keyFigures, in English and Spanish, in metres and in feet and inches', async () => {
    for (const language of ['en', 'es'] as const) {
      for (const display of [undefined, { length: 'ft-in' }]) {
        const told = `${language} ${display === undefined ? 'metric' : 'ft-in'}`
        expect(createHash('sha256').update((await cover(language, display)).svg).digest('hex'), told).toBe(BEFORE[told])
      }
    }
  }, 120_000)

  it('prints each figure keyFigures gives for the cover as it gives it', async () => {
    const { svg, plan } = await cover('en')
    const figures = keyFigures(plan).figures
    for (const key of ['gross', 'net', 'storeys', 'top.ground']) {
      const figure = figures.find((f) => f.key === key)!
      expect(svg, key).toContain(`>${figure.text}<`)
    }
  }, 120_000)
})
