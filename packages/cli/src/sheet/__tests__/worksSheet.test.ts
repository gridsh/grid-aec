/**
 * SHT-32: the works sheet of a plan with phases, and the client sheet that says it holds work.
 * The refurbishment (a kitchen wall taken out, a new partition, new and lost doors and windows):
 * a first page with the area before, after and gained; each floor drawn existing, demolition and
 * proposed with its key and its part of the work; the take-off's three lists as
 * `planChange` gives them; the rooms before and after, the doors and windows of the work and the
 * notes. The colours follow the place; a plan with no phases is refused.
 */
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { validatePlan } from '@ongrid/floorplan/geometry'
import { loadLanguage, say } from '@ongrid/floorplan/messages'
import { FloorPlanSchema, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import type { LoadedPlan } from '../../command/plan'
import { bench, type Bench } from '../../mcp/__tests__/replay/harness'
import { planChange } from '../../quantities/change'
import { sheetPages, type SheetPage } from '../pages'
import { WORKS_COLOURS, worksConvention, worksPlanOf } from '../worksSheet'

const FIXTURES = resolve(__dirname, '../../../../floorplan/fixtures')
const raw = (name: string): Record<string, unknown> => JSON.parse(readFileSync(resolve(FIXTURES, name), 'utf8')) as Record<string, unknown>
function loaded(plan: Record<string, unknown>, file = 'plan.json'): LoadedPlan {
  const parsed = FloorPlanSchema.parse(plan)
  return { file, plan: parsed, ...validatePlan(parsed) }
}
const refurbishment = (): LoadedPlan => loaded(raw('refurbishment.json'), 'refurbishment.json')
const DATE = new Date('2026-11-21T12:00:00Z')

const works = (plan: LoadedPlan, language: 'en' | 'es' = 'en') => sheetPages(plan, null, 'works', { name: 'refurbishment', date: DATE, language })
const plansOf = (pages: readonly SheetPage[]) => pages.filter((p) => p.picture?.kind === 'plan')
const rowNames = (page: SheetPage | undefined): string[] => page?.table?.rows.map((r) => r.name) ?? []

let b: Bench | null = null
afterEach(() => {
  b?.close()
  b = null
})
beforeAll(async () => {
  await loadLanguage('es')
})

describe('SHT-32 the works sheet', () => {
  it('opens with the area before, after and gained, and what goes and comes', () => {
    const sheet = works(refurbishment())
    const first = sheet.pages[0]!
    expect(sheet.layout).toBe('works')
    expect(first.title).toBe('Works')
    expect(first.figures.map((f) => f.label)).toEqual(['net area before the work', 'net area after the work', 'net area gained by the work', 'gross external area gained'])
    expect(first.paragraphs[0]).toBe(say('en', 'sheet.works.head'))
    expect(first.notes).toContain(say('en', 'sheet.works.counts.demolished', { walls: 1, openings: 3, rooms: 3 }))
    expect(first.notes).toContain(say('en', 'sheet.works.counts.new', { walls: 1, openings: 3, rooms: 3 }))
    expect(first.notes).toContain(say('en', 'sheet.works.convention.plain'))
    expect(first.table!.total!.name).toBe('All floors')
  })

  it('draws each floor existing, demolition and proposed, each with its key and its part of the work', () => {
    const pages = plansOf(works(refurbishment()).pages)
    expect(pages.map((p) => p.picture?.kind === 'plan' ? p.picture.works?.state : null)).toEqual(['existing', 'demolition', 'proposed'])
    const [existing, demolition, proposed] = pages
    // One frame and zoom for the three, so they lie over each other.
    const frames = pages.map((p) => (p.picture?.kind === 'plan' ? JSON.stringify([p.picture.frame, p.picture.metresPerPixel]) : ''))
    expect(new Set(frames).size).toBe(1)
    const key = (page: SheetPage | undefined) => (page?.picture?.kind === 'plan' ? page.picture.works!.key.map((k) => [k.swatch, k.words]) : [])
    expect(key(existing)).toEqual([['fill', 'Outside wall'], ['fill', 'Inside wall'], ['fill', 'Partition']])
    expect(key(demolition)).toEqual([['fill', 'What stays'], ['dash', 'To be demolished'], ['tag', say('en', 'sheet.works.key.tag.demolished')]])
    expect(key(proposed)).toEqual([['fill', 'What stays'], ['fill', 'New wall'], ['tag', say('en', 'sheet.works.key.tag.new')]])
    // The floor's work, listed beside it, and each opening of the work tagged on the drawing by its mark.
    expect(rowNames(demolition)).toContain('Wall wk')
    expect(rowNames(demolition).filter((n) => /d-bath-old|win-south-old|d-kitchen/.test(n))).toHaveLength(3)
    expect(rowNames(proposed)).toContain('Wall wst')
    // d-study states no phase, but stands in the new wall, so it is new.
    expect(rowNames(proposed).filter((n) => /d-bath$|d-study$|win-living$/.test(n))).toHaveLength(3)
    const tagged = (page: SheetPage | undefined) => (page?.picture?.kind === 'plan' ? [...(page.picture.marks?.openings.keys() ?? [])].sort() : [])
    expect(tagged(demolition)).toEqual(['d-bath-old', 'd-kitchen', 'win-south-old'])
    expect(tagged(proposed)).toEqual(['d-bath', 'd-study', 'win-living'])
    expect(rowNames(existing)).toEqual(expect.arrayContaining(['Kitchen', 'Bathroom']))
  })

  it('draws each plan from the plan in its state', () => {
    const plan = refurbishment()
    const [existing, demolition, proposed] = plansOf(works(plan).pages)
    const ids = (shown: FloorPlan) => shown.walls.map((w) => w.id)
    const before = worksPlanOf(plan.plan, existing!.picture)
    expect(before.walls.every((w) => w.phase === undefined)).toBe(true)
    expect(ids(before)).toContain('wk')
    expect(ids(before)).not.toContain('wst')
    expect(worksPlanOf(plan.plan, demolition!.picture).walls.find((w) => w.id === 'wk')?.phase).toBe('demolished')
    const after = worksPlanOf(plan.plan, proposed!.picture)
    expect(ids(after)).not.toContain('wk')
    expect(after.walls.find((w) => w.id === 'wst')?.phase).toBe('new')
    // A picture of no state is the plan as it is.
    expect(worksPlanOf(plan.plan, { kind: 'model' })).toBe(plan.plan)
  })

  it('prints the take-off in its three lists, the schedules of the work and the notes', () => {
    const plan = refurbishment()
    const sheet = works(plan)
    const lines = planChange(plan.plan).lines
    const takeoff = sheet.pages.filter((p) => p.title?.startsWith('Quantities of the work'))
    expect(takeoff.flatMap((p) => p.table!.rows.map((r) => r.name))).toEqual(lines.map((l) => l.what))
    expect(takeoff.map((p) => p.title)).toEqual(['demolish', 'make good', 'new'].filter((list) => lines.some((l) => l.list === list)).map((list) => `Quantities of the work: ${list}`))
    expect(takeoff[0]!.paragraphs).toEqual([say('en', 'sheet.works.takeoff.head')])
    const rooms = sheet.pages.find((p) => p.title === 'Rooms before and after')!
    expect(rooms.table!.rows.map((r) => r.name)).toEqual(expect.arrayContaining(['Kitchen', 'Bathroom']))
    expect(rooms.table!.rows.find((r) => r.name === 'Kitchen')!.detail).toMatch(/^to be demolished, /)
    const doors = sheet.pages.find((p) => p.title === 'Doors and windows of the work')!
    expect(doors.table!.rows).toHaveLength(6)
    const notes = sheet.pages.at(-1)!
    expect(notes.title).toBe('Notes')
    expect(notes.paragraphs).toContain(say('en', 'sheet.works.note.read'))
    // A sheet for people names no tool.
    const text = sheet.pages.flatMap((p) => [...p.paragraphs, ...p.notes, ...(p.table?.rows.flatMap((r) => [r.name, r.detail ?? '']) ?? [])]).join('\n')
    expect(text).not.toMatch(/\bgrid_[a-z_]+/)
  })

  it('draws in the colours of the place: yellow and red for Spain, black and grey elsewhere', () => {
    const plan = refurbishment().plan
    const inSpain = { ...plan, site: { country: 'Spain' } } as FloorPlan
    const inFrance = { ...plan, site: { country: 'FR' } } as FloorPlan
    expect(worksConvention(plan, 'en')).toBe('plain')
    expect(worksConvention(inSpain, 'en')).toBe('es')
    expect(worksConvention(plan, 'es')).toBe('es')
    expect(worksConvention(inFrance, 'es')).toBe('plain')
    expect(WORKS_COLOURS.es.demolished).not.toBe(WORKS_COLOURS.plain.demolished)
    const spanish = works(loaded({ ...raw('refurbishment.json'), site: { country: 'ES' } }), 'es')
    expect(spanish.pages[0]!.title).toBe('Obra')
    expect(spanish.pages[0]!.notes).toContain(say('es', 'sheet.works.convention.es'))
    const proposed = plansOf(spanish.pages)[2]!
    expect(proposed.picture?.kind === 'plan' && proposed.picture.works!.key.find((k) => k.words === 'Muro nuevo')?.color).toBe(WORKS_COLOURS.es.new)
  })
})

describe('SHT-32 the client sheet of a plan with phases', () => {
  it('says it holds work and gives the area gained', () => {
    const cover = sheetPages(refurbishment(), null, 'client', { name: 'refurbishment', date: DATE }).pages[0]!
    expect(cover.paragraphs).toContain(say('en', 'sheet.works.client'))
    expect(cover.paragraphs.some((p) => /^The work (adds|takes|leaves)/.test(p))).toBe(true)
    expect(cover.figures.at(-1)!.label).toBe('net area gained by the work')
  })

  it('says nothing of work on a plan with no phases', () => {
    const plain = raw('refurbishment.json')
    const strip = (parts: unknown) => (parts as Record<string, unknown>[]).filter((p) => p['phase'] !== 'demolished').map(({ phase: _phase, ...rest }) => rest)
    const cover = sheetPages(loaded({ ...plain, walls: strip(plain['walls']), openings: strip(plain['openings']), rooms: strip(plain['rooms']) }), null, 'client', { name: 'plain', date: DATE }).pages[0]!
    expect(cover.paragraphs).not.toContain(say('en', 'sheet.works.client'))
    expect(cover.figures.map((f) => f.label)).not.toContain('net area gained by the work')
  })
})

describe('SHT-32 grid_sheet layout=works', () => {
  it('writes the works sheet, and refuses a plan with no phases or words', async () => {
    const plain = raw('refurbishment.json')
    const strip = (parts: unknown) => (parts as Record<string, unknown>[]).filter((p) => p['phase'] !== 'demolished').map(({ phase: _phase, ...rest }) => rest)
    b = bench({ 'works.json': raw('refurbishment.json'), 'plain.json': { ...plain, walls: strip(plain['walls']), openings: strip(plain['openings']), rooms: strip(plain['rooms']) } })
    const reply = await b.call('grid_sheet', { plan: 'works.json', layout: 'works', date: '2026-11-21' })
    expect(reply.isError, reply.text).toBe(false)
    expect(reply.data!['written']).toMatch(/works-works\.pdf$/)
    const kinds = (reply.data!['pages'] as { kind: string }[]).map((p) => p.kind)
    expect(kinds.filter((k) => k === 'floor').length).toBeGreaterThanOrEqual(3)
    const refused = await b.call('grid_sheet', { plan: 'plain.json', layout: 'works' })
    expect(refused.isError).toBe(true)
    expect(refused.text).toContain('states no phase')
    const words = await b.call('grid_sheet', { plan: 'works.json', layout: 'works', sheet: { version: '1', name: 'X' } })
    expect(words.isError).toBe(true)
    expect(words.text).toContain('a works sheet takes none')
  }, 120000)
})
