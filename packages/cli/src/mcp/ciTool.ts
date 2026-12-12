/**
 * `grid_ci` (QAR-22): one check of the whole set, the plan, the brief beside it and the firm's
 * sheet list, against itself (`packages/cli/src/ci/`). Each line is a finding with the figure that
 * would fit; the last says `ci: pass` or `ci: fail (n)`. It checks no building code. QAR-25: with
 * `lock` (and `since`), every part outside the parts named is held to its place and size since
 * that version (`ci/checks/lock.ts`). SHT-83: with `composed`, the set an agent made with
 * grid_compose is checked against the plan too (`ci/composed.ts`, `ci/checks/pages*.ts`). SHT-86: and
 * it is the set checked, in place of Grid's own, when named in the call or by the plan's sheet file
 * (`ci/which.ts`); `sheets` says own or both.
 */
import { ciLines, findingData, runCi } from '../ci/run'
import { ciSetOfFile } from '../ci/read'
import { withConstruction } from '../ci/construction'
import { ComposedRefused } from '../ci/checks/pagesRead'
import { CI_SHEETS, CiSetRefused, pickSet, setLine } from '../ci/which'
import { LockRefused } from '../ci/checks/lock'
import type { CiLock } from '../ci/context'
import { GitUnread } from '../versions/git'
import { MarkerRefused } from '../versions/markers'
import { earlierVersion, sinceWords } from '../versions/diff'
import { say } from '@ongrid/floorplan/messages'
import { asRefusal, BOOLEAN, listSchema, NULLABLE_STRING, NUMBER, objectSchema, PLAN_ARG, readPlan, STRING, ToolRefusal, type GridTool } from './toolkit'

export const CI_TOOL_NAME = 'grid_ci'

const FINDING_SCHEMA = objectSchema({
  code: STRING,
  // FIX-3: and accepted, QAR-23's design choices the plan lists.
  severity: { ...STRING, description: 'fail for a contradiction, which fails the check; warn for a choice to look at, which never does; accepted for a design choice the plan lists in accepted (C48), which never does.' },
  where: { ...listSchema(STRING), description: 'The ids of the parts it is about; empty for the plan as a whole, the brief or the sheet list.' },
  about: { ...STRING, description: 'What it is about, in words: Room "Bed 1".' },
  found: STRING,
  fits: { ...STRING, description: 'What would fit, with its figure: "2.28 m fits", "move 0.03 m".' },
  fix: STRING,
  line: { ...STRING, description: 'The line the answer gives for it.' },
})

export const ciTool: GridTool = {
  name: CI_TOOL_NAME,
  title: 'Check the set against itself',
  hint: 'read',
  description:
    'Use this when you need to know, before a commit, a handover or the next change, whether the drawing set contradicts itself: one check of the whole project. '
    + 'It fails on a room whose stated area (its fact area stated) is not the area its walls enclose, totals that do not add up, a tag not in the schedule or a count that differs, a take-off whose wall lengths are not the plan\'s, a room not closed, an opening that does not fit its wall, an item into a wall, a room the brief asks for that is not drawn, and a sheet the firm\'s firm-standards.json sheet list names that the set does not hold; and, as geometry that contradicts itself, the building inside its set-backs, dimension chains close, wall junctions closed and every room reached from an entrance. '
    + 'Each line says the figure that would fit, in the plan\'s display (how its person reads lengths), else metres; the last says ci: pass or ci: fail (n). Warnings (a type nothing names, a room the brief only should have, glass meeting a solid wall on a mitre or running into it) never fail. '
    + say('en', 'ci.lock.toolSays') + ' '
    + 'With composed, the PDF grid_compose made of your own pages and their grid_part drawings, it checks that set against the plan too: run it after each round of fixes and until it is clean. '
    + 'It checks no building code and says nothing of one. Do not use for the drawing\'s own problems one by one (grid_check) or for the brief line by line (grid_write_brief).',
  args: {
    plan: PLAN_ARG,
    // QAR-25: the parts meant to change, and the version everything else is held to.
    lock: {
      type: 'array',
      description: say('en', 'ci.lock.argSays'),
      examples: [['kitchen', 'dining'], ['bed2']],
      items: { id: true },
      minItems: 1,
      maxItems: 200,
    },
    since: { type: 'string', maxLength: 40, description: say('en', 'ci.lock.sinceSays'), examples: ['start', 'git', 'last'] },
    // SHT-83: a set made with grid_compose, its pages checked against the plan.
    composed: { type: 'string', maxLength: 500, description: say('en', 'ci.composed.argSays'), examples: ['exports/set.pdf'] },
    // SHT-86: the set checked: the composed one when named, else Grid's own; own and both say otherwise.
    sheets: { type: 'string', enum: [...CI_SHEETS], description: say('en', 'ci.set.argSays'), examples: ['both'] },
  },
  outputSchema: objectSchema({
    file: STRING,
    pass: BOOLEAN,
    fails: NUMBER,
    warns: NUMBER,
    accepted: NUMBER,
    findings: { ...listSchema(FINDING_SCHEMA), description: 'Each finding, the ones that fail first.' },
    checks: { ...listSchema(STRING), description: 'The checks that ran, by name, in order.' },
    brief: { ...NULLABLE_STRING, description: 'The brief file read beside the plan, relative to the project; null when there is none.' },
    sheets: { ...NULLABLE_STRING, description: 'The firm\'s file whose sheet list (sheets.list) the set was held to, relative to the project; null when it lists none.' },
    // QAR-25: the lock given, with the version it held the plan to; null with none.
    lock: { type: ['object', 'null'] },
    // SHT-83: the composed set checked, its PDF, parts file and pages; null with none.
    composed: { type: ['object', 'null'], description: say('en', 'ci.composed.field') },
    // SHT-86: which set was checked.
    set: { type: 'string', enum: ['own', 'composed', 'both'], description: say('en', 'ci.set.field') },
  }),
  async run(args, context) {
    const { loaded, project, file } = readPlan(context, args['plan'])
    // QAR-25: the lock, held to the version since names.
    const ids = args['lock'] as string[] | undefined
    if (args['since'] !== undefined && ids === undefined) throw new ToolRefusal(say('en', 'ci.lock.sinceAlone', { since: 'since', lock: 'lock' }))
    let lock: CiLock | undefined
    if (ids !== undefined) {
      try {
        const earlier = earlierVersion(project, file, args['since'] as string | undefined)
        lock = { ids, before: earlier.loaded.plan, since: sinceWords(earlier.since) }
      } catch (error) {
        throw error instanceof MarkerRefused || error instanceof GitUnread ? new ToolRefusal(error.message) : asRefusal(error)
      }
    }
    // SHT-86: the set that ships, read before anything is built: a composed set named in the call or by the plan's
    // sheet file is checked with pages/* and Grid's own set is not built; with none, Grid's own is, with sheet/*.
    // A set not made with grid_compose is refused.
    let pick: Awaited<ReturnType<typeof pickSet>>
    try {
      pick = await pickSet(project, file, loaded, loaded.plan, { ...(typeof args['composed'] === 'string' ? { composed: args['composed'] } : {}), ...(typeof args['sheets'] === 'string' ? { sheets: args['sheets'] } : {}) })
    } catch (error) {
      throw error instanceof ComposedRefused || error instanceof CiSetRefused ? new ToolRefusal(error.message) : asRefusal(error)
    }
    const composed = pick.composed ?? undefined
    const base = { ...ciSetOfFile(project, file, loaded.plan), ...(lock === undefined ? {} : { lock }), ...(composed === undefined ? {} : { composed }) }
    // QAR-24: with Grid's own construction set built in memory, for the sheet checks.
    const set = pick.which === 'composed' ? base : await withConstruction(base, project, file, loaded)
    let result: ReturnType<typeof runCi>
    try {
      result = runCi(set)
    } catch (error) {
      if (error instanceof LockRefused) throw new ToolRefusal(error.message)
      throw error
    }
    return {
      text: [setLine(pick), ...ciLines(result)].join('\n'),
      data: {
        file: project.relative(project.resolve(file)),
        pass: result.pass,
        fails: result.fails,
        warns: result.warns,
        accepted: result.accepted,
        findings: result.findings.map(findingData),
        checks: [...result.checks],
        brief: set.brief.brief === null && set.brief.problem === null ? null : set.brief.file,
        sheets: set.sheets.families === null && set.sheets.problem === null ? null : set.sheets.file,
        lock: lock === undefined ? null : { ids: [...lock.ids], since: lock.since },
        set: pick.which,
        composed: composed === undefined ? null : { pdf: composed.set.pdf, parts: composed.set.partsFile, pages: composed.set.pages.map((page) => ({ page: page.page, file: page.file, number: page.number, title: page.title })) },
      },
    }
  },
}
