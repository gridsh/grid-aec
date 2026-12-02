/**
 * CMD-114: the reading tools take the plan itself as data, `plan_json`, in place of a path: a
 * plan held in memory or read from a database is asked about with no file written first.
 *
 * The tool is run as it is for a path. Its `plan` is set to the name `plan_json`, and it is given
 * a view of the project (`planDataProject`) in which that name is a file holding the text given.
 * So every read of the plan, the plan cache (CMD-51) and its language included, is the same
 * `loadPlan` a file's is, and the answer is the one the same plan named by its path gives. A
 * fit-out's base plan and a trace image are still read from the project folder. Nothing is written
 * to that name, and the value given is never changed: an object is written as JSON text first.
 * A server with no project folder reads a plan given as data too, on a folder of no files.
 */
import path from 'path'
import { PathRefused, pathProblem, Project, quoted, TEXT_FILE_MAX_BYTES } from '../fs/projectFiles'
import { LINE_MAX_BYTES } from './protocol'
import { ToolRefusal, type ArgSpec, type GridTool, type ToolContext } from './toolkit'

/** The argument's name, and the name the plan goes by in what is said of it. */
export const PLAN_DATA_ARG_NAME = 'plan_json'

/** The most text a plan given as data may hold: a request is read up to this size. */
export const PLAN_DATA_MAX_BYTES = LINE_MAX_BYTES

/** The reading tools that do not take it: grid_diff compares the versions of a file. */
const NOT_TAKEN: ReadonlySet<string> = new Set(['grid_diff'])

/** grid_view reads the plan and writes a file only when asked to (out): a reading tool too. */
const ALSO_TAKEN: ReadonlySet<string> = new Set(['grid_view'])

/** The plan as text: an object written as JSON, text as it is. Refused past the limit. */
function readPlanData(value: unknown): string {
  const text = typeof value === 'string' ? value : JSON.stringify(value)
  if (Buffer.byteLength(text, 'utf8') > PLAN_DATA_MAX_BYTES) {
    throw new ToolRefusal(`${PLAN_DATA_ARG_NAME} is larger than ${PLAN_DATA_MAX_BYTES} bytes, the most one request carries; save the plan as a file in the project folder and name it with plan.`)
  }
  return text
}

export const PLAN_DATA_ARG: ArgSpec = {
  type: 'object',
  description: 'The plan itself, as a JSON object or JSON text, in place of plan: for a plan held in memory or read from a database, asked about with no file written. Answered as the same plan saved as a file and named by plan. At most 1 MiB with the rest of the call; name a larger plan by its path. Not with plan.',
  examples: [{ walls: [], rooms: [], openings: [] }],
  schema: { type: ['object', 'string'], maxLength: PLAN_DATA_MAX_BYTES },
  read: (value) => readPlanData(value),
}

/** Whether a tool takes `plan_json`: it reads the plan `plan` names and changes nothing. */
export function takesPlanData(tool: Pick<GridTool, 'name' | 'hint' | 'args'>): boolean {
  return (tool.hint === 'read' || ALSO_TAKEN.has(tool.name)) && Object.hasOwn(tool.args, 'plan') && !NOT_TAKEN.has(tool.name)
}

/** Whether a call gives the plan as data. */
export function givesPlanData(args: Readonly<Record<string, unknown>>): boolean {
  return typeof args[PLAN_DATA_ARG_NAME] === 'string'
}

/** The tool with `plan_json` beside `plan`, when it takes it; any other tool as it is. */
export function withPlanData(tool: GridTool): GridTool {
  if (!takesPlanData(tool)) return tool
  const args: Record<string, ArgSpec> = {}
  for (const [name, spec] of Object.entries(tool.args)) {
    args[name] = spec
    if (name === 'plan') args[PLAN_DATA_ARG_NAME] = PLAN_DATA_ARG
  }
  return {
    ...tool,
    args,
    run(given, context) {
      if (!givesPlanData(given)) return tool.run(given, context)
      if (given['plan'] !== undefined) throw new ToolRefusal(`Pass the plan once: plan names a file, ${PLAN_DATA_ARG_NAME} gives the plan itself; leave one of them out.`)
      const { [PLAN_DATA_ARG_NAME]: text, ...rest } = given
      const call: ToolContext = { ...context, project: planDataProject(context.project, text as string) }
      return tool.run({ ...rest, plan: PLAN_DATA_ARG_NAME }, call)
    },
  }
}

function errno(code: string, message: string): NodeJS.ErrnoException {
  return Object.assign(new Error(`${code}: ${message}`), { code })
}

/**
 * The project, or a folder of no files when the server has none, in which the name `plan_json`
 * is a file holding `text`. Reading it reads the text; writing it is refused.
 */
export function planDataProject(project: Project | PathRefused, text: string): Project {
  const base = project instanceof PathRefused ? noFolder(project) : project
  const real = base.resolve(PLAN_DATA_ARG_NAME)
  const isData = (given: string): boolean => {
    if (given === PLAN_DATA_ARG_NAME || given === real) return true
    try {
      return base.resolve(given) === real
    } catch {
      return false
    }
  }
  const held = (given: string, maxBytes: number): void => {
    if (Buffer.byteLength(text, 'utf8') > maxBytes) throw errno('EFBIG', `${quoted(given)} is larger than ${maxBytes} bytes`)
  }
  const notWritten = (given: string): PathRefused => new PathRefused(`${quoted(given)} is the plan given as data, ${PLAN_DATA_ARG_NAME}, which Grid reads and never writes.`)
  const view = Object.create(base) as Project
  // Each read of the name answers the text; any other path is the project's own.
  const over = (name: keyof Project, onData: (given: string, ...rest: unknown[]) => unknown): void => {
    const others = base[name] as (...args: unknown[]) => unknown
    Object.defineProperty(view, name, { value: (given: string, ...rest: unknown[]) => (isData(given) ? onData(given, ...rest) : others.call(view, given, ...rest)) })
  }
  over('readText', (given, maxBytes) => {
    held(given, typeof maxBytes === 'number' ? maxBytes : TEXT_FILE_MAX_BYTES)
    return { text, real }
  })
  over('readBytes', (given, maxBytes) => {
    held(given, typeof maxBytes === 'number' ? maxBytes : TEXT_FILE_MAX_BYTES)
    return new Uint8Array(Buffer.from(text, 'utf8'))
  })
  over('readTextIfThere', () => text)
  over('exists', () => true)
  over('isLinked', () => false)
  for (const write of ['writeFile', 'writable', 'appendText', 'createFile', 'removeFile', 'makeFolder'] as const) {
    over(write, (given) => {
      throw notWritten(given)
    })
  }
  return view
}

/** The folder a plan given as data stands in on a server with no project: it holds no file. */
const NO_FOLDER_ROOT = path.resolve(path.sep, 'plan-data')

/**
 * A project of no files, for a server started with none: a path inside it resolves, nothing
 * there is read, and a write is refused with the reason the server has no project folder.
 */
function noFolder(reason: PathRefused): Project {
  const located = (given: unknown): string => {
    if (typeof given !== 'string') throw new PathRefused('A path must be text.')
    const problem = pathProblem(given)
    if (problem !== null) throw new PathRefused(`${quoted(given)} is refused: ${problem}.`)
    const real = path.resolve(NO_FOLDER_ROOT, given.replace(/\\/g, '/'))
    const below = path.relative(NO_FOLDER_ROOT, real)
    if (path.isAbsolute(given) || below.startsWith('..') || path.isAbsolute(below)) throw new PathRefused(`${quoted(given)} is refused: there is no project folder to find it in. ${reason.message}`)
    return real
  }
  const missing = (given: string): never => {
    located(given)
    throw errno('ENOENT', `no such file ${quoted(given)}`)
  }
  const refused = (given: string): never => {
    located(given)
    throw new PathRefused(`${quoted(given)} can't be written: the tool server has no project folder. ${reason.message}`)
  }
  const relative = (real: string): string => path.relative(NO_FOLDER_ROOT, real).split(path.sep).join('/')
  return Object.assign(Object.create(Project.prototype) as Project, {
    folder: NO_FOLDER_ROOT,
    resolve: (given: string) => located(given),
    readText: missing,
    readBytes: missing,
    readTextIfThere: (given: string) => {
      located(given)
      return null
    },
    folderNames: (given: string) => {
      located(given)
      return []
    },
    isLinked: (given: string) => {
      located(given)
      return false
    },
    exists: (given: string) => {
      located(given)
      return false
    },
    writeFile: refused,
    writable: refused,
    appendText: refused,
    createFile: refused,
    removeFile: refused,
    makeFolder: refused,
    relative,
    shown: relative,
  })
}
