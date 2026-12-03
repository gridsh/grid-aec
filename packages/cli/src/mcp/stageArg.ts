/**
 * CMD-82: the `stage` argument of the reading tools that take a `state`: the building as one
 * stage of the work finds it and leaves it, from the plan's stages (C39, `stages/read.ts`). The stage is applied first and the state after it, so `state` chooses the
 * side of that stage's work (before, after or both) as it does for a plan's phases. `staged`
 * gives a tool the argument: it finds the stage, refusing one the plan does not have before the
 * tool runs, reads every plan the call reads from it (`readPlan`, through the call's context),
 * and opens the answer with the stage.
 */
import { loadedAtStage, stageData, stageLine } from '../stages/read'
import { asRefusal, planFileOf, projectOf, readPlan, type Answer, type ArgSpec, type GridTool } from './toolkit'

export const STAGE_ARG_NAME = 'stage'

export const STAGE_ARG: ArgSpec = {
  type: 'string',
  maxLength: 80,
  description: 'On a plan with stages of work (grid_set_stages): the stage, by id, name or number from 1, read as its work finds the building (state=before) and leaves it (state=after); its parts\' phases are that stage\'s work. Left out, the plan as before.',
  examples: ['2', 'phase-2'],
}

/** The stage in an answer's data. */
export const STAGE_OUTPUT_FIELD = { type: 'object', description: 'The stage of the work read, when one was asked: its id, name, number from 1, how many stages there are (of), its start and end days (YYYY-MM-DD or null) and the ids the stages name that the plan does not have (unknown).' }

/** The tool with the stage argument (see the header). */
export function staged(tool: GridTool): GridTool {
  const run = tool.run
  const output = tool.outputSchema as { properties?: Record<string, unknown> }
  return {
    ...tool,
    args: { ...tool.args, [STAGE_ARG_NAME]: STAGE_ARG },
    outputSchema: { ...tool.outputSchema, properties: { ...output.properties, stage: STAGE_OUTPUT_FIELD } },
    run(args, context) {
      const asked = args[STAGE_ARG_NAME]
      if (typeof asked !== 'string') return run.call(tool, args, context)
      let read
      try {
        const project = projectOf(context)
        const file = planFileOf(project, args['plan'])
        read = loadedAtStage(project, file, readPlan(context, args['plan']).loaded, asked).read
      } catch (error) {
        throw asRefusal(error)
      }
      const rest = { ...args }
      delete rest[STAGE_ARG_NAME]
      // A table or rooms text is read back as one: its stage is in the data alone.
      const plain = args['format'] === 'csv' || args['as'] === 'rooms'
      const told = (answer: Answer): Answer => ({ ...answer, text: plain ? answer.text : `${stageLine(read)}\n${answer.text}`, data: { ...answer.data, stage: stageData(read) } })
      const made = run.call(tool, rest, { ...context, stage: asked })
      return made instanceof Promise ? made.then(told) : told(made)
    },
  }
}
