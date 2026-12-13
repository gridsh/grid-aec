/**
 * The `grid` command, which `grid-aec` runs too. It keeps what a model cannot work out on its own
 * (CMD-149): `init`, `ci`, `check`, `areas`, `schedule`, `takeoff` (the reading commands, CMD-48,
 * `read.ts`), `diff`, `sheet`, `seats`, `preview` and `mcp`, the tool server under the name an agent's
 * host types (`npx -y grid-aec mcp`, CMD-9), and what git and the set's issues run (`merge-plan`,
 * `issue`, `diff --git`). Every other operation is a library function and a tool of the tool
 * server; typing one of the commands that left says which (`moved.ts`).
 *
 * A thin front end. Each command reads its own options strictly (see `options.ts`), reads the
 * plan, hands it to Grid's packages, and writes what comes back. `mcp` starts the tool server
 * an agent's host talks to, from the same file. Each prints a short answer unless `--detail` (CMD-146).
 *
 * Every file a command reads or writes is inside the project folder: the folder named with
 * `--project`, or else the folder it runs in. Any other path is refused (`fs/projectFiles.ts`).
 * A project folder that holds `grid.json`, as `grid init` makes it, is a Grid project: there
 * `check`, `areas`, `schedule`, `takeoff`, `diff` and `sheet` read its `plan.json` when no plan file is named
 * (`init.ts`).
 *
 * Exit codes: 0 when the command did its work, 1 when the plan or a path was refused or a file
 * could not be written, 2 when the command line was refused, 3 when the answer holds the condition
 * `--fail-on` named (CMD-48). Every refusal is one line on standard error, with its cause first.
 */
import { planFloors } from '@ongrid/floorplan/geometry'
import { version } from '../../package.json'
import { CanvasMissing } from '../draw/canvas'
import { openProject, PathRefused, type Project } from '../fs/projectFiles'
import { TextNotDecoded } from '../fs/textEncoding'
import { FontsMissing } from '../sheet/fonts'
import { linkSeats, occupancyFileOf, occupancyText, OccupancyRefused, readOccupancy } from '../occupancy/occupancy'
import { checkDrawingRequest, drawingIntoProject, drawingLine, drawingOutFiles, includeOption, makeDrawing, makeSheet, readSheetWords, sheetIntoProject, sheetKindOf, sheetLanguage, type SheetRequest } from '../sheet/sheetFile'
import { askedLanguage, languageFor, unknownLanguage } from './language'
import { closingLine, unknownLanguageLine } from '../mcp/closingLine'
import { inLanguage } from './words'
import { shortText } from '../mcp/shortText'
import { isMovedCommand, movedLine } from './moved'
import { startToolServer } from '../mcp/serve'
import { HTTP_ENDPOINT, HTTP_HOST, HTTP_PORT, HttpRefused, startHttpToolServer } from '../mcp/http'
import { PREVIEW_PORT, startLocalPreview } from '../preview/localServer'
import { projectResources, projectTools } from '../mcp/serveTools'
import { readToolGroups, TOOL_GROUPS } from '../mcp/toolGroups'
import { CHECK_OPTIONS, checkFailOn, checkFails, checkJson, checkPlan, checkText, markNote, withSeen, type MarkAsk, type MarkDone } from './check'
import { readSeen, SeenRefused } from '../seen/marks'
import { firmForCheck } from '../firm/measure'
import { briefMissedText } from '../brief/answer'
import { isReadCommand, READ_COMMANDS, ReadCommandRefused, runRead } from './read'
import { DIFF_DRIVER_OPTIONS, DIFF_OPTIONS, isDiffDriver, runDiff, runDiffDriver } from './diff'
import { MERGE_PLAN_COMMAND, runMergePlan } from './mergePlan'
import { ISSUE_COMMAND, runIssue } from './issue'
import { COMPOSE_COMMAND, runCompose } from './compose'
import { MarkerRefused } from '../versions/markers'
import { GitUnread } from '../versions/git'
import { DEFAULT_LANGUAGE, isLanguage, listenForKeys, readLanguage } from '@ongrid/floorplan/messages'
import { INIT_GIT_OPTION, INIT_OPTIONS, initFolder, initProject, InitRefused, initText, PROJECT_FILE, PROJECT_PLAN, projectPlanFile, missingDefaultPlan } from './init'
import { DETAIL_ASKED_COMMAND, helpText, onePlanFile, parseOptions, PROJECT_OPTION, textOf, UsageError, type OptionSpecs } from './options'
import { loadPlan, PlanRefused, type LoadedPlan } from './plan'
import { ExportWriteFailed, refusedFormat } from './export'
import { SHEET_OPTIONS } from './sheet'
import { RoomsRefused } from './write'
import { REFUSAL_DATA_NAME, refusalRecord, type RefusalCodeName } from '../refusal/record'
import { andCommands, oneTopicOnly, readTopic, topicsOverview } from '../guide/helpTopics'

export const EXIT_OK = 0
export const EXIT_REFUSED = 1
export const EXIT_USAGE = 2
/** CMD-48: the answer holds the condition `--fail-on` names, for CI to stop on. */
export const EXIT_FAILED_ON = 3

export interface CommandIo {
  readonly stdout: (data: string | Uint8Array) => void
  readonly stderr: (text: string) => void
  /** Whether standard output is a terminal, where a PNG's bytes would be noise. */
  readonly stdoutIsTerminal: boolean
  readonly cwd: string
}

/** Why a file could not be written. The message is one line. */
class WriteFailed extends Error {}

const HELP_FLAG: OptionSpecs = { '--help': { takesValue: false, help: 'Show this help.' } }

/** CMD-52: the tool server's options: the project folder and the tool groups it lists. */
const SERVE_OPTIONS: OptionSpecs = {
  ...PROJECT_OPTION,
  '--tools': { takesValue: true, help: `The tool groups to list, split at commas: ${TOOL_GROUPS.join(', ')}. grid_project and grid_help are always listed. Every tool but the layout group's when left out.` },
  // CMD-68: the same server over MCP's streamable HTTP transport.
  '--http': { takesValue: false, help: `Serves MCP's streamable HTTP at http://${HTTP_HOST}:<port>${HTTP_ENDPOINT} in place of standard input and output.` },
  '--port': { takesValue: true, help: `With --http: the port, from 1 to 65535, or 0 for any free one. ${HTTP_PORT} when left out.` },
  '--host': { takesValue: true, help: `With --http: the address to listen on. ${HTTP_HOST}, this computer only, when left out.` },
  '--open-to-network': { takesValue: false, help: 'With --http and --host: lets other computers reach the server, with no sign-in and no encryption.' },
  '--projects': { takesValue: true, help: 'With --http: the folder whose folders are the projects; each session names its own as ?project=<folder>.' },
}

/** VEW-4: the local preview page's options. */
const PREVIEW_OPTIONS: OptionSpecs = {
  '--port': { takesValue: true, help: `The port on 127.0.0.1 to serve the page on, from 1 to 65535, or 0 for any free one. ${PREVIEW_PORT} when left out, or another one free when that is in use.` },
  ...PROJECT_OPTION,
}

/** CMD-48: a reading command's line in the overview; each takes its tool's options (`read.ts`). */
const readEntry = (name: string): { usage: string; summary: string; options: OptionSpecs } => ({ usage: READ_COMMANDS[name]!.usage, summary: READ_COMMANDS[name]!.summary, options: {} })

const COMMANDS = {
  init: {
    usage: 'grid init [<folder>] [--git]',
    summary: `Starts a project folder: ${PROJECT_FILE}, a starter ${PROJECT_PLAN} and exports/. Makes the folder when it isn't there.`,
    options: { ...INIT_OPTIONS, ...INIT_GIT_OPTION },
  },
  // CMD-48: the tool server's reading tools that stay commands, each one a command.
  ci: readEntry('ci'),
  check: {
    usage: 'grid check [<plan.json>] [--floor <id>] [--full] [--detail] [--json] [--fail-on problems|notes] [--seen <n> --reason <text> --by <name> | --unseen <n>] [--lang en|es] [--project <folder>]',
    summary: 'Checks a plan and prints the report: what the drawing checks find, never a verdict. Short, about this plan, unless --full. --seen sets a note aside as seen, with your reason and name, in the marks file beside the plan.',
    options: CHECK_OPTIONS,
  },
  areas: readEntry('areas'),
  schedule: readEntry('schedule'),
  takeoff: readEntry('takeoff'),
  // SHT-79: a drawing part and its anchors, for a page composed elsewhere.
  part: readEntry('part'),
  // SHT-90: the plan's key figures, the ones a cover prints.
  figures: readEntry('figures'),
  diff: {
    usage: 'grid diff [<plan.json>] [--plan <plan.json>] [--since <name>|git [--to <name>] | --against <other.json>|<drawing.dxf>|<drawing.ifc>] [--rooms <ids>] [--lock <ids>] [--show all|summary|changes|issues] [--picture|--out <file.png>] [--floor <id>] [--within <m>] [--layers <spec>] [--units <unit>] [--detail] [--json] [--project <folder>] | grid diff <issue> [<issue>] --client [--plan <plan.json>] [--since <issue>] [--to <issue>] [--against <other.json>] [--json] [--project <folder>] | grid diff --git <path> <old-file> <old-hex> <old-mode> <new-file> <new-hex> <new-mode> | grid diff --textconv <file>',
    summary: 'Says what changed since a start marker or the last commit, by what stands where, not by ids: issues first, then room by room, then each change. --picture draws it. --against compares it with another plan file, or with a DXF or IFC drawing by what differs from it.',
    options: { ...DIFF_OPTIONS, ...DIFF_DRIVER_OPTIONS },
  },
  sheet: {
    usage: 'grid sheet [<plan.json>] [--set construction] [--layout client|check|access|works|drawing] [--sheet <sheet.json>] [--include revisions,brief,seen] [--since <issue>] [--renumber] [--scale 1:N|<in>=<ft>] [--paper A4..A0|Letter|Legal|Tabloid|ARCH-A..ARCH-E|ANSI-A..ANSI-E] [--floor <id>] [--split] [--view <name>] [--room-sizes on|off] [--labels rooms|units|none] [--date <date>] [--out <file.pdf>] [--detail] [--lang en|es] [--project <folder>]',
    summary: 'Writes the plan as an A3 PDF for people (client, with the words of <plan>.sheet.json, or check, with ids and findings), or one floor at a true scale as a PDF, SVG and PNG (drawing).',
    options: SHEET_OPTIONS,
  },
  // SHT-82: an agent's own SVG pages made into one PDF, with what is on each page beside it.
  compose: COMPOSE_COMMAND,
  seats: {
    usage: 'grid seats [<plan.json>] [--project <folder>]',
    summary: 'Lists who sits where, from the occupancy file beside the plan (plan.occupancy.json), by room. No export carries it. For a robot map, an occupancy grid, use grid_export with format map.',
    options: PROJECT_OPTION,
  },
  preview: {
    usage: 'grid preview [<plan.json>] [--port <n>] [--project <folder>]',
    summary: 'Opens the preview as a page in your browser, on this computer only: the plan in 2D and 3D, the part you click shared with the agent, and the room it frames or the parts it picks out. It draws again within 2 s of the plan changing. Ctrl+C stops it.',
    options: PREVIEW_OPTIONS,
  },
  mcp: {
    usage: 'grid mcp [--project <folder>] [--tools <groups>] [--http [--port <n>] [--host <address> [--open-to-network]] [--projects <folder>]]',
    summary: "Starts Grid's tool server on standard input and output, for an agent's host to talk to: npx -y grid-aec mcp. With --http, over HTTP.",
    options: SERVE_OPTIONS,
  },
  // CMD-152 and CMD-153: what git runs and an issue of the set, left out of the overview.
  'merge-plan': MERGE_PLAN_COMMAND,
  issue: ISSUE_COMMAND,
} as const satisfies Record<string, { usage: string; summary: string; options: OptionSpecs }>

type CommandName = keyof typeof COMMANDS

function isCommand(name: string): name is CommandName {
  return Object.hasOwn(COMMANDS, name)
}

const OVERVIEW = [
  'Usage: grid <command> [options]   (grid-aec does the same)',
  '',
  'Commands:',
  // A name of eight letters or more still gets a space before its summary.
  // CMD-152: a command git runs, such as its merge driver, is left out; so is issue (CMD-153).
  ...Object.entries(COMMANDS)
    .filter(([, command]) => !('hidden' in command))
    .map(([name, command]) => `  ${name.length < 8 ? name.padEnd(8) : `${name} `}${command.summary}`),
  '',
  'Run grid <command> --help for its options.',
  '',
  'Grid reads and writes files only inside the project folder: the folder it runs in, or the',
  'one named with --project. The top of a disk and the home folder are never a project folder.',
  'A path outside it, also through a symbolic link, is refused, and so are web addresses,',
  'network paths and names Windows keeps for devices, such as CON or NUL. A relative path',
  'starts from the folder Grid runs in; for the tools of grid mcp, from the project folder.',
  '',
  `With no plan file named, every command uses ${PROJECT_PLAN} in the folder it runs in; a folder that holds ${PROJECT_FILE}, as grid init makes it, is a Grid project. There,`,
  `check, areas, schedule, takeoff, sheet, seats, preview and diff read ${PROJECT_PLAN} when no plan file is named. grid init never replaces a file: it refuses`,
  `a folder that already holds ${PROJECT_FILE} or ${PROJECT_PLAN}.`,
  '',
].join('\n')

/** The commands `grid --help` lists: every one but those git runs and `issue`. */
function shownCommands(): string[] {
  return Object.entries(COMMANDS).filter(([, command]) => !('hidden' in command)).map(([name]) => name)
}

/** CMD-155: the sentence `export --format dxf` (or `ifc`, `--format=dxf`) is refused with, or null for any other request. */
function askedFormat(args: readonly string[]): string | null {
  for (const [i, arg] of args.entries()) {
    const given = arg === '--format' ? args[i + 1] : arg.startsWith('--format=') ? arg.slice('--format='.length) : undefined
    if (given !== undefined) return refusedFormat(given)
  }
  return null
}

function oneLine(text: string): string {
  return text.replace(/\s+/g, ' ').trim()
}

/** Why a file can't be written, in one line; a path outside the project keeps its own refusal. */
function writeRefusal(file: string, error: unknown): unknown {
  if (error instanceof PathRefused) return error
  const code = (error as NodeJS.ErrnoException).code
  if (code === 'ENOENT') return new WriteFailed(`Can't write ${file}: its folder does not exist.`)
  if (code === 'EACCES' || code === 'EPERM') return new WriteFailed(`Can't write ${file}: permission denied.`)
  if (code === 'EISDIR') return new WriteFailed(`Can't write ${file}: it is a folder.`)
  return new WriteFailed(`Can't write ${file}: ${oneLine((error as Error).message)}`)
}

function write(project: Project, file: string, data: string | Uint8Array): string {
  try {
    return project.writeFile(file, data)
  } catch (error) {
    throw writeRefusal(file, error)
  }
}

/** Refuses, as `write` would, a file whose folder is missing or whose name is a folder, writing nothing. */
function checkWritable(project: Project, file: string): void {
  try {
    project.writable(file)
  } catch (error) {
    throw writeRefusal(file, error)
  }
}

/**
 * Says, on standard error, which parts a sheet leaves out: what the plan cannot draw.
 */
function warnLeftOut(io: CommandIo, loaded: LoadedPlan): void {
  // MSG-6: a part the reader left out is named by its id, or its place when it has none.
  const faults = loaded.faults ?? []
  const read = faults.flatMap((f) => (f.kind === 'read-as-meant' || f.kind === 'value-left-out' ? [] : [f.part.id ?? `${f.part.list}[${f.part.index}]`]))
  const ids = [...new Set([...loaded.broken, ...read])].sort()
  const otherwise = faults.length - read.length
  if (otherwise > 0) io.stderr(`Read ${otherwise} value${otherwise === 1 ? '' : 's'} otherwise than written. grid check says which.\n`)
  if (ids.length === 0) return
  const list = ids.length > 5 ? `${ids.slice(0, 5).join(', ')} and ${ids.length - 5} more` : ids.join(', ')
  io.stderr(`Left out ${ids.length} part${ids.length === 1 ? '' : 's'} that can't be drawn: ${list}. grid check says why.\n`)
}

/**
 * MSG-10: what `--seen` or `--unseen` asks, checked: a number, and with `--seen` a reason and a
 * name. `--reason` and `--by` mean nothing without `--seen`, and are refused by name.
 */
function markAsk(parsed: ReturnType<typeof parseOptions>): MarkAsk | null {
  const seen = textOf(parsed, '--seen')
  const unseen = textOf(parsed, '--unseen')
  const reason = textOf(parsed, '--reason')
  const by = textOf(parsed, '--by')
  if (seen !== undefined && unseen !== undefined) throw new UsageError('--seen and --unseen were both given: give one.')
  if (seen === undefined) {
    if (reason !== undefined) throw new UsageError('--reason goes with --seen <n>: it is why that note is set aside.')
    if (by !== undefined) throw new UsageError('--by goes with --seen <n>: it is who sets that note aside.')
  }
  const value = seen ?? unseen
  if (value === undefined) return null
  const flag = seen !== undefined ? '--seen' : '--unseen'
  if (!/^[1-9]\d{0,6}$/.test(value)) throw new UsageError(`${flag} takes the number of a note in the report, such as 3.`)
  const number = Number(value)
  if (seen === undefined) return { mark: 'unseen', number }
  if (reason === undefined) throw new UsageError('--seen needs --reason: why the note is set aside, in one line.')
  if (by === undefined) throw new UsageError('--seen needs --by: who sets it aside, as the name or role you give.')
  return { mark: 'seen', number, reason, by }
}

/**
 * SHT-6: `grid sheet --layout drawing` (or `--scale`, `--paper`): a floor at a true scale, as a
 * PDF, an SVG and a PNG, into `exports/` beside the plan or beside `--out`'s PDF. SHT-20: every
 * floor at one scale when none is named, one PDF page and one SVG and PNG each; `--split` cuts a
 * floor too large for the paper over pages.
 */
async function drawingCommand(io: CommandIo, projectOption: string | undefined, planFile: string, request: SheetRequest): Promise<number> {
  const asked = checkDrawingRequest(request)
  const project = openProject(projectOption, io.cwd)
  const words = readSheetWords(project, planFile, loadPlan(project, planFile), request.sheet)
  if (request.out === undefined) {
    const done = await drawingIntoProject(project, planFile, asked, words, sheetLanguage(request), request.date)
    warnLeftOut(io, done.loaded)
    if (done.note) io.stderr(`${done.note}\n`)
    const files = [done.written.pdf, ...done.written.svgs.flatMap((svg, i) => [svg, done.written.pngs[i]!])]
    io.stdout(`${drawingLine(done.set)}\nWrote ${files.map((file) => project.shown(file)).join(', ').replace(/, ([^,]*)$/, ' and $1')}\n`)
    return EXIT_OK
  }
  // Drawing a large plan takes seconds: a file that can't be written is refused first.
  const one = drawingOutFiles(request.out)
  for (const file of [one.pdf, ...one.svgs, ...one.pngs]) checkWritable(project, file)
  const made = await makeDrawing(project, planFile, asked, words, sheetLanguage(request), request.date)
  const out = drawingOutFiles(request.out, made.set.sheets.length)
  warnLeftOut(io, made.loaded)
  if (made.note) io.stderr(`${made.note}\n`)
  const written = [write(project, out.pdf, made.files.pdf), ...out.svgs.flatMap((svg, i) => [write(project, svg, made.files.svgs[i]!), write(project, out.pngs[i]!, made.files.pngs[i]!)])]
  io.stdout(`${drawingLine(made.set)}\nWrote ${written.map((file) => project.shown(file)).join(', ').replace(/, ([^,]*)$/, ' and $1')}\n`)
  return EXIT_OK
}

/** CMD-146: `grid diff`'s text short, as grid_diff answers, unless --detail asks for every line. */
function diffShown(done: { readonly text: string; readonly json: string }, detail: boolean): string {
  if (detail) return done.text
  return `${shortText({ name: 'grid_diff' }, {}, done.text.replace(/\n$/, ''), JSON.parse(done.json) as Record<string, unknown>, DEFAULT_LANGUAGE, DETAIL_ASKED_COMMAND)}\n`
}

/** `grid sheet --detail`: what is on each page, one line each, after the file named. */
function pagesText(pages: readonly { readonly kind: string; readonly title: string | null; readonly floor?: string }[]): string {
  return pages.map((page, i) => `  ${i + 1}. ${page.kind}${page.title === null ? '' : `: ${page.title}`}${page.floor === undefined ? '' : ` (floor ${page.floor})`}\n`).join('')
}

async function runCommand(name: CommandName, args: readonly string[], io: CommandIo): Promise<number> {
  // CMD-151: git's diff driver and textconv: the words after the form are git's, read by their place.
  if (name === 'diff' && isDiffDriver(args)) return runDiffDriver(args, (text) => io.stdout(text), io.cwd)
  if (isReadCommand(name)) return (await runRead(name, args, io.cwd, (text) => io.stdout(text))) ? EXIT_FAILED_ON : EXIT_OK
  const command = COMMANDS[name]
  const parsed = parseOptions(name, args, { ...command.options, ...HELP_FLAG })
  if (parsed.values.has('--help')) {
    io.stdout(helpText(command.usage, command.summary, command.options))
    return EXIT_OK
  }

  const projectOption = textOf(parsed, '--project')

  // CMD-152: git's merge driver for plan files (`mergePlan.ts`).
  if (name === 'merge-plan') return runMergePlan(parsed.positionals, io.cwd, (text) => io.stdout(text))
  // CMD-153: an issue of the set as a git tag (`issue.ts`).
  if (name === 'issue') return runIssue(parsed, io.cwd, (text) => io.stdout(text))
  // SHT-82: an agent's own SVG pages made into one PDF (`compose.ts`).
  if (name === 'compose') return runCompose(parsed, io.cwd, (text) => io.stdout(text))

  if (name === 'mcp') {
    if (parsed.positionals.length > 0) throw new UsageError(`${name} takes no arguments: got ${parsed.positionals.join(', ')}.`)
    let project: Project | PathRefused
    try {
      project = openProject(projectOption, io.cwd, 'project')
    } catch (error) {
      // A folder named with --project must be right before the server starts. The folder it
      // runs in may not be one, as when a host starts it at the top of the disk: then the
      // preview still works and each file tool answers with the reason.
      if (!(error instanceof PathRefused) || projectOption !== undefined) throw error
      project = error
    }
    // CMD-52: the tool groups named, or every tool.
    const groupsText = textOf(parsed, '--tools')
    const groups = groupsText === undefined ? undefined : readToolGroups(groupsText)
    // CMD-68: the HTTP options mean nothing over standard input and output.
    const http = parsed.values.has('--http')
    const httpOnly = ['--port', '--host', '--open-to-network', '--projects'].find((option) => parsed.values.has(option))
    if (!http) {
      if (httpOnly !== undefined) throw new UsageError(`${httpOnly} goes with --http.`)
      startToolServer(projectTools(project, groups), projectResources())
      return EXIT_OK
    }
    const projectsOption = textOf(parsed, '--projects')
    if (projectsOption !== undefined && projectOption !== undefined) throw new UsageError('--projects names the folder of many projects, --project the one project: give one or the other.')
    if (parsed.values.has('--open-to-network') && !parsed.values.has('--host')) throw new UsageError('--open-to-network goes with --host, the address other computers reach the server at.')
    const portText = textOf(parsed, '--port')
    if (portText !== undefined && (!/^\d{1,5}$/.test(portText) || Number(portText) > 65535)) throw new UsageError('--port takes a whole number from 1 to 65535, or 0 for any free port.')
    let started
    try {
      started = await startHttpToolServer({
        ...(projectsOption === undefined ? { project } : { projects: openProject(projectsOption, io.cwd, 'project') }),
        ...(groups === undefined ? {} : { groups }),
        ...(textOf(parsed, '--host') === undefined ? {} : { host: textOf(parsed, '--host')! }),
        ...(portText === undefined ? {} : { port: Number(portText) }),
        openToNetwork: parsed.values.has('--open-to-network'),
      })
    } catch (error) {
      if (error instanceof HttpRefused) throw new UsageError(error.message)
      if ((error as NodeJS.ErrnoException).code === 'EADDRINUSE') throw new UsageError(`Port ${portText ?? HTTP_PORT} is in use: name another with --port, or 0 for any free one.`)
      throw error
    }
    io.stdout(`Grid's tool server: ${started.url}${projectsOption === undefined ? '' : '?project=<folder>'}\nCtrl+C stops it.\n`)
    return EXIT_OK
  }

  if (name === 'init') {
    const folder = initFolder(parsed.positionals)
    io.stdout(initText(initProject(folder, io.cwd, { git: parsed.values.has('--git') }), folder))
    return EXIT_OK
  }

  // A plan file named on the command line, or else the plan of the Grid project it runs in.
  let planFile: string
  // CMD-116: grid diff takes the plan with --plan too, as grid mark does.
  const planOption = name === 'diff' ? textOf(parsed, '--plan') : undefined
  if (planOption !== undefined && parsed.positionals.length > 0) throw new UsageError('diff takes one plan: name it once, as grid diff <plan.json> or with --plan.')
  if (planOption !== undefined) {
    planFile = onePlanFile(name, [planOption])
  } else if (parsed.positionals.length > 0) {
    planFile = onePlanFile(name, parsed.positionals)
  } else {
    const project = openProject(projectOption, io.cwd)
    planFile = projectPlanFile(project)
    // CMD-18: no plan named and no plan.json there: say where Grid looked.
    if (!project.exists(planFile)) throw new PlanRefused(missingDefaultPlan(project, planFile))
  }

  if (name === 'check') {
    const json = parsed.values.has('--json')
    const ask = markAsk(parsed)
    // CMD-48: what fails a build, read before the plan is.
    const failOn = checkFailOn(textOf(parsed, '--fail-on'))
    const project = openProject(projectOption, io.cwd)
    const loaded = loadPlan(project, planFile)
    // MSG-11: the language asked for, else the plan's own, with its messages loaded.
    const language = await languageFor(askedLanguage(textOf(parsed, '--lang')), loaded.plan)
    const speech = language === 'en' ? {} : { language }
    // COD-8: the firm's own standards beside the plan, when it has a file of them.
    const firm = firmForCheck(project, planFile, loaded.plan)
    // MSG-10: a number is the note's in the whole plan's report, whatever --floor shows.
    const marking = (whole: ReturnType<typeof checkPlan>, asked: MarkAsk): MarkDone =>
      inLanguage(whole.language, whole.decimal, () => markNote(project, planFile, loaded, whole, asked, asked.mark === 'seen' ? '--seen' : '--unseen'))
    const done: MarkDone | null = ask === null ? null : marking(checkPlan(loaded, { firm, ...speech }), ask)
    const result = withSeen(checkPlan(loaded, { floor: textOf(parsed, '--floor'), firm, ...speech }), loaded, readSeen(project, planFile))
    if (json) io.stdout(checkJson(result, done ?? undefined))
    else {
      const report = checkText(result, planFloors(loaded.plan).length, { full: parsed.values.has('--full') || parsed.values.has('--detail') })
      // ARE-27: the person's own figures from the brief beside the plan that the drawing misses, after the report.
      const missed = briefMissedText(project, planFile, loaded.plan)
      const text = missed.length === 0 ? report : `${report.replace(/\n*$/, '')}\n\n${missed.join('\n')}\n`
      // The label stays the first line; what was marked comes right after it.
      io.stdout(done === null ? text : text.replace('\n', `\n${done.text}\n`))
    }
    return failOn !== null && checkFails(result, failOn) ? EXIT_FAILED_ON : EXIT_OK
  }

  if (name === 'diff') {
    const project = openProject(projectOption, io.cwd)
    // CMD-35: --out is --picture under the name draw and sheet use; both at once is refused.
    if (parsed.values.has('--out') && parsed.values.has('--picture')) throw new UsageError('--out and --picture are the same file: leave one out.')
    const request = { since: textOf(parsed, '--since'), to: textOf(parsed, '--to'), against: textOf(parsed, '--against'), rooms: textOf(parsed, '--rooms'), show: textOf(parsed, '--show'), picture: textOf(parsed, '--out') ?? textOf(parsed, '--picture'), floor: textOf(parsed, '--floor'), within: textOf(parsed, '--within'), layers: textOf(parsed, '--layers'), units: textOf(parsed, '--units') }
    const done = await runDiff(project, planFile, request)
    if (done.png !== null && request.picture !== undefined) {
      const written = project.shown(write(project, request.picture, done.png))
      io.stdout(parsed.values.has('--json') ? done.json : `${diffShown(done, parsed.values.has('--detail'))}Wrote the picture of floor ${JSON.stringify(done.floor)} to ${written}\n`)
    } else io.stdout(parsed.values.has('--json') ? done.json : diffShown(done, parsed.values.has('--detail')))
    return EXIT_OK
  }

  if (name === 'preview') {
    const portText = textOf(parsed, '--port')
    const port = portText === undefined ? undefined : Number(portText)
    if (port !== undefined && (!/^\d{1,5}$/.test(portText!) || port > 65535)) throw new UsageError('--port takes a whole number from 1 to 65535, or 0 for any free port.')
    // The plan is named from the folder Grid runs in; the page names it from the project folder, as the tools do.
    const named = openProject(projectOption, io.cwd)
    loadPlan(named, planFile)
    const plan = named.relative(named.resolve(planFile))
    const project = openProject(projectOption, io.cwd, 'project')
    // The page is loaded only here and when a host reads it: no other command reads it at start.
    const { previewPageHtml } = await import('@ongrid/viewer/src/page/previewPage')
    const started = await startLocalPreview({ project, plan, ...(port !== undefined ? { port } : {}), page: previewPageHtml({ plan }) })
    const lines = [`Grid's preview of ${JSON.stringify(plan)}: ${started.url}`]
    if (started.moved) lines.push(`Port ${port ?? PREVIEW_PORT} was in use, so it took ${started.port}.`)
    lines.push('Open it in a browser on this computer; no other computer can reach it. Ctrl+C stops it.')
    io.stdout(`${lines.join('\n')}\n`)
    return EXIT_OK
  }

  if (name === 'seats') {
    const project = openProject(projectOption, io.cwd)
    const loaded = loadPlan(project, planFile)
    const read = readOccupancy(project, planFile)
    if (read === null) {
      throw new OccupancyRefused(`There is no ${project.shown(project.resolve(occupancyFileOf(planFile)))}: who sits where is kept in that file, beside the plan and apart from it.`)
    }
    io.stdout(occupancyText(project.shown(read.file), linkSeats(loaded.plan, read.occupancy)))
    return EXIT_OK
  }

  if (name === 'sheet') {
    const request = {
      set: textOf(parsed, '--set'),
      layout: textOf(parsed, '--layout'), sheet: textOf(parsed, '--sheet'), out: textOf(parsed, '--out'), lang: textOf(parsed, '--lang'),
      scale: textOf(parsed, '--scale'), paper: textOf(parsed, '--paper'), floor: textOf(parsed, '--floor'), roomSizes: textOf(parsed, '--room-sizes'), labels: textOf(parsed, '--labels'), date: textOf(parsed, '--date'),
      ...(parsed.values.has('--split') ? { split: true } : {}),
      // VEW-122: a floor view, printed as a drawing.
      ...(parsed.values.has('--view') ? { view: textOf(parsed, '--view') } : {}),
    }
    const kind = sheetKindOf(request)
    // SHT-64: the record's pages, asked for by name.
    const include = includeOption(textOf(parsed, '--include'), kind)
    if (kind === 'drawing') return drawingCommand(io, projectOption, planFile, request)
    const layout = kind
    const project = openProject(projectOption, io.cwd)
    const words = layout === 'client' ? readSheetWords(project, planFile, loadPlan(project, planFile), request.sheet) : null
    // SHT-74: the issue the construction set's clouds compare with.
    const making = { include, ...(parsed.values.has('--since') ? { since: textOf(parsed, '--since') } : {}), ...(parsed.values.has('--renumber') ? { renumber: true } : {}) }
    if (request.out === undefined) {
      const done = await sheetIntoProject(project, planFile, layout, words, sheetLanguage(request), request.date, false, making)
      warnLeftOut(io, done.loaded)
      if (done.note) io.stderr(`${done.note}\n`)
      io.stdout(`Wrote ${project.shown(done.written)}\n${parsed.values.has('--detail') ? pagesText(done.pages) : ''}`)
      return EXIT_OK
    }
    // Drawing a large plan takes seconds: a file that can't be written is refused first.
    checkWritable(project, request.out)
    const made = await makeSheet(project, planFile, layout, words, sheetLanguage(request), request.date, false, making)
    warnLeftOut(io, made.loaded)
    if (made.note) io.stderr(`${made.note}\n`)
    io.stdout(`Wrote ${project.shown(write(project, request.out, made.pdf))}\n${parsed.values.has('--detail') ? pagesText(made.pages) : ''}`)
    return EXIT_OK
  }

  throw new Error(`The command ${name} is listed and has no code to run.`)

}


/**
 * MSG-40: whether a refused command line still asked for JSON: `--json` given once, as a switch
 * the command takes, and not where a value was wanted.
 */
function readsJson(argv: readonly string[], error: UsageError): boolean {
  if (error.message.includes('"--json"') || error.message.startsWith('--json ')) return false
  const [first] = argv
  const before = argv[argv.indexOf('--json') - 1]
  const options = first !== undefined && isCommand(first) ? (COMMANDS[first].options as OptionSpecs) : {}
  return !(before !== undefined && options[before as `--${string}`]?.takesValue === true)
}

/** MSG-40: a refusal's record, as `--json` prints it on standard output. */
function refusalJson(error: Error, otherwise: RefusalCodeName): string {
  return `${JSON.stringify({ [REFUSAL_DATA_NAME]: refusalRecord(error, error.message, otherwise) }, null, 2)}\n`
}

/**
 * MSG-39: a command that takes `--lang`, and after what it wrote, on standard error, the one line
 * about a language Grid lacks: a word that is no language tag, or words of Grid's said in English.
 */
async function runSayingItsLanguage(name: CommandName, args: readonly string[], io: CommandIo): Promise<number> {
  const { result: code, keys } = await listenForKeys(() => runCommand(name, args, io))
  const parsed = parseOptions(name, args, { ...COMMANDS[name].options, ...HELP_FLAG })
  if (parsed.values.has('--help')) return code
  const asked = textOf(parsed, '--lang')
  const unknown = unknownLanguage(asked)
  const language = readLanguage(asked)
  // A shipped language's own words need no line; with none asked, only the plan's missing words do.
  const line = unknown !== null ? unknownLanguageLine(unknown) : closingLine(language === null || isLanguage(language) ? DEFAULT_LANGUAGE : language, keys)
  if (line !== null) io.stderr(`${line}\n`)
  return code
}

/** Runs one command line, without `node` and the script. Resolves to the exit code. */
export async function runGrid(argv: readonly string[], io: CommandIo): Promise<number> {
  const [first, ...rest] = argv
  try {
    if (first === undefined) {
      throw new UsageError(`Name a command: ${shownCommands().join(', ')}. Run grid --help for more.`)
    }
    if (first === '--help' || first === '-h' || first === 'help') {
      if (first === 'help' && rest.length > 0) {
        const [topic, ...extra] = rest
        if (topic !== undefined && isCommand(topic)) return await runCommand(topic, ['--help'], io)
        // CMD-145: a topic is a page of the documentation, or a section of one (page#section).
        if (extra.length > 0) throw new UsageError(oneTopicOnly(rest))
        const read = await readTopic(topic ?? '')
        if (!read.ok) throw new UsageError(andCommands(read.message, shownCommands()))
        io.stdout(`${read.answer.text}\n`)
        return EXIT_OK
      }
      if (rest.length > 0) throw new UsageError(`${first} takes nothing after it: got ${rest.join(' ')}.`)
      io.stdout(OVERVIEW)
      // CMD-145: `grid help` on its own also lists the topics, one line each.
      if (first === 'help') io.stdout(`\n${topicsOverview()}\n`)
      return EXIT_OK
    }
    if (first === '--version') {
      if (rest.length > 0) throw new UsageError(`--version takes nothing after it: got ${rest.join(' ')}.`)
      io.stdout(`${version}\n`)
      return EXIT_OK
    }
    // CMD-155: export asked for a DXF or an IFC says Grid writes neither, and what it writes.
    const notWritten = first === 'export' ? askedFormat(rest) : null
    if (notWritten !== null) throw new UsageError(notWritten)
    // CMD-149: a command that left the command line says where it went.
    if (isMovedCommand(first)) throw new UsageError(movedLine(first))
    if (!isCommand(first)) {
      throw new UsageError(`There is no command ${JSON.stringify(first)}. Its commands: ${shownCommands().join(', ')}.`)
    }
    return await (Object.hasOwn(COMMANDS[first].options, '--lang') ? runSayingItsLanguage(first, rest, io) : runCommand(first, rest, io))
  } catch (error) {
    // MSG-40: with --json, the refusal as a record on standard output too, for a program to read.
    const json = argv.filter((word) => word === '--json').length === 1
    if (error instanceof UsageError) {
      io.stderr(`grid: ${error.message}\n`)
      if (json && readsJson(argv, error)) io.stdout(refusalJson(error, 'call/usage'))
      return EXIT_USAGE
    }
    if (error instanceof PlanRefused || error instanceof RoomsRefused || error instanceof ExportWriteFailed || error instanceof ReadCommandRefused || error instanceof PathRefused || error instanceof TextNotDecoded || error instanceof WriteFailed || error instanceof InitRefused || error instanceof OccupancyRefused || error instanceof SeenRefused || error instanceof MarkerRefused || error instanceof GitUnread || error instanceof CanvasMissing || error instanceof FontsMissing) {
      io.stderr(`grid: ${error.message}\n`)
      if (json) io.stdout(refusalJson(error, error instanceof WriteFailed ? 'call/write-failed' : 'call/refused'))
      return EXIT_REFUSED
    }
    // Anything else is Grid's own fault. Still one line first, then the detail for a bug report.
    const inside = `something went wrong inside Grid: ${oneLine(String((error as Error)?.message ?? error))}`
    io.stderr(`grid: ${inside}\n`)
    if (error instanceof Error && error.stack) io.stderr(`${error.stack}\n`)
    if (json) io.stdout(`${JSON.stringify({ [REFUSAL_DATA_NAME]: { ...refusalRecord(error, inside, 'call/internal'), code: 'call/internal', retryable: false } }, null, 2)}\n`)
    return EXIT_REFUSED
  }
}
