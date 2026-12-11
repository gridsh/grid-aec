/**
 * CMD-147: the library's calls that hand back a file's bytes, or that read more than one plan,
 * each a tool run in memory as the tool server runs it (`callTool`): the export, the drawing, the
 * sheet, the comparison of plans and what changed between two versions of one. Nothing is written.
 */
import { callTool, PLAN_IN_MEMORY, type CallOptions, type ToolAnswered, type ToolOptions } from './engine'
import { planText, refused, type PlanInput, type Refused } from './read'

/** A call that answered but made no file: refused as the tool server refuses a call. */
const noFile = (message: string): Refused => refused(new RangeError(message), 'call/refused')

/** A file made from the plan: its bytes, its name as the tool server would have written it, and the tool's answer. */
export interface FileMade extends ToolAnswered {
  /** The file's bytes, as `grid export` and `grid_export` write them. */
  readonly bytes: Uint8Array
  /** Its path in a project folder, as the tool names it: `exports/plan.glb`. */
  readonly name: string
}

/** The file the answer names as written, out of every file the call wrote. */
function fileOf(answered: ToolAnswered): FileMade | Refused {
  const named = answered.data['written']
  const name = typeof named === 'string' && Object.hasOwn(answered.written, named) ? named : Object.keys(answered.written).find((path) => path.startsWith('exports/') && !path.endsWith('.gitignore'))
  if (name === undefined) return noFile('The call wrote no file.')
  return { ...answered, bytes: answered.written[name]!, name }
}

/**
 * The plan as a file for another program, `options.format` one of `grid_export`'s (glb, obj, usdz,
 * geojson, json, csv, xlsx and the others): its bytes, the same as `grid_export` writes, and every
 * other file the export made beside it (an OBJ's materials) in `written`. Nothing is written. A
 * dxf or ifc is refused: Grid does not write them.
 */
export async function exportPlan(plan: PlanInput, options: ToolOptions & { readonly format: string }, call: CallOptions = {}): Promise<FileMade | Refused> {
  const answered = await callTool('grid_export', plan, options, call)
  return answered.ok ? fileOf(answered) : answered
}

/** What `drawPlan` takes: `grid_view`'s arguments; `kind` plan and `format` svg when left out. */
export type DrawPlanOptions = ToolOptions & { readonly kind?: string; readonly format?: 'svg' | 'png' }

/** A picture drawn: its bytes and their type, with the numbers that made it. */
export interface Drawn extends ToolAnswered {
  readonly bytes: Uint8Array
  readonly mimeType: 'image/svg+xml' | 'image/png'
}

/**
 * A view of the plan drawn, as `grid_view` draws it: SVG text as bytes (`format: 'svg'`, the
 * default, for a plan, facade, section or site, each part with its `data-id`) or a PNG
 * (`format: 'png'`, which needs the optional canvas). Nothing is written.
 */
export async function drawPlan(plan: PlanInput, options: DrawPlanOptions = {}, call: CallOptions = {}): Promise<Drawn | Refused> {
  const format = options.format ?? 'svg'
  const answered = await callTool('grid_view', plan, { kind: 'plan', ...options, format }, call)
  if (!answered.ok) return answered
  if (format === 'svg' && answered.resource !== undefined) return { ...answered, bytes: new Uint8Array(Buffer.from(answered.resource.text, 'utf8')), mimeType: 'image/svg+xml' }
  const image = answered.images[0]
  if (image === undefined) return noFile('The view drew no picture.')
  return { ...answered, bytes: image.data, mimeType: 'image/png' }
}

/**
 * The plan as a PDF sheet, as `grid_sheet` makes it (`layout` client, check, access, works or
 * drawing): the PDF's bytes, and with `layout: 'drawing'` its SVG and PNG beside it in `written`.
 * It needs the optional canvas and the sheet's fonts. Nothing is written.
 */
export async function planSheet(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<FileMade | Refused> {
  const answered = await callTool('grid_sheet', plan, options, call)
  return answered.ok ? fileOf(answered) : answered
}

/**
 * What changed from `earlier` to `later`, as `grid_diff` says it of a plan changed since its start
 * marker: issues first, then room by room, by what stands where. `options` are `grid_diff`'s.
 */
export async function diffPlans(earlier: PlanInput, later: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  const marked = await callTool('grid_mark_start', earlier, {}, call)
  if (!marked.ok) return marked
  return callTool('grid_diff', later, options, { files: { ...(call.files ?? {}), ...marked.written } })
}

/**
 * CMD-148: the client's changes from `before` to `after`, as `grid diff --client` and `grid_diff`
 * with `client: true` write them: a PDF of each change in plain words with its figures before and
 * after, grouped by floor, and each floor's plan with clouds. Its bytes are the file's, as
 * `exportPlan` hands them; `options` are `grid_diff`'s. Nothing is written.
 */
export async function clientChanges(before: PlanInput, after: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<FileMade | Refused> {
  const answered = await diffPlans(before, after, { ...options, client: true }, call)
  return answered.ok ? fileOf(answered) : answered
}

/** The name the n-th plan compared goes by: `plan.json`, then `plan-2.json` and on. */
const comparedName = (index: number): string => (index === 0 ? PLAN_IN_MEMORY : `plan-${index + 1}.json`)

/**
 * Two to six plans compared, the first with each of the others, as `grid_compare` and `grid
 * compare` compare them: their areas side by side, what moved and what changed.
 */
export async function comparePlans(plans: readonly PlanInput[], options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  const files: Record<string, string | Uint8Array> = { ...(call.files ?? {}) }
  const names: string[] = []
  try {
    if (!Array.isArray(plans)) throw Object.assign(new RangeError('comparePlans takes a list of plans.'), { code: 'call/arguments' })
    plans.forEach((plan, index) => {
      names.push(comparedName(index))
      files[comparedName(index)] = planText(plan)
    })
  } catch (error) {
    return refused(error, 'call/arguments')
  }
  return callTool('grid_compare', null, { ...options, plans: names }, { files })
}
