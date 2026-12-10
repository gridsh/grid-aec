/**
 * `grid_ci` (QAR-22): one check of the whole set, the plan, the brief beside it and the firm's
 * sheet list, against itself (`packages/cli/src/ci/`). Each line is a finding with the figure that
 * would fit; the last says `ci: pass` or `ci: fail (n)`. It checks no building code.
 */
import { ciLines, findingData, runCi } from '../ci/run'
import { ciSetOfFile } from '../ci/read'
import { withConstruction } from '../ci/construction'
import { BOOLEAN, listSchema, NULLABLE_STRING, NUMBER, objectSchema, PLAN_ARG, readPlan, STRING, type GridTool } from './toolkit'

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
    + 'Each line says the figure that would fit, in the plan\'s display (how its person reads lengths), else metres; the last says ci: pass or ci: fail (n). Warnings (a type nothing names, a room the brief only should have) never fail. '
    + 'It checks no building code and says nothing of one. Do not use for the drawing\'s own problems one by one (grid_check) or for the brief line by line (grid_write_brief).',
  args: {
    plan: PLAN_ARG,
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
  }),
  async run(args, context) {
    const { loaded, project, file } = readPlan(context, args['plan'])
    // QAR-24: with the construction set built in memory, for the sheet checks.
    const set = await withConstruction(ciSetOfFile(project, file, loaded.plan), project, file, loaded)
    const result = runCi(set)
    return {
      text: ciLines(result).join('\n'),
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
      },
    }
  },
}
