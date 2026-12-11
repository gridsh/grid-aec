/**
 * CMD-147: one engine, three doors. A tool of the tool server, run in memory: the same call the
 * server answers and the commands print (`serverTool(...).call`), on a project folder held in
 * memory (`memoryProject`), so the library's answer is the tool's `structuredContent` itself and
 * no file is read or written. The plan given is the file `plan.json` there; a change gives back the
 * plan that file holds after it, and every other file the call wrote, such as an export, as bytes.
 */
import { GRID_VERSION } from '../gridVersion'
import { lockFileOf } from '../edit/revision'
import type { GridTool } from '../mcp/toolkit'
import { REFUSAL_DATA_NAME, type RefusalRecord } from '../refusal/record'
import { memoryProject } from './memoryProject'
import { planText, refused, type PlanFile, type PlanInput, type Refused } from './read'

/** The name the plan given goes by in the folder in memory, and in what a tool says of it. */
export const PLAN_IN_MEMORY = 'plan.json'

/** A tool's arguments, as the tool server takes them, less `plan`: the library gives the plan itself. */
export type ToolOptions = { readonly [argument: string]: unknown }

/** Files beside the plan, as a project folder would hold them: text or bytes, by path inside the folder. */
export type FilesBeside = { readonly [path: string]: string | Uint8Array }

/** What every call of a tool takes besides its arguments. */
export interface CallOptions {
  /**
   * Files the call reads beside the plan, by path inside the folder: the brief
   * (`plan.brief.json`), a fit-out's base plan, a drawing to compare with. Never changed.
   */
  readonly files?: FilesBeside
}

/** A tool's answer, given in memory. */
export interface ToolAnswered {
  readonly ok: true
  /** The tool's answer in words, as the tool server's first text block holds it, never shortened. */
  readonly text: string
  /** The answer as data: the tool's `structuredContent`, never shortened. */
  readonly data: Readonly<Record<string, unknown>>
  /** After a change, the plan as its file holds it now: keep this one. Absent when the plan was not changed. */
  readonly file?: PlanFile
  /** The files the call wrote other than the plan, by path inside the folder: an export, a sheet, the brief. */
  readonly written: Readonly<Record<string, Uint8Array>>
  /** The pictures the answer carries, as the tool server's image blocks. */
  readonly images: readonly { readonly data: Uint8Array; readonly mimeType: string }[]
  /** A file the answer hands back whole, as the tool server's embedded resource: `grid_view`'s SVG. */
  readonly resource?: { readonly uri: string; readonly mimeType: string; readonly text: string }
}

/** The tool server's tools, read on the first call: importing the library loads none of them. */
const toolServer = async (): Promise<typeof import('../mcp/serveTools')> => import('../mcp/serveTools')

/** The tool by its name, or refused. */
function gridTool(tools: readonly GridTool[], name: string): GridTool {
  const tool = tools.find((each) => each.name === name)
  if (tool === undefined) throw Object.assign(new RangeError(`Grid has no tool ${JSON.stringify(name)}.`), { code: 'call/arguments' })
  return tool
}

const sameBytes = (a: Uint8Array | undefined, b: Uint8Array): boolean => a !== undefined && a.length === b.length && a.every((byte, i) => byte === b[i])

/** The lock a change holds on the plan while it writes, let go before it answers: never handed back. */
const LOCK = lockFileOf(PLAN_IN_MEMORY)

/**
 * Runs one tool in memory: `args` as the tool server takes them, the plan given (when the tool
 * reads one) as `plan.json`. Answers as the tool server does, whole: the text, the data, the plan
 * after a change and the files written. A refusal is returned as its record, never thrown.
 */
export async function callTool(name: string, plan: PlanInput | null, args: ToolOptions = {}, options: CallOptions = {}): Promise<ToolAnswered | Refused> {
  const { GRID_TOOLS, serverTool } = await toolServer()
  let tool: GridTool
  let given: Record<string, string | Uint8Array>
  try {
    tool = gridTool(GRID_TOOLS, name)
    if (Object.hasOwn(args, 'plan') || Object.hasOwn(args, 'plan_json')) throw Object.assign(new RangeError('The library gives the plan itself: leave plan and plan_json out of the arguments.'), { code: 'call/arguments' })
    given = { ...(options.files ?? {}), ...(plan === null ? {} : { [PLAN_IN_MEMORY]: planText(plan) }) }
  } catch (error) {
    return refused(error, 'call/arguments')
  }
  const memory = memoryProject(given)
  const before = new Map([...memory.files].map(([path, bytes]) => [path, new Uint8Array(bytes)]))
  // CMD-146: the text whole too, as the data is: the library hands back data, not a short reply.
  const answer = await serverTool(tool, { project: memory.project }).call({ detail: true, ...args, ...(plan === null ? {} : { plan: PLAN_IN_MEMORY }), whole: true })
  // CMD-106: every structured answer says which Grid made it, as `structuredContent` does (a tool's own stands).
  const data: Record<string, unknown> = { gridVersion: GRID_VERSION, ...(answer.data ?? {}) }
  if (answer.isError === true) {
    // MSG-40: the tool server answers every refusal with its record.
    return { ok: false, error: data[REFUSAL_DATA_NAME] as RefusalRecord }
  }
  const written: Record<string, Uint8Array> = {}
  let file: PlanFile | undefined
  for (const [path, bytes] of memory.files) {
    if (sameBytes(before.get(path), bytes)) continue
    if (path === PLAN_IN_MEMORY) file = JSON.parse(Buffer.from(bytes).toString('utf8')) as PlanFile
    else if (path !== LOCK) written[path] = bytes
  }
  return {
    ok: true,
    text: answer.text,
    data,
    ...(file === undefined ? {} : { file }),
    written,
    images: [...(answer.image === undefined ? [] : [answer.image]), ...(answer.images ?? [])],
    ...(answer.resource === undefined ? {} : { resource: answer.resource }),
  }
}
