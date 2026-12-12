/**
 * CMD-7: the guide for agents is right. `docs/agent-guide.md` is the guide as `guide.ts` writes
 * it, every rooms text in it writes a plan, every plan file in it is read, and the README's
 * quick-start and smallest plan are the guide's.
 *
 * After changing `guide.ts` or a paragraph, write the page again with
 * `GRID_WRITE_GUIDE=1 npx vitest run packages/cli/src/guide`.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { compileRoomsText } from '@ongrid/floorplan/rooms'
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import { indexPlan, roomArea } from '@ongrid/floorplan/geometry'
import { validatePlan } from '@ongrid/floorplan/geometry/validate'
import { agentGuide, GUIDE_SCRIPT, OWN_SET_COMMANDS, OWN_SET_METHOD, OWN_SET_SCRIPT, quickStart, roomUsesPage, SMALLEST_PLAN_FILE, SMALLEST_ROOMS } from '../guide'

const repo = resolve(__dirname, '../../../../..')
const page = join(repo, 'docs', 'agent-guide.md')

const usesPage = join(repo, 'docs', 'room-uses.md')

if (process.env['GRID_WRITE_GUIDE'] === '1') {
  writeFileSync(page, agentGuide())
  writeFileSync(usesPage, roomUsesPage())
}

/** The fenced blocks of a markdown text tagged `tag`. */
function blocks(markdown: string, tag: string): string[] {
  return [...markdown.matchAll(new RegExp('```' + tag + '\\n([\\s\\S]*?)\\n```', 'g'))].map((m) => m[1] as string)
}

describe('the guide for agents', () => {
  it('says a word that is not a use is refused by rooms text, with the uses the writer lists', () => {
    const refused = compileRoomsText('room k "Kennel" kennel 3 x 3').problems[0]
    expect(refused?.code).toBe('rooms/unknown-use')
    expect(agentGuide()).toContain('A word that is not a use is refused on its line, with the uses Grid takes listed')
    const guide = roomUsesPage()
    expect(guide).toContain('Rooms text refuses it on its line, lists the uses it takes and writes nothing')
    const listed = /Use one of: ([^;]+);/.exec(refused?.message ?? '')?.[1]?.split(', ') ?? []
    expect(listed.length).toBeGreaterThan(20)
    for (const use of listed) expect(guide, use).toContain('| `' + use + '` |')
  })

  it('is docs/agent-guide.md, word for word, and its uses page is docs/room-uses.md', () => {
    expect(readFileSync(page, 'utf8'), 'write it again: GRID_WRITE_GUIDE=1 npx vitest run packages/cli/src/guide').toBe(agentGuide())
    expect(readFileSync(usesPage, 'utf8'), 'write it again: GRID_WRITE_GUIDE=1 npx vitest run packages/cli/src/guide').toBe(roomUsesPage())
  })

  it('is one page: at most 310 lines, with the order of work and then a script that imports grid-aec, and from-code.md and library.md linked, in its first 60 lines (CMD-145, CMD-154, SHT-85)', () => {
    const lines = agentGuide().split('\n')
    // SHT-85: 220 lines before "Your own set" added its script, its two tables and its method.
    expect(lines.length).toBeLessThanOrEqual(310)
    const first = lines.slice(0, 60).join('\n')
    expect(first).toContain('import')
    expect(first).toContain('grid-aec')
    expect(first).toContain('](from-code.md')
    expect(first).toContain('](library.md')
    // SHT-85: the opening script, then the script of "Your own set".
    expect(blocks(agentGuide(), 'js')).toEqual([GUIDE_SCRIPT.join('\n'), OWN_SET_SCRIPT.join('\n')])
  })

  describe('"Your own set" (SHT-85)', () => {
    const guide = agentGuide()
    const section = guide.slice(guide.indexOf('## Your own set'), guide.indexOf('\n## ', guide.indexOf('## Your own set') + 1))
    const after = section.slice(section.indexOf('```sh'))
    const afterExample = after.slice(after.indexOf('```', 5) + 4).trim().split('\n')

    it('follows the opening script and gives its script, then grid compose and grid ci --composed', () => {
      expect(guide.indexOf('## Your own set')).toBeGreaterThan(guide.indexOf('## Start here: one script'))
      expect(blocks(section, 'js')).toEqual([OWN_SET_SCRIPT.join('\n')])
      expect(blocks(section, 'sh')).toEqual([OWN_SET_COMMANDS.join('\n')])
      expect(OWN_SET_COMMANDS).toEqual(['grid compose sheets --out exports/set.pdf', 'grid ci house.json --composed exports/set.pdf'])
      for (const word of ['`grid_part`', '`grid_compose`', '`grid_schedule`', '`grid_areas`', 'drawing-parts.md', 'composed-sets.md']) expect(section, word).toContain(word)
    })

    it('holds the sheet kinds: a plan for each floor, a section through each stair, every elevation, with their usual scales', () => {
      expect(section).toContain('| Sheet | Needed | Usual scale |')
      expect(section).toMatch(/\| Floor plan \| one for each floor[^|]*\| 1:50 when the floor fits, else 1:100 \|/)
      expect(section).toMatch(/\| Sections \|[^|]*one through each stair[^|]*\| as the plans \|/)
      expect(section).toMatch(/\| Elevations \| every side[^|]*\| as the sections \|/)
      expect(section).toMatch(/\| Details and build-ups \|[^|]*\| 1:10 or 1:5 \|/)
      expect(section).toMatch(/\| Structure \|[^|]*\| 1:100 \|/)
    })

    it('holds the floor each paper takes at 1:50 and 1:100: 14 x 10 m on A3 at 1:50, 69 x 51 m on A1 at 1:100', () => {
      expect(section).toContain('| A3 | about 340 x 270 mm | 14 x 10 m | 28 x 21 m |')
      expect(section).toContain('| A2 | about 510 x 395 mm | 22 x 17 m | 45 x 33 m |')
      expect(section).toContain('| A1 | about 750 x 570 mm | 34 x 25 m | 69 x 51 m |')
    })

    it('gives the method in order: brief, design in the plan, parts, sheet list, render and look, final check of the figures, composed check until clean, the change', () => {
      const method = OWN_SET_METHOD.join('\n')
      expect(section).toContain(method)
      for (const word of ['render', 'look', 'final']) expect(method, word).toContain(word)
      const steps = ['grid_write_brief', 'Settle the design in the plan before any sheet', 'grid_part', 'List the sheets before you draw', 'render it to a picture', 'in the plan, never only on the page', 'final round', 'composed', 'until it is clean', 'Hand over one PDF', 'lock what must not move']
      let at = 0
      for (const step of steps) {
        const found = method.indexOf(step, at)
        expect(found, step).toBeGreaterThanOrEqual(at)
        at = found
      }
    })

    it('keeps what follows the example to at most 40 lines', () => {
      expect(afterExample.length).toBeLessThanOrEqual(40)
      expect(afterExample.at(-1)).toBe(OWN_SET_METHOD.at(-1))
    })

    it('says where it speaks of sheets that the paper is chosen so the drawings fill it', () => {
      expect(guide).toContain('Choose the paper so the drawings fill it at the scale you want: a small building on a large sheet reads empty.')
    })
  })

  it('tells the model to take the plot\'s location from the brief or ask once, to suggest the template, units and sheets only, with ISO and metric by default (CMD-145)', () => {
    const guide = agentGuide().replace(/\s+/g, ' ')
    expect(guide).toContain('Take the plot\'s location (a country, or a town) from the brief, or ask the person once when the brief has none')
    expect(guide).toContain('Use it only to suggest the drawing template (ISO or US), the display units and the list of sheets')
    expect(guide).toContain('With no answer, take ISO and metric. The location switches no rule')
  })

  it('writes a plan from every rooms text it gives, with no drawing problem', () => {
    const texts = blocks(agentGuide(), 'rooms')
    expect(texts.length).toBeGreaterThanOrEqual(5)
    for (const text of texts) {
      const result = compileRoomsText(text)
      expect(result.problems, text).toEqual([])
      const plan = parseFloorPlan(result.plan)
      expect(validatePlan(plan).issues.filter((issue) => issue.severity === 'error'), text).toEqual([])
    }
  })

  it('reads the smallest plan file by hand: one room of 4.0 by 3.0 inside, with no drawing problem', () => {
    const plan = parseFloorPlan(JSON.parse(SMALLEST_PLAN_FILE))
    expect(validatePlan(plan).issues).toEqual([])
    expect(roomArea(plan.rooms[0]!, indexPlan(plan))).toBeCloseTo(12, 6)
  })

  it('has the README carry its quick-start, whose smallest plan is the guide\'s and is read', () => {
    const readme = readFileSync(join(repo, 'README.md'), 'utf8')
    expect(readme).toContain(quickStart())
    const [smallest] = blocks(quickStart(), 'rooms')
    expect(smallest).toBe(SMALLEST_ROOMS.join('\n'))
    const result = compileRoomsText(smallest as string)
    expect(result.problems).toEqual([])
    expect(() => parseFloorPlan(result.plan)).not.toThrow()
  })

  it('links only to pages and sections that are there', () => {
    const slug = (heading: string): string => heading.trim().toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, '').replace(/\s/g, '-')
    const docs = join(repo, 'docs')
    for (const [, file, anchor] of agentGuide().matchAll(/\]\(([a-z-]+\.md|samples\/)?(?:#([^)]+))?\)/g)) {
      if (file !== undefined) expect(existsSync(join(docs, file)), file).toBe(true)
      if (anchor === undefined) continue
      const target = file === undefined ? agentGuide() : readFileSync(join(docs, file), 'utf8')
      expect([...target.matchAll(/^#{1,4} (.+)$/gm)].map((m) => slug(m[1]!)), `${file ?? ''}#${anchor}`).toContain(anchor)
    }
  })

  it('keeps its quick-start to five steps', () => {
    expect(quickStart().split('\n').filter((line) => /^\d\. /.test(line))).toHaveLength(5)
  })
})

describe('LVL-34 the floor line of the guide', () => {
  it('shows elevation, so a floor above the ground is written where it stands', () => {
    expect(agentGuide()).toContain('floor <id> "<name>" level <n> [elevation <m>]')
  })
})
