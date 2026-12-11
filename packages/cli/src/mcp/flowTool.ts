/**
 * Named flows between rooms' tool (CMD-99): `grid_draw_flow` draws a clean, dirty, staff or
 * material flow through the rooms and doors named, as an arrowed line in its kind's own look, and
 * takes flows out by name. It goes through `writeChange`, as every change does, and changes the
 * drawing only; it comes after `grid_annotate`, whose routes a flow is. The change is
 * `edit/flows.ts`; what a flow passes and the doors flows of different kinds share are the
 * core's (`geometry/flows.ts`), which `grid_check` names too.
 */
import type { PlanFlow } from '@ongrid/floorplan/geometry'
import { drawFlows, type FlowsDrawn } from '../edit/flows'
import { listSchema, objectSchema, PLAN_ARG, STRING, ToolRefusal, type GridTool } from './toolkit'
import { EDIT_OUTPUT, OUT_ARG, writeChange } from './writeTools'

/** The most steps one flow takes and the most flows one call takes out. */
const STEPS_MAX = 500

const flowData = (flow: PlanFlow): Record<string, unknown> => ({ name: flow.id, kind: flow.kind, floor: flow.floor, rooms: [...flow.rooms], doors: [...flow.doors] })

const FLOW_SCHEMA = objectSchema({ name: STRING, kind: STRING, floor: STRING, rooms: listSchema(STRING), doors: listSchema(STRING) }, ['name', 'kind', 'floor', 'rooms', 'doors'])

export const drawFlowTool: GridTool = {
  name: 'grid_draw_flow',
  title: 'Draw a named flow through rooms and doors, and find doors flows of different kinds share',
  hint: 'change-plan',
  description:
    'Use this when the person wants a flow drawn through the building: a clean and a dirty flow in a cleanroom suite or a hospital, staff, patient or visitor flows, material in and waste out, a fire station\'s dirty kit back from a call. '
    + 'Give kind (clean, dirty, staff, material, patient, visitor, waste, goods, or a word of your own) and through, the rooms and doors it passes in order, by id, all on one floor: between two rooms named one after another Grid finds the door joining them (the first by the plan\'s order when several do, and says so), so name a door only to choose it. '
    + 'Grid draws it room to room through each door\'s middle with an arrowhead at its end, in its kind\'s own colour and dash, keyed on the drawing by kind, and grid_view and the sheet show it. name names it (flow-1 and so on when left out); the same name draws it again, remove takes flows out by name first. '
    + 'It answers with each flow on the plan, its rooms and the doors it passes, and every door flows of different kinds pass through, which grid_check names too (plan/flows-share-door): draw one of them through another door to keep them apart. '
    + 'Do not use for the way out or any other arrow that is no flow (grid_annotate kind=route), or for walking distances (grid_measure what=route). A flow is a route on the drawing whose category is flow-<kind>, so rooms text writes it as route flow-clean x,y ...; it changes no part of the building. It replaces the plan file unless out is given.',
  args: {
    plan: PLAN_ARG,
    kind: { type: 'string', id: true, description: 'The flow\'s kind: clean, dirty, staff, material, patient, visitor, waste, goods, or a word of your own. Flows of different kinds should not share a door.', examples: ['clean', 'dirty'] },
    through: { type: 'array', items: { id: true }, minItems: 2, maxItems: STEPS_MAX, description: 'The rooms and doors the flow passes, in order, by id, on one floor. A door between two rooms named one after another is found when left out.', examples: [['gowning', 'airlock', 'cleanroom'], ['bay', 'd4', 'decon', 'lockers']] },
    name: { type: 'string', id: true, description: 'The flow\'s name, its id on the drawing; flow-<n> when left out. A flow of that name is drawn again.', examples: ['clean-in', 'dirty-out'] },
    remove: { type: 'array', items: { id: true }, minItems: 1, maxItems: STEPS_MAX, description: 'Names of flows to take out, before any is drawn.', examples: [['flow-2']] },
    out: OUT_ARG,
  },
  outputSchema: { ...EDIT_OUTPUT, properties: { ...(EDIT_OUTPUT['properties'] as Record<string, unknown>), drawn: FLOW_SCHEMA, flows: listSchema(FLOW_SCHEMA), shared: listSchema(objectSchema({ door: STRING, flows: listSchema(STRING) }, ['door', 'flows'])) } },
  run(args, context) {
    const kind = args['kind'] as string | undefined
    const through = args['through'] as string[] | undefined
    if ((kind === undefined) !== (through === undefined)) throw new ToolRefusal(kind === undefined ? 'through draws a flow: give its kind too (clean, dirty, staff, material or a word of your own).' : 'kind draws a flow: give through too, the rooms and doors it passes in order.')
    if (args['name'] !== undefined && kind === undefined) throw new ToolRefusal('name names the flow drawn: give kind and through too, or take a flow out with remove.')
    let found: FlowsDrawn = { drawn: null, flows: [], shared: [] }
    const changed = writeChange(context, args, (survey) => {
      const made = drawFlows(survey, {
        draw: kind === undefined ? null : { kind, through: through!, ...(args['name'] === undefined ? {} : { name: args['name'] as string }) },
        remove: (args['remove'] as string[] | undefined) ?? [],
      })
      found = made.result
      return made.patch
    })
    const data = {
      ...changed.data,
      ...(found.drawn === null ? {} : { drawn: flowData(found.drawn) }),
      flows: found.flows.map(flowData),
      shared: found.shared.map((s) => ({ door: s.door, flows: s.flows.map((f) => f.id) })),
    }
    return { text: changed.text, data }
  },
}
