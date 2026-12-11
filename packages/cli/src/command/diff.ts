/**
 * WRT-8: `grid diff` and `grid mark`, the command's side of the tools `grid_diff` and
 * `grid_mark_start`, sharing their code (`versions/`).
 *
 * `grid mark [<name>]` keeps the plan as it is now under a name (`start` unless named) in the
 * markers file beside it. `grid diff [<plan.json>] [--since <name>|git]` compares the plan with
 * that version, or with the version last committed in the project's own git folder, by what
 * stands where: issues first, then the verdict room by room, then the changes one line each.
 * `--rooms` names the rooms meant to be edited, `--floor` narrows the lists to one floor (CMD-32)
 * and `--picture` writes the comparison's picture. CMD-86: `--against <drawing>` compares the plan
 * with a DXF or IFC drawing instead (`versions/against.ts`). CMD-151: `--git` and `--textconv` are
 * git's diff driver and textconv for plan files (`versions/gitDriver.ts`). CMD-148: `--client`
 * writes the client's changes, `changes.pdf` (`sheet/clientChanges.ts`), from an issue (a git tag)
 * or any version `--since` names. QAR-25: `--lock <ids>` holds every part outside the parts named
 * to its place and size, names each that changed, and exits 3 when one did (`runLockDiff`).
 */
import { historySay } from '../versions/words'
import { readPlainId } from '@ongrid/floorplan/types/floorplan'
import { resolveFloor } from '@ongrid/floorplan/geometry'
import { openProject, type Project } from '../fs/projectFiles'
import { DIFF_SHOWS, diffData, diffPictureTold, diffSince, diffText, withLock, type DiffShow } from '../versions/diff'
import { DEFAULT_MARKER, MARKERS_MAX, listMarkers, markerListText, removeMarker, setMarker, type MarkerWords } from '../versions/markers'
import { briefForMarker } from '../versions/briefs'
import { floorOption, loadPlan, PlanRefused } from './plan'
import { missingDefaultPlan, projectPlanFile } from './init'
import { LockRefused } from '../ci/checks/lock'
import { againstData, againstPicture, compareAgainst, withinRefusal } from '../versions/againstFile'
import { DETAIL_OPTION, onePlanFile, parseOptions, PROJECT_OPTION, textOf, UsageError, type OptionSpecs } from './options'
import { roundedData } from '../mcp/figures'
import { REVISION_DATA_NAME } from '../mcp/revisions'
import { readRevision } from '../edit/revision'
import { gitDiffText, gitUnmergedText, textconvText } from '../versions/gitDriver'
import { name, say } from '@ongrid/floorplan/messages'
import { diffTool } from '../mcp/diffTools'
import { serverTool } from '../mcp/serveTools'
import { ReadCommandRefused } from './read'

export const DIFF_OPTIONS: OptionSpecs = {
  ...DETAIL_OPTION,
  // CMD-116: the plan named as grid mark names it.
  '--plan': { takesValue: true, help: 'The plan file to compare, the same as naming it: grid diff <plan.json>. The project\'s plan.json when left out, in a folder grid init made.' },
  '--since': { takesValue: true, help: `What to compare with: a marker's name, git for the version last committed in the project's .git, or phase for the plan before its work (CNT-10). The marker ${DEFAULT_MARKER} when the plan has one, else git.` },
  // CMD-44: the later version, named as --since is.
  '--to': { takesValue: true, help: 'The later version, named as --since is (a marker, git~1, last, a revision or a date): compares two earlier versions. The plan as it is now when left out.' },
  // CMD-86: a .dxf or .ifc file given to --against is a drawing, compared by what differs from it.
  '--against': { takesValue: true, help: 'Another plan file in the project to compare the plan with, as a marker would be: a survey file against a proposal file. It is the earlier side. Give it instead of --since and --to. A DXF or IFC drawing (.dxf, .ifc) is compared instead by the rooms, walls and openings that differ from it by more than --within, in room words.' },
  '--rooms': { takesValue: true, help: 'The rooms meant to be edited, by id, separated by commas: every change outside them is named.' },
  // QAR-25: the parts meant to change; every other part held to its place and size.
  '--lock': { takesValue: true, help: say('en', 'tool.lock.option') },
  '--show': { takesValue: true, help: `What to print: ${DIFF_SHOWS.join(', ')}. all when left out.` },
  '--picture': { takesValue: true, help: 'Write the comparison as a PNG to this file: removed in red, added in green, what changed in amber, the rest pale.' },
  '--out': { takesValue: true, help: 'The same as --picture, named as grid draw and grid sheet name their file.' },
  '--floor': { takesValue: true, help: 'The floor to show: only the changes, rooms and openings on it are listed, and --picture draws it. The issues and the verdict stay whole. Every floor, and for --picture the first floor with a change, when left out.' },
  '--json': { takesValue: false, help: 'Print the comparison as JSON.' },
  '--within': { takesValue: true, help: 'With --against: how far apart, in metres, a wall face, room outline or opening may be and still agree. 0.02 when left out.' },
  '--layers': { takesValue: true, help: 'With --against and a DXF: what layers hold, over their names, as grid write --from takes it (walls=<layer>,<layer>;doors=<layer>;...).' },
  '--units': { takesValue: true, help: 'With --against and a DXF that states no unit: m, cm, mm, in or ft.' },
  ...PROJECT_OPTION,
}

export const MARK_OPTIONS: OptionSpecs = {
  '--plan': { takesValue: true, help: 'The plan file to mark, the same as naming it after the marker: grid mark <name> <plan.json>. The project\'s plan.json when left out, in a folder grid init made.' },
  '--remove': { takesValue: false, help: 'Take the marker off.' },
  // CMD-81: which markers there are, and a name already set.
  '--list': { takesValue: false, help: 'List the markers the plan keeps, each with when it was set, who set it and why. Writes nothing.' },
  '--replace': { takesValue: false, help: 'Set the marker although the plan already has one of that name, replacing it. Left out, that is refused.' },
  // CMD-44: who set the marker and why.
  '--who': { takesValue: true, help: 'Who sets the marker, as you name yourself.' },
  '--note': { takesValue: true, help: 'Why the marker is set, kept with it.' },
  ...PROJECT_OPTION,
}

export interface DiffRequest {
  readonly since?: string
  readonly to?: string
  readonly against?: string
  readonly rooms?: string
  /** QAR-25: the parts meant to change, by id, separated by commas. */
  readonly lock?: string
  readonly show?: string
  readonly picture?: string
  readonly floor?: string
  // CMD-86: the plan against a drawing.
  readonly within?: string
  readonly layers?: string
  readonly units?: string
}

/** The options of `grid diff`, checked before anything is read. */
export function checkDiffRequest(request: DiffRequest): { show: DiffShow; rooms: string[] | undefined; lock: string[] | undefined } {
  if (request.show !== undefined && !(DIFF_SHOWS as readonly string[]).includes(request.show)) throw new UsageError(`--show takes ${DIFF_SHOWS.join(', ')}.`)
  let rooms: string[] | undefined
  if (request.rooms !== undefined) {
    const given = request.rooms.split(',').map((id) => id.trim()).filter((id) => id !== '')
    if (given.length === 0) throw new UsageError('--rooms takes room ids separated by commas, such as kitchen,hall.')
    // CMD-24: the one id rule every tool reads ids by: `baño` is `bano`.
    const plain = given.map(readPlainId)
    if (plain.some((id) => id === null)) throw new UsageError('--rooms takes room ids: letters, digits, dots, dashes and underscores, separated by commas.')
    rooms = plain as string[]
  }
  // QAR-25: the lock's ids, read by the same rule; one neither version has is refused once both are read.
  const lock = request.lock === undefined ? undefined : request.lock.split(',').map((id) => id.trim()).filter((id) => id !== '').map((id) => readPlainId(id) ?? id)
  return { show: (request.show as DiffShow | undefined) ?? 'all', rooms, lock }
}

export interface DiffDone {
  readonly text: string
  readonly json: string
  /** The picture's bytes, when one was asked for and something changed. */
  readonly png: Uint8Array | null
  readonly floor: string | null
  /** QAR-25: whether every part outside the parts named held, with a lock; null with none. */
  readonly held: boolean | null
}

/** CMD-86: a DXF or IFC drawing, by its file's ending; any other file is a plan (CMD-84). */
const isDrawing = (file: string): boolean => /\.(dxf|ifc)$/i.test(file.trim())

export async function runDiff(project: Project, planFile: string, request: DiffRequest): Promise<DiffDone> {
  // CMD-86: --against takes another plan file (CMD-84) or a drawing, told apart by the file's ending.
  if (request.against !== undefined && isDrawing(request.against)) return runAgainst(project, planFile, request)
  for (const name of ['within', 'layers', 'units'] as const) if (request[name] !== undefined) throw new UsageError(`--${name} goes with --against and a drawing: it says how to compare the plan with a .dxf or .ifc file.`)
  const { show, rooms, lock } = checkDiffRequest(request)
  // CMD-15: the picture's path is checked before the plans are read.
  if (request.picture !== undefined) project.writable(request.picture)
  const compared = diffSince(project, planFile, request.since, rooms, request.to, request.against)
  let run = compared
  try {
    run = lock === undefined ? compared : withLock(compared, lock, '--lock')
  } catch (error) {
    if (error instanceof LockRefused) throw new UsageError(error.message)
    throw error
  }
  // CMD-32: a floor the plan does not have is refused by name, never drawn as another.
  const asked = floorOption(run.later.plan, request.floor)
  const data = diffData(run, show, asked)
  let png: Uint8Array | null = null
  let floor: string | null = null
  const lines = [diffText(run, show, asked)]
  if (request.picture !== undefined) {
    if (run.comparison.sameBuilding) lines.push('No picture: nothing changed.')
    else {
      const { comparisonView } = await import('../draw/views')
      // CMD-61: titled, its changes and issues numbered as the text lists them, its turn said.
      const drawn = resolveFloor(run.later.plan, asked ?? run.comparison.diff.changes[0]?.floor)
      const view = await comparisonView(run.comparison, run.later.plan, drawn, undefined, diffPictureTold(run, asked, drawn))
      png = view.png
      floor = view.floor
    }
  }
  // CMD-147: its figures written as grid_diff's data writes them (CMD-22), with the plan's revision.
  const revision = readRevision(project, planFile)?.revision
  return { text: `${lines.join('\n')}\n`, json: `${JSON.stringify(roundedData({ ...data, ...(revision === undefined ? {} : { [REVISION_DATA_NAME]: revision }) }), null, 2)}\n`, png, floor, held: run.lock === undefined ? null : run.lock.findings.length === 0 }
}

/**
 * CMD-86: `grid diff --against <drawing>`: the plan against a DXF or IFC drawing in the project,
 * the rooms, walls and openings that differ by more than `--within`, and its picture with
 * `--picture`. An earlier version's options are refused beside it.
 */
async function runAgainst(project: Project, planFile: string, request: DiffRequest): Promise<DiffDone> {
  for (const name of ['since', 'to', 'rooms', 'show'] as const) if (request[name] !== undefined) throw new UsageError(`--${name} names an earlier version of the plan: --against compares it with a drawing instead. Leave one out.`)
  // QAR-25: a lock holds the plan to an earlier version of itself, not to a drawing.
  if (request.lock !== undefined) throw new UsageError(say('en', 'tool.lock.againstDrawing'))
  const within = request.within === undefined ? undefined : Number(request.within)
  const refusal = withinRefusal(within)
  if (refusal !== null || (request.within !== undefined && request.within.trim() === '')) throw new UsageError(`--${refusal ?? 'within takes a distance in metres.'}`)
  // CMD-15: the picture's path is checked before anything is read.
  if (request.picture !== undefined) project.writable(request.picture)
  const plan = loadPlan(project, planFile).plan
  const asked = floorOption(plan, request.floor)
  const done = compareAgainst(project, planFile, { against: request.against!, ...(within === undefined ? {} : { within }), ...(asked === undefined ? {} : { floor: asked }), ...(request.layers === undefined ? {} : { layers: request.layers }), ...(request.units === undefined ? {} : { units: request.units }) }, plan)
  const lines = [...done.lines]
  let png: Uint8Array | null = null
  let floor: string | null = null
  if (request.picture !== undefined) {
    const view = await againstPicture(done, asked)
    if (view !== null) {
      png = view.png
      floor = view.floor
    }
  }
  return { text: `${lines.join('\n')}\n`, json: `${JSON.stringify(againstData(done), null, 2)}\n`, png, floor, held: null }
}

/**
 * CMD-151: git's two forms of `grid diff`, with the files git names after them: set them with git
 * config (docs/git.md). Listed in `grid diff --help` beside `DIFF_OPTIONS`.
 */
export const DIFF_DRIVER_OPTIONS: OptionSpecs = {
  '--git': { takesValue: false, help: `Git's diff driver: grid diff --git <path> <old-file> <old-hex> <old-mode> <new-file> <new-hex> <new-mode>, as git calls diff.grid.command. Prints how the building changed, in the plan's units, and nothing else; a file that is no plan is diffed as plain text.` },
  '--textconv': { takesValue: false, help: 'Git\'s textconv: grid diff --textconv <file> prints the plan as rooms text, for git log -p and git blame; a file that is no plan is printed as it is.' },
  // CMD-148: the client's changes.
  '--client': { takesValue: false, help: say('en', 'sheet.changes.help') },
}

/** CMD-151: the words git calls the diff driver and textconv with, first after `grid diff`. */
export const DIFF_DRIVER_FORMS = ['--git', '--textconv'] as const

/**
 * CMD-151: whether `grid diff`'s arguments are git's call of the diff driver or of textconv; `--help` after either is the command's help.
 * CMD-148: or the client's changes, `--client` anywhere (`runClientDiff`), which names versions in place of the plan file.
 */
export function isDiffDriver(args: readonly string[]): boolean {
  if (args.includes('--client')) return !args.includes('--help')
  // QAR-25: a lock, which exits 3 when a part outside the parts named changed.
  if (isLockCall(args)) return !args.includes('--help')
  return (DIFF_DRIVER_FORMS as readonly string[]).includes(args[0] ?? '') && !(args.length === 2 && args[1] === '--help')
}

/** The options `grid diff --client` takes: the versions, the plan, the project and the answer as JSON. */
const CLIENT_OPTIONS: readonly string[] = ['--client', '--plan', '--since', '--to', '--against', '--json', '--project']

/**
 * CMD-151: `grid diff --git <path> <old-file> <old-hex> <old-mode> <new-file> <new-hex> <new-mode>`
 * and `grid diff --textconv <file>`, as git runs them. The words after the form are git's, read by
 * their place, never as options: a path may start with a dash. Git names one word after `--git`
 * for a path it could not merge, and nine for a file renamed or copied (the path it has now, and
 * git's note of how alike the two are). The files are git's own, read where git puts them
 * (relative to `cwd`, where git runs it), and only read. Every version is printed, as a diff or as it is, so git never stops on a file.
 */
export async function runDiffDriver(args: readonly string[], out: (text: string) => void, cwd: string): Promise<number> {
  if (args.includes('--client')) return runClientDiff(args, out, cwd)
  if (isLockCall(args)) return runLockDiff(args, out, cwd)
  const [form, ...words] = args
  if (form === '--textconv') {
    if (words.length !== 1) throw new UsageError(`diff --textconv takes the one file git names: grid diff --textconv <file>${words.length === 0 ? '' : `, but was given ${words.length}`}.`)
    out(await textconvText(words[0]!, cwd))
    return 0
  }
  if (words.length === 1) {
    out(gitUnmergedText(words[0]!))
    return 0
  }
  if (words.length !== 7 && words.length !== 9) throw new UsageError(`diff --git takes the seven words git names: grid diff --git <path> <old-file> <old-hex> <old-mode> <new-file> <new-hex> <new-mode>${words.length === 0 ? '' : `, but was given ${words.length}`}. Set it as git config diff.grid.command "grid diff --git".`)
  const [path, oldFile, , , newFile, , , newPath] = words as [string, string, string, string, string, string, string, string | undefined]
  out(gitDiffText({ path, oldFile, newFile, ...(newPath === undefined ? {} : { newPath }) }, cwd))
  return 0
}

/**
 * CMD-148: `grid diff <from> [<to>] --client [--plan <plan.json>] [--json]`: the client's changes
 * from one version to another, written to `exports/changes.pdf`. The names are an issue (a git tag
 * such as `rev-A`, or its letter) or any version `--since` names; a word ending in `.json` is the
 * plan file instead. With no `<from>`, the latest issue that differs from the plan; with no `<to>`,
 * the plan as it is. It runs the tool `grid_diff` with `client: true`, so it answers what the tool
 * answers.
 */
async function runClientDiff(args: readonly string[], out: (text: string) => void, cwd: string): Promise<number> {
  const parsed = parseOptions('diff', args, { ...DIFF_OPTIONS, ...DIFF_DRIVER_OPTIONS })
  const stray = [...parsed.values.keys()].filter((option) => !CLIENT_OPTIONS.includes(option))
  if (stray.length > 0) throw new UsageError(say('en', 'sheet.changes.options', { options: stray.join(', ') }))
  const files = parsed.positionals.filter((word) => /\.json$/i.test(word))
  const versions = parsed.positionals.filter((word) => !/\.json$/i.test(word))
  const plan = textOf(parsed, '--plan')
  if (files.length > 1 || (files.length === 1 && plan !== undefined)) throw new UsageError(say('en', 'sheet.changes.onePlan'))
  const since = textOf(parsed, '--since')
  const to = textOf(parsed, '--to')
  if (versions.length > 2 || (versions.length > 0 && since !== undefined) || (versions.length > 1 && to !== undefined)) throw new UsageError(say('en', 'sheet.changes.versions'))
  const project = openProject(textOf(parsed, '--project'), cwd, 'project')
  // CMD-146: what it wrote and what changed, every line, as before.
  const given: Record<string, unknown> = { client: true, whole: true, detail: true }
  const file = plan ?? files[0]
  if (file !== undefined) given['plan'] = file
  const from = versions[0] ?? since
  if (from !== undefined) given['since'] = from
  const until = versions[1] ?? to
  if (until !== undefined) given['to'] = until
  const against = textOf(parsed, '--against')
  if (against !== undefined) given['against'] = against
  const answer = await serverTool(diffTool, { project }).call(given)
  if (answer.isError === true) throw new ReadCommandRefused(answer.text.replace(/\s+/g, ' ').trim())
  out(parsed.values.has('--json') ? `${JSON.stringify(answer.data ?? {}, null, 2)}\n` : answer.text.endsWith('\n') ? answer.text : `${answer.text}\n`)
  return 0
}

/** QAR-25: whether `grid diff`'s arguments give a lock, `--lock <ids>` or `--lock=<ids>`. */
function isLockCall(args: readonly string[]): boolean {
  return args.some((word) => word === '--lock' || word.startsWith('--lock='))
}

/** The exit status of a lock a part outside the parts named broke: 3, as `--fail-on` exits. */
const EXIT_LOCK_BROKEN = 3

/**
 * QAR-25: `grid diff [<plan.json>] --lock <ids> [...]`: the comparison `grid diff` prints, with
 * every part outside the parts named held to its place and size, each that moved, changed size,
 * went or came named with how far. It takes every option `grid diff` takes, and exits 3 when a
 * part broke the lock, so a script or a hook can stop on it.
 */
async function runLockDiff(args: readonly string[], out: (text: string) => void, cwd: string): Promise<number> {
  const parsed = parseOptions('diff', args, { ...DIFF_OPTIONS, ...DIFF_DRIVER_OPTIONS })
  const project = openProject(textOf(parsed, '--project'), cwd)
  const planOption = textOf(parsed, '--plan')
  const named = [...(planOption === undefined ? [] : [planOption]), ...parsed.positionals]
  let planFile: string
  if (named.length > 0) planFile = onePlanFile('diff', named)
  else {
    planFile = projectPlanFile(project)
    if (!project.exists(planFile)) throw new PlanRefused(missingDefaultPlan(project, planFile))
  }
  if (parsed.values.has('--out') && parsed.values.has('--picture')) throw new UsageError(say('en', 'tool.lock.samePicture'))
  const request: DiffRequest = {
    since: textOf(parsed, '--since'),
    to: textOf(parsed, '--to'),
    against: textOf(parsed, '--against'),
    rooms: textOf(parsed, '--rooms'),
    lock: textOf(parsed, '--lock') ?? '',
    show: textOf(parsed, '--show'),
    picture: textOf(parsed, '--out') ?? textOf(parsed, '--picture'),
    floor: textOf(parsed, '--floor'),
    within: textOf(parsed, '--within'),
    layers: textOf(parsed, '--layers'),
    units: textOf(parsed, '--units'),
  }
  const done = await runDiff(project, planFile, request)
  const json = parsed.values.has('--json')
  if (done.png !== null && request.picture !== undefined) {
    const written = project.shown(project.writeFile(request.picture, done.png))
    out(json ? done.json : `${done.text}${say('en', 'tool.lock.picture', { floor: name(done.floor ?? ''), file: written })}\n`)
  } else out(json ? done.json : done.text)
  return done.held === false ? EXIT_LOCK_BROKEN : 0
}

/** `grid mark [<name>]`: sets, or with `--remove` takes off, a start marker. */
export function runMark(project: Project, planFile: string, name: string | undefined, remove: boolean, words: MarkerWords = {}, list = false): string {
  if (list) return `${markerListText(listMarkers(project, planFile))}\n`
  const marker = name ?? DEFAULT_MARKER
  if (remove) {
    const done = removeMarker(project, planFile, marker)
    return `Took marker ${JSON.stringify(marker)} off. Markers kept in ${done.file}: ${done.names.join(', ') || 'none'}.\n`
  }
  const loaded = loadPlan(project, planFile)
  // CMD-57: the brief beside the plan is kept with the marker.
  const brief = briefForMarker(project, planFile)
  const done = setMarker(project, planFile, marker, loaded.text ?? JSON.stringify(loaded.plan), undefined, { ...words, brief })
  const briefLine = `${historySay(typeof brief === 'string' ? 'tool.brief.markKept' : brief === null ? 'tool.brief.markNone' : 'tool.brief.markUnread', { name: marker })}\n`
  const rolled = done.rolled === null ? '' : `${historySay('tool.history.markerRolled', { name: { name: done.rolled.name }, max: MARKERS_MAX })}\n`
  return `${done.replaced ? 'Set marker' : 'Marked'} ${JSON.stringify(marker)}: the plan as it is now, kept in ${done.file}. Markers: ${done.names.join(', ')} (at most ${MARKERS_MAX}). After the edit, grid diff --since ${marker} says what changed.\n${briefLine}${rolled}`
}
