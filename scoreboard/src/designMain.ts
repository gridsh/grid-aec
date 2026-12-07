// `npm run design-evals`: runs each brief of a set through an agent with Grid's tools, a few
// times, and keeps each run's plan, Grid's pictures and Grid's figures; then scores the plans
// against the set's briefs, offline, and writes the review page. Running the agent costs money,
// so the owner runs it, and it refuses to run in CI. Read scoreboard/design/README.md first.
//
//   --set <dir>              the briefs, one folder each (scoreboard/design/examples when left out)
//   --only <id,id>           only these briefs of the set
//   --runs <n>               runs of each brief (3)
//   --out <dir>              where the round is kept (.design-evals/<round>)
//   --round <name>           the round's name (the date and time it starts)
//   --agent <file.json>      the agent to run: { "command", "args", "answer": "claude-json" | "text" }
//                            (Claude Code headless, `claude -p`, when left out)
//   --model <id>             the model, for the default agent
//   --budget-usd <n>         the most one run may spend, for the default agent (5)
//   --timeout-minutes <n>    the longest one run may take (30)
//   --grid local|npx         the Grid the agent talks to: this checkout's build (local), or npx -y grid-aec
//   --check                  read the set and say what a round would run; call nothing
//   --score <round>          score a kept round's plans again, offline, and write its review page
//   --review <round>         write a kept round's review page
//   --scores <file>          check a reviewer's scores (scores-<round>.json) against the rubric and,
//                            when it is kept (in --out, else .design-evals/<round>), the round; then
//                            print each criterion's mean and the plans accepted
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DESIGN_CRITERIA, defaultAgent, readAgentOutput, readBriefSet, readScoresFile, rescoreRound, roundSummary, runDesignEvals, scoresSummary, type AgentCommand, type AgentOutcome, type DesignBrief, type DesignJob, type RoundRecord, type RunAgent } from './design'
import { reviewData, reviewPage } from './designReview'

const ROOT = fileURLToPath(new URL('../..', import.meta.url))
const GRID = join(ROOT, 'packages', 'cli', 'dist', 'grid.mjs')

function argument(argv: readonly string[], name: string): string | undefined {
  const at = argv.indexOf(name)
  if (at < 0) return undefined
  const value = argv[at + 1]
  if (value === undefined || value.startsWith('--')) throw new Error(`${name} needs a value`)
  return value
}

function positive(value: string | undefined, name: string, fallback: number): number {
  if (value === undefined) return fallback
  const n = Number(value)
  if (!Number.isFinite(n) || n <= 0) throw new Error(`${name} must be a number above 0`)
  return n
}

function readAgent(file: string): AgentCommand {
  const raw = JSON.parse(readFileSync(file, 'utf8')) as Partial<AgentCommand>
  if (typeof raw.command !== 'string' || !Array.isArray(raw.args) || !raw.args.every((a) => typeof a === 'string')) throw new Error(`${file} must hold { "command": "...", "args": ["..."] }`)
  return { command: raw.command, args: raw.args, answer: raw.answer === 'text' ? 'text' : 'claude-json' }
}

/** The agent as a process: Grid's tool server set up for the run's project folder, the prompt on standard input. */
function processAgent(agent: AgentCommand, options: { readonly grid: 'local' | 'npx'; readonly budgetUsd: number; readonly timeoutMs: number }): RunAgent {
  return (job: DesignJob) =>
    new Promise<AgentOutcome>((done) => {
      // The tool server's settings hold this computer's paths, so they stay out of the kept run.
      const scratch = mkdtempSync(join(tmpdir(), 'design-evals-'))
      const mcpConfig = join(scratch, 'mcp.json')
      const server = options.grid === 'local' ? { command: process.execPath, args: [GRID, 'mcp', '--project', job.project] } : { command: 'npx', args: ['-y', 'grid-aec', 'mcp', '--project', job.project] }
      writeFileSync(mcpConfig, JSON.stringify({ mcpServers: { grid: { type: 'stdio', ...server } } }, null, 2))
      const promptFile = join(job.dir, 'prompt.txt')
      const fill = (arg: string): string =>
        arg.replace(/\{mcp_config\}/g, mcpConfig).replace(/\{project\}/g, job.project).replace(/\{prompt_file\}/g, promptFile).replace(/\{budget_usd\}/g, String(options.budgetUsd))
      const started = Date.now()
      const child = spawn(agent.command, agent.args.map(fill), { cwd: job.project, stdio: ['pipe', 'pipe', 'pipe'] })
      let stdout = ''
      let stderr = ''
      let timedOut = false
      const timer = setTimeout(() => {
        timedOut = true
        child.kill('SIGTERM')
      }, options.timeoutMs)
      child.stdout.on('data', (chunk: Buffer) => (stdout += chunk.toString('utf8')))
      child.stderr.on('data', (chunk: Buffer) => (stderr += chunk.toString('utf8')))
      const finish = (exitCode: number | null): void => {
        clearTimeout(timer)
        rmSync(scratch, { recursive: true, force: true })
        writeFileSync(join(job.dir, 'agent.out.txt'), stdout)
        if (stderr.length > 0) writeFileSync(join(job.dir, 'agent.err.txt'), stderr)
        done({ exitCode, timedOut, ms: Date.now() - started, ...readAgentOutput(stdout, agent.answer) })
      }
      child.on('error', (error) => {
        stderr += `${error.message}\n`
        finish(null)
      })
      child.on('close', (code) => finish(code))
      child.stdin.end(job.prompt)
    })
}

/** Runs the built `grid` command in a run's folder; false when it failed, with its message logged. */
function grid(dir: string, args: readonly string[], log: (line: string) => void): { ok: boolean; stdout: string } {
  const result = spawnSync(process.execPath, [GRID, ...args, '--project', dir], { cwd: dir, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  const ok = result.status === 0
  if (!ok) log(`  grid ${args.join(' ')}: ${(result.stderr || result.error?.message || '').trim().split('\n')[0]}`)
  return { ok, stdout: result.stdout ?? '' }
}

/** Grid's pictures (each floor in the simple look, the four facades, the 3D model) and Grid's reports (check and areas) of a kept plan. */
function gridPictures(log: (line: string) => void) {
  return async (dir: string, brief: DesignBrief): Promise<string[]> => {
    mkdirSync(join(dir, 'pictures'), { recursive: true })
    mkdirSync(join(dir, 'figures'), { recursive: true })
    let floors: string[] = []
    try {
      const plan = JSON.parse(readFileSync(join(dir, 'plan.json'), 'utf8')) as { floors?: { id?: unknown }[] }
      floors = (plan.floors ?? []).map((f) => f.id).filter((id): id is string => typeof id === 'string' && /^[A-Za-z0-9_-]+$/.test(id))
    } catch {
      floors = []
    }
    const asked: Array<[string, string[]]> = [
      ...(floors.length === 0 ? [['plan.png', ['--png', '--look', 'simple']] as [string, string[]]] : floors.map((id): [string, string[]] => [`plan-${id}.png`, ['--png', '--look', 'simple', '--floor', id]])),
      ...['north', 'east', 'south', 'west'].map((side): [string, string[]] => [`facade-${side}.png`, ['--png', '--facade', side]]),
      ['3d.png', ['--3d']],
    ]
    const made: string[] = []
    for (const [file, args] of asked) if (grid(dir, ['draw', 'plan.json', ...args, '--out', `pictures/${file}`], log).ok) made.push(file)
    const country = brief.meta.country === undefined ? [] : ['--country', brief.meta.country]
    const check = grid(dir, ['check', 'plan.json', '--json', '--full', ...country], log)
    if (check.stdout.length > 0) writeFileSync(join(dir, 'figures', 'check.json'), check.stdout)
    const areas = grid(dir, ['areas', 'plan.json', '--json'], log)
    if (areas.stdout.length > 0) writeFileSync(join(dir, 'figures', 'areas.json'), areas.stdout)
    return made
  }
}

function setOf(argv: readonly string[]): { dir: string; briefs: DesignBrief[] } {
  const dir = resolve(argument(argv, '--set') ?? join(ROOT, 'scoreboard', 'design', 'examples'))
  const { briefs, problems } = readBriefSet(dir)
  for (const p of problems) console.error(`${p.id}: ${p.problem}`)
  if (problems.length > 0) throw new Error(`${problems.length} brief(s) of the set could not be read.`)
  const only = argument(argv, '--only')?.split(',').map((id) => id.trim()).filter((id) => id.length > 0)
  if (only === undefined) return { dir, briefs }
  const missing = only.filter((id) => !briefs.some((b) => b.id === id))
  if (missing.length > 0) throw new Error(`The set has no brief ${missing.join(', ')}`)
  return { dir, briefs: briefs.filter((b) => only.includes(b.id)) }
}

function writeReview(out: string, round: RoundRecord, briefs: readonly DesignBrief[]): void {
  writeFileSync(join(out, 'review.html'), reviewPage(reviewData(round, briefs)))
  console.log(`The review page: ${join(out, 'review.html')}`)
}

function printSummary(round: RoundRecord): void {
  console.log(`\nRound ${round.round}, ${round.runsPerBrief} run(s) of each brief:`)
  for (const s of roundSummary(round)) console.log(`  ${s.brief}: ${s.plans} of ${s.runs} plans; on average ${s.met} met, ${s.missed} missed (${s.mustMissed} must), ${s.problems} problems, ${s.notMeasured} rooms not measured`)
}

const stamp = (now: Date): string => now.toISOString().slice(0, 16).replace('T', '-').replace(':', '')

/** A reviewer's scores file, checked, in figures: the mean of each criterion and the plans accepted. */
function printScores(file: string, out: string | undefined): void {
  const { scores, against } = readScoresFile(file, (round) => resolve(out ?? join(ROOT, '.design-evals', round)))
  const { scored, accepted, means } = scoresSummary(scores)
  console.log(`Round ${scores.round}, scored by ${scores.reviewer} on ${scores.date}${against === null ? ' (the round is not kept here, so its briefs and runs were not checked)' : ''}:`)
  for (const c of DESIGN_CRITERIA) console.log(`  ${c.title}: ${means[c.id]?.toFixed(2) ?? 'none scored'}`)
  console.log(`Accepted: ${accepted} of the ${scored} plan(s) scored.`)
}

async function main(argv: readonly string[]): Promise<number> {
  const scoresFile = argument(argv, '--scores')
  if (scoresFile !== undefined) {
    printScores(resolve(scoresFile), argument(argv, '--out'))
    return 0
  }
  const scoreDir = argument(argv, '--score')
  const reviewDir = argument(argv, '--review')
  if (scoreDir !== undefined || reviewDir !== undefined) {
    const out = resolve((scoreDir ?? reviewDir)!)
    const { briefs } = setOf(argv)
    const round = scoreDir !== undefined ? rescoreRound(out, briefs) : (JSON.parse(readFileSync(join(out, 'round.json'), 'utf8')) as RoundRecord)
    if (scoreDir !== undefined) printSummary(round)
    writeReview(out, round, briefs)
    return 0
  }

  const { dir, briefs } = setOf(argv)
  const runs = positive(argument(argv, '--runs'), '--runs', 3)
  if (!Number.isInteger(runs)) throw new Error('--runs must be a whole number')
  if (argv.includes('--check')) {
    for (const b of briefs) console.log(`  ${b.id}: ${b.meta.place ?? 'no place stated'}, ${b.brief.rooms.length} room wish(es)`)
    console.log(`${briefs.length} brief(s) in ${basename(dir)} read. A round of ${runs} run(s) each calls the agent ${briefs.length * runs} times. Nothing was called.`)
    return 0
  }
  if (process.env['CI']) throw new Error('The design evals call a model, which costs money, so they do not run in CI. Score kept plans with --score, or run the tests.')
  if (!existsSync(GRID)) throw new Error('Grid is not built: run npm run build first.')

  const round = argument(argv, '--round') ?? stamp(new Date())
  const out = resolve(argument(argv, '--out') ?? join(ROOT, '.design-evals', round))
  const gridFrom = argument(argv, '--grid') ?? 'local'
  if (gridFrom !== 'local' && gridFrom !== 'npx') throw new Error('--grid must be local or npx')
  const agentFile = argument(argv, '--agent')
  const agent = agentFile === undefined ? defaultAgent(argument(argv, '--model')) : readAgent(agentFile)
  const budgetUsd = positive(argument(argv, '--budget-usd'), '--budget-usd', 5)
  const timeoutMs = positive(argument(argv, '--timeout-minutes'), '--timeout-minutes', 30) * 60_000
  mkdirSync(out, { recursive: true })
  console.log(`Round ${round}: ${briefs.length} brief(s), ${runs} run(s) each, kept in ${out}`)
  const log = (line: string): void => console.log(line)
  const record = await runDesignEvals(briefs, { round, out, runs, agent: processAgent(agent, { grid: gridFrom, budgetUsd, timeoutMs }), draw: gridPictures(log), log })
  printSummary(record)
  const cost = record.runs.reduce((sum, r) => sum + (r.agent.costUsd ?? 0), 0)
  console.log(`The agent reported spending ${cost.toFixed(2)} USD in all.`)
  writeReview(out, record, briefs)
  return 0
}

main(process.argv.slice(2)).then(
  (code) => process.exit(code),
  (error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error))
    process.exit(2)
  },
)
