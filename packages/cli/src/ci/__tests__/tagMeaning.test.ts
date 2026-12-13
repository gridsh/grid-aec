import { mkdtempSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { compileRoomsText } from '@ongrid/floorplan/rooms'
import { bedroomRenovation } from '@ongrid/floorplan/test-support/phases'
import { wallTags } from '@ongrid/floorplan/geometry/wallTags'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { loadPlan } from '../../command/plan'
import { openProject } from '../../fs/projectFiles'
import { constructionOf } from '../construction'
import type { CiConstruction, CiSheet } from '../context'
import { ciSetInMemory } from '../read'
import { runCi, type CiResult } from '../run'

/**
 * SHT-91: one tag, one meaning, on the construction set Grid builds: `sheet/tag-reused` for a tag
 * drawn for two parts, `sheet/tag-stem-clash` for a wall tag in a mark's letters.
 */

type Built = Extract<CiConstruction, { sheets: unknown }>

const made: string[] = []
afterAll(() => {
  for (const dir of made) rmSync(dir, { recursive: true, force: true })
})

async function built(plan: FloorPlan): Promise<Built> {
  const dir = mkdtempSync(join(tmpdir(), 'grid-ci-tags-'))
  made.push(dir)
  writeFileSync(join(dir, 'grid.json'), '{"version":1}\n')
  writeFileSync(join(dir, 'plan.json'), JSON.stringify(plan))
  const project = openProject(dir, dir, 'project')
  const set = await constructionOf(project, 'plan.json', loadPlan(project, 'plan.json'))
  if ('problem' in set) throw new Error(set.problem)
  return set
}

const ci = (set: Built, sheets: readonly CiSheet[] = set.sheets): CiResult => runCi({ ...ciSetInMemory(set.plan), construction: { ...set, sheets } })
const lines = (result: CiResult, code: string): string[] => result.findings.filter((f) => f.code === code).map((f) => f.line)

/** The sheets with each wall tag's text changed as `change` says. */
const retagged = (sheets: readonly CiSheet[], change: (text: string, wall: string) => string): CiSheet[] =>
  sheets.map((sheet) => ({
    ...sheet,
    printed: { ...sheet.printed, texts: sheet.printed.texts.map((text) => (text.tag?.of === 'wall' ? { ...text, text: change(text.text, text.tag.id) } : text)) },
  }))

/** The wall tags a sheet draws, by the wall each names. */
const wallTagsOf = (sheet: CiSheet): Map<string, Set<string>> => {
  const out = new Map<string, Set<string>>()
  for (const text of sheet.printed.texts) if (text.tag?.of === 'wall') out.set(text.tag.id, new Set([...(out.get(text.tag.id) ?? []), text.text]))
  return out
}

describe('sheet/tag-reused (SHT-91)', () => {
  let set: Built
  beforeAll(async () => {
    set = await built(bedroomRenovation())
  }, 120_000)

  it('passes the renovation as built: each tag names one wall, the kept wall b W05, the new store W06', () => {
    expect(lines(ci(set), 'sheet/tag-reused')).toEqual([])
    expect(lines(ci(set), 'sheet/tag-stem-clash')).toEqual([])
    const plan = set.sheets.find((sheet) => sheet.family === 'plans')!
    const walls = wallTagsOf(plan)
    expect([...walls.get('b')!]).toEqual(['W05'])
    expect([...walls.get('store')!]).toEqual(['W06'])
  })

  it('fails one tag-reused for the store wall\'s tag forced to W05, the kept wall b\'s', () => {
    const forced = retagged(set.sheets, (text, wall) => (wall === 'store' ? 'W05' : text))
    const sheet = set.sheets.find((s) => s.family === 'plans')!.number
    expect(lines(ci(set, forced), 'sheet/tag-reused')).toEqual([
      `fail sheet/tag-reused Tag "W05": drawn for Wall "b" on sheet ${sheet}, and for Wall "store" on sheet ${sheet}; one part for each tag, on every sheet`,
    ])
  })
})

/**
 * Twelve flats on two floors, six to a floor, each a living room and a kitchen to the south and a
 * bedroom and a bathroom to the north, a window in each room: 40 windows marked W1 to W40 by their
 * ids, the first floor's W1 to W16 (its last two flats have none) and the ground floor's W17 to
 * W40; and the doors D1 to D24.
 */
function twelveFlats(): FloorPlan {
  const lines = ['plan "Twelve flats"', 'walls outside 0.3 inside 0.1']
  const flats = ['a', 'b', 'c', 'd', 'e', 'f']
  // The ground floor's windows are W17 to W40, the first floor's W1 to W16.
  const marks = { g: 16, f1: 0 }
  for (const [floor, label, level] of [['g', 'Ground', 0], ['f1', 'First', 3]] as const) {
    let w = marks[floor]
    lines.push(`floor ${floor} "${label}" level ${level} height 3`)
    for (const [k, flat] of flats.entries()) {
      const name = flat.toUpperCase()
      lines.push(`room ${flat}liv "Flat ${name} living" living 3.4 x 5 ${k === 0 ? 'at 0,0' : `east of ${flats[k - 1]}kit`}`)
      lines.push(`room ${flat}kit "Flat ${name} kitchen" kitchen 1.5 x 5 east of ${flat}liv`)
      lines.push(`room ${flat}bed "Flat ${name} bedroom" bedroom 2.9 x 3 north of ${flat}liv`)
      lines.push(`room ${flat}bath "Flat ${name} bathroom" bathroom 2 x 3 east of ${flat}bed`)
      lines.push(`door ${floor}${flat}d between ${flat}liv and ${flat}bed, centred, 0.8 wide`)
      lines.push(`door ${floor}${flat}e between ${flat}kit and ${flat}bath, centred, 0.7 wide`)
      for (const [room, side, width] of [[`${flat}liv`, 'south', 1.0], [`${flat}kit`, 'south', 0.6], [`${flat}bed`, 'north', 1.0], [`${flat}bath`, 'north', 0.6]] as const) {
        w++
        if (floor === 'g' || w <= 16) lines.push(`window W${w} in ${room} ${side}, 0.5 from west, ${width} wide, sill 0.9, height 1.2`)
      }
    }
  }
  const compiled = compileRoomsText(lines.join('\n'))
  if (compiled.problems.length > 0) throw new Error(compiled.problems.map((p) => p.message).join('; '))
  const plan = parseFloorPlan(compiled.plan)
  // Two of the ground floor's inside walls, WT08 and WT09 as written, listed last: so the inside
  // walls cut in two are the 8th, 11th, 14th, 17th and 20th, and the 17th is WT17a and WT17b.
  const last = new Set(wallTags(plan).filter((tag) => tag.floor === 'g' && (tag.tag === 'WT08' || tag.tag === 'WT09')).map((tag) => tag.wall))
  return parseFloorPlan({ ...plan, walls: [...plan.walls.filter((wall) => !last.has(wall.id)), ...plan.walls.filter((wall) => last.has(wall.id))] })
}

describe('sheet/tag-stem-clash (SHT-91)', () => {
  let set: Built
  beforeAll(async () => {
    set = await built(twelveFlats())
  }, 240_000)

  it('gives the walls of a plan whose windows are W1 to W40 the tags WT, and finds no clash', () => {
    const tags = set.sheets.flatMap((sheet) => [...wallTagsOf(sheet).values()].flatMap((texts) => [...texts]))
    expect(tags.length).toBeGreaterThan(0)
    expect(tags.every((tag) => /^WT\d/.test(tag))).toBe(true)
    expect(lines(ci(set), 'sheet/tag-stem-clash')).toEqual([])
    expect(lines(ci(set), 'sheet/tag-reused')).toEqual([])
  })

  it('warns once on each floor sheet with the stem forced to W, naming a wall tag that reads as a window\'s mark', () => {
    const forced = retagged(set.sheets, (text) => text.replace(/^WT/, 'W'))
    const found = lines(ci(set, forced), 'sheet/tag-stem-clash')
    const floors = set.sheets.filter((sheet) => sheet.family === 'plans' && sheet.floor !== undefined)
    expect(floors.map((sheet) => sheet.floor)).toEqual(['g', 'f1'])
    expect(found).toHaveLength(set.sheets.filter((sheet) => wallTagsOf(sheet).size > 0).length)
    // Each floor's 68 wall tags begin with W; the ground floor's W17a stands beside the window W17.
    expect(found).toEqual([
      // SHT-101: on the larger paper the set chooses the cover takes one sheet, so the plans are A-02 and A-03.
      'warn sheet/tag-stem-clash Sheet A-02 "Ground plan, floor level ±0.000": the wall tag "W17a" begins with "W", the letters of the mark "W17", and 67 more wall tags of the sheet do the same; wall tags in letters no door, window, opening or type mark begins with',
      'warn sheet/tag-stem-clash Sheet A-03 "First plan, floor level +3.250": the wall tag "W101a" begins with "W", the letters of the mark "W17", and 67 more wall tags of the sheet do the same; wall tags in letters no door, window, opening or type mark begins with',
    ])
  })
})
