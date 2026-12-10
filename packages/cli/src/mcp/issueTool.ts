/**
 * `grid_issue` (CMD-153): an issue of the set as a git tag, the tool server's side of
 * `grid issue` (`versions/issue.ts`).
 */
import { say } from '@ongrid/floorplan/messages'
import { PlanRefused } from '../command/plan'
import { issueData } from '../command/issue'
import { PathRefused } from '../fs/projectFiles'
import { GitUnread } from '../versions/git'
import { issueSet } from '../versions/issue'
import { MarkerRefused } from '../versions/markers'
import { NUMBER, NULLABLE_STRING, objectSchema, PLAN_ARG, readPlan, STRING, ToolRefusal, type GridTool } from './toolkit'

export const ISSUE_TOOL_NAME = 'grid_issue'

export const issueTool: GridTool = {
  name: ISSUE_TOOL_NAME,
  title: 'Issue the set as a git tag',
  hint: 'write-file',
  description:
    'Use this when the person issues the set: to the client, for permit, as Rev B. One call checks that the plan is committed (an uncommitted change is refused, naming the plan file) and that grid_ci finds no contradiction (a failing finding is refused, named), then makes an annotated git tag called name on HEAD with message, and writes the construction set into the exports folder: the tag is read as the latest issue, so the set carries its letter, its row of the revision table and the clouds round what changed since the issue before. '
    + 'The tag is made by the system git, the one place Grid runs it, with no network call and no push; a name already used is refused, and a tag is never moved. Commit first (the person or you, with git), then call this. '
    + 'Do not use to keep a version while you work (grid_mark_start), to compare versions (grid_diff) or for the set alone (grid_sheet).',
  args: {
    plan: PLAN_ARG,
    name: { type: 'string', required: true, maxLength: 100, description: 'The issue\'s name, the tag\'s: one word with no spaces, such as rev-A, permit or tender.', examples: ['rev-A', 'permit'] },
    message: { type: 'string', maxLength: 500, description: 'The tag\'s message, shown as the issue\'s description in the revision table: who it is for and why. The name when left out.', examples: ['For client', 'Issued for permit'] },
    date: { type: 'string', maxLength: 40, description: 'The date on the sheets: 2026-01-31 or a time such as 2026-01-31T09:00:00Z. SOURCE_DATE_EPOCH when left out, else today.', examples: ['2026-01-31'] },
  },
  outputSchema: objectSchema({
    tag: { ...STRING, description: 'The tag made, the issue\'s name.' },
    letter: { ...STRING, description: 'The issue\'s letter in the revision table: A for the oldest issue, B for the next.' },
    commit: { ...STRING, description: 'The commit tagged, 40 hex digits.' },
    message: STRING,
    earlier: { ...NULLABLE_STRING, description: 'The issue before it, whose plan the clouds compare with; null for the first.' },
    written: { ...STRING, description: 'The construction set written, relative to the project folder.' },
    pages: NUMBER,
    warns: { ...NUMBER, description: 'What grid_ci warns of: choices to look at, which never stop an issue.' },
  }),
  async run(args, context) {
    const { project, file, loaded } = readPlan(context, args['plan'])
    const name = args['name'] as string
    const progress = context.progress
    try {
      const done = await issueSet(project, file, {
        name,
        ...(args['message'] === undefined ? {} : { message: args['message'] as string }),
        ...(args['date'] === undefined ? {} : { date: args['date'] as string }),
        ...(context.language === undefined ? {} : { language: context.language }),
        read: loaded,
        ...(progress === undefined ? {} : { onPage: (page: number, total: number) => progress(page, total, say(context.language ?? 'en', 'sheet.progress.page', { done: page, total })) }),
      })
      return { text: done.lines.join('\n'), data: issueData(done) }
    } catch (error) {
      if (error instanceof PlanRefused || error instanceof PathRefused || error instanceof GitUnread || error instanceof MarkerRefused) throw new ToolRefusal(error.message, { cause: error })
      throw error
    }
  },
}
