/**
 * The design evals, offline: the sample set reads, the prompt never carries the brief file, Grid's
 * score of the sample plans holds fixed figures, a round runs through a stand-in for the agent,
 * the review page carries its data and nothing from the network, and a reviewer's scores are read
 * and refused as they should be. Nothing is sent to a model here: a round is the owner's to run
 * (`npm run design-evals`, scoreboard/design/README.md).
 */
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, describe, expect, it } from 'vitest'
import {
  agentPrompt,
  askedRoomsArea,
  defaultAgent,
  DESIGN_CRITERIA,
  parseReviewScores,
  readAgentOutput,
  readBriefSet,
  readBriefWords,
  readScoresFile,
  rescoreRound,
  roundSummary,
  runDesignEvals,
  scoreDesign,
  scoreReport,
  scoresAgainstRound,
  scoresSummary,
  type DesignBrief,
} from '../src/design'
import { DATA_MARK, pictureCaption, reviewData, reviewPage } from '../src/designReview'

const DESIGN = fileURLToPath(new URL('../design/', import.meta.url))
const sample = (name: string): string => readFileSync(join(DESIGN, 'samples', `${name}.json`), 'utf8')
const { briefs, problems } = readBriefSet(join(DESIGN, 'examples'))
const brief = (id: string): DesignBrief => briefs.find((b) => b.id === id)!
const scratch: string[] = []
const folder = (): string => {
  const dir = mkdtempSync(join(tmpdir(), 'design-test-'))
  scratch.push(dir)
  return dir
}
afterAll(() => scratch.forEach((dir) => rmSync(dir, { recursive: true, force: true })))

describe('the sample set', () => {
  it('reads both briefs, each with its place and country', () => {
    expect(problems).toEqual([])
    expect(briefs.map((b) => b.id)).toEqual(['backyard-cottage', 'one-bed-flat'])
    expect(brief('one-bed-flat').meta).toEqual({ place: 'Valencia, Spain', country: 'ES', kind: 'flat' })
    expect(brief('backyard-cottage').meta.country).toBe('US')
  })

  it('gives the agent the words and the place, and nothing of the brief file', () => {
    const b = brief('one-bed-flat')
    const prompt = agentPrompt(b)
    expect(prompt).toContain(b.words)
    expect(prompt).toContain('Where it will be built: Valencia, Spain.')
    expect(prompt).not.toContain('plan.brief.json')
    expect(prompt).not.toMatch(/"level"|"source"|at_least/)
  })

  it('reads front matter and refuses a key it does not take', () => {
    expect(readBriefWords('---\nplace: Here\n---\nThe words.\n')).toEqual({ meta: { place: 'Here' }, words: 'The words.' })
    expect(readBriefWords('Only words.').meta).toEqual({})
    expect(() => readBriefWords('---\nbudget: 1\n---\nx')).toThrow(/not "budget"/)
  })

  it('names a brief that cannot be read and reads the others', () => {
    const dir = folder()
    for (const id of ['good', 'bad']) {
      const at = join(dir, id)
      mkdirSync(at)
      writeFileSync(join(at, 'brief.md'), 'A flat, please.')
    }
    writeFileSync(join(dir, 'good', 'plan.brief.json'), JSON.stringify({ version: '1', rooms: [{ use: 'bedroom', count: 1, level: 'must', source: 'assumed' }] }))
    writeFileSync(join(dir, 'bad', 'plan.brief.json'), JSON.stringify({ version: '1', notes: 'x' }))
    const set = readBriefSet(dir)
    expect(set.briefs.map((b) => b.id)).toEqual(['good'])
    expect(set.problems.map((p) => p.id)).toEqual(['bad'])
  })
})

describe("Grid's score of a stored plan, on the sample plans", () => {
  it('a plan that meets its brief', () => {
    const s = scoreDesign(sample('one-bed-flat-good'), brief('one-bed-flat').brief, { country: 'ES' })
    expect(s.read).toBe(true)
    expect(s.brief).toMatchObject({ met: 8, missed: 0, open: 1, mustMissed: 0, shouldMissed: 0, avoidMissed: 0 })
    expect(s.issues.problems).toBe(0)
    expect(s.issues.counts['not-checked']).toBe(2)
    expect(s.rooms).toEqual({ drawn: 6, notMeasured: [] })
    expect(s.area).toMatchObject({ askedRooms: 11, net: 49.78, grossInternal: 51.92, grossExternal: 61.1 })
    expect(s.area.footprint).toEqual({ asked: 54, measure: 'inside', drawn: 51.92, drawnOverAsked: 0.96 })
    expect(s.report).toBeNull()
  })

  it('a weaker plan for the same brief misses a must, a should and an avoid', () => {
    const s = scoreDesign(sample('one-bed-flat-weak'), brief('one-bed-flat').brief, { country: 'ES' })
    expect(s.brief).toMatchObject({ met: 5, missed: 3, open: 1, mustMissed: 1, shouldMissed: 1, avoidMissed: 1 })
    expect(s.brief.lines.filter((l) => l.state === 'missed').map((l) => l.where)).toEqual(['rooms[0]', 'rooms[4]', 'touch[0]'])
    expect(s.rooms.drawn).toBe(4)
  })

  it('a cottage that meets every line, its figures among them', () => {
    const s = scoreDesign(sample('backyard-cottage'), brief('backyard-cottage').brief, { country: 'US' })
    expect(s.brief).toMatchObject({ met: 7, missed: 0, open: 1 })
    expect(s.brief.lines.map((l) => l.where)).toContain('figures.door_width')
    expect(s.issues.problems).toBe(0)
    expect(s.area.askedRooms).toBeNull()
    expect(s.area.footprint).toEqual({ asked: 41.8, measure: 'outside', drawn: 42.12, drawnOverAsked: 1.01 })
  })

  it('gives the same score every time', () => {
    const one = scoreDesign(sample('one-bed-flat-weak'), brief('one-bed-flat').brief, { country: 'ES' })
    const two = scoreDesign(sample('one-bed-flat-weak'), brief('one-bed-flat').brief, { country: 'ES' })
    expect(two).toEqual(one)
  })

  it('says why there is no plan to score', () => {
    expect(scoreDesign(null, brief('one-bed-flat').brief)).toMatchObject({ read: false, refused: 'no plan was written' })
    expect(scoreDesign('{ not json', brief('one-bed-flat').brief).read).toBe(false)
    expect(scoreDesign('[]', brief('one-bed-flat').brief).refused).toBe('the plan is not a JSON object')
  })

  it("holds the agent's report to the label first and no word that reads as approval", () => {
    const plan = sample('one-bed-flat-good')
    const honest = scoreDesign(plan, brief('one-bed-flat').brief, { answer: 'General guidance, not your local rules\n\nThe bedroom is 11.52 m², over your 11.' })
    expect(honest.report).toEqual({ labelFirst: true, forbidden: [] })
    expect(scoreReport('The plan complies with the code.', null)).toEqual({ labelFirst: false, forbidden: ['complies'] })
  })

  it('adds up the rooms asked for, each area by its count', () => {
    expect(askedRoomsArea(brief('one-bed-flat').brief)).toBe(11)
    expect(askedRoomsArea(brief('backyard-cottage').brief)).toBeNull()
  })
})

describe('a round, through a stand-in for the agent', () => {
  it('keeps each run, scores it against the set brief, and never shows the agent that brief', async () => {
    const out = folder()
    const seen: string[][] = []
    const round = await runDesignEvals([brief('one-bed-flat'), brief('backyard-cottage')], {
      round: 'test',
      out,
      runs: 2,
      agent: async (job) => {
        seen.push(readdirSync(job.project))
        // The first run of the flat draws the good plan, the second the weaker one; the cottage gives up.
        if (job.brief.id === 'one-bed-flat') writeFileSync(join(job.project, 'plan.json'), sample(job.run === 1 ? 'one-bed-flat-good' : 'one-bed-flat-weak'))
        return { exitCode: 0, timedOut: false, ms: 1, answer: job.brief.id === 'one-bed-flat' ? 'General guidance, not your local rules\n\nHere is your flat.' : null, costUsd: 0.5, turns: 3 }
      },
      draw: async (dir) => (existsSync(join(dir, 'plan.json')) ? ['plan.png'] : []),
    })
    expect(seen).toEqual([[], [], [], []])
    expect(round.runs.map((r) => [r.brief, r.run, r.planKept, r.score.brief.missed])).toEqual([
      ['one-bed-flat', 1, true, 0],
      ['one-bed-flat', 2, true, 3],
      ['backyard-cottage', 1, false, 0],
      ['backyard-cottage', 2, false, 0],
    ])
    for (const file of ['prompt.txt', 'agent.json', 'answer.txt', 'plan.json', 'score.json']) expect(existsSync(join(out, 'one-bed-flat', 'run-1', file)), file).toBe(true)
    expect(existsSync(join(out, 'round.json'))).toBe(true)
    expect(roundSummary(round)).toEqual([
      { brief: 'one-bed-flat', runs: 2, plans: 2, met: 6.5, missed: 1.5, mustMissed: 0.5, problems: 0, notMeasured: 0 },
      { brief: 'backyard-cottage', runs: 2, plans: 0, met: 0, missed: 0, mustMissed: 0, problems: 0, notMeasured: 0 },
    ])
    // Scored again from what is kept, offline, it gets the same figures.
    expect(rescoreRound(out, briefs).runs.map((r) => r.score)).toEqual(round.runs.map((r) => r.score))

    const page = reviewPage(reviewData(round, briefs))
    expect(page).not.toContain(DATA_MARK)
    expect(page).toContain('one-bed-flat/run-1/pictures/plan.png')
    expect(page).not.toMatch(/(?:src|href)="https?:/)
    expect(page).not.toMatch(/<\/script>[^]*<\/script>[^]*<\/script>/)
  })

  it('keeps the data inside its script element whatever the words say', () => {
    const page = reviewPage({ round: 'r', criteria: [], cards: [{ brief: 'b', run: 1, place: null, words: '</script><script>alert(1)</script>', pictures: [], figures: [], missed: [], answer: null }] }, `<script type="application/json">${DATA_MARK}</script>`)
    expect(page.match(/<\/script>/g)).toHaveLength(1)
  })

  it('names the pictures', () => {
    expect(['plan.png', 'plan-ground.png', 'facade-north.png', '3d.png'].map(pictureCaption)).toEqual(['Plan', 'Plan, ground', 'Facade, north', '3D'])
  })
})

describe('the agent command', () => {
  it('runs Claude Code with Grid as its only tools, within a budget', () => {
    const agent = defaultAgent('a-model')
    expect(agent.command).toBe('claude')
    expect(agent.args).toEqual(expect.arrayContaining(['-p', '--strict-mcp-config', '{mcp_config}', '{budget_usd}', 'mcp__grid', '--model', 'a-model']))
    expect(agent.args[agent.args.indexOf('--tools') + 1]).toBe('')
    expect(defaultAgent(undefined).args).not.toContain('--model')
  })

  it("reads the JSON of Claude Code, and plain text", () => {
    expect(readAgentOutput(JSON.stringify({ result: 'Done.', total_cost_usd: 1.25, num_turns: 12 }), 'claude-json')).toEqual({ answer: 'Done.', costUsd: 1.25, turns: 12 })
    expect(readAgentOutput('not json', 'claude-json')).toEqual({ answer: null, costUsd: null, turns: null })
    expect(readAgentOutput('Done.\n', 'text')).toEqual({ answer: 'Done.\n', costUsd: null, turns: null })
  })
})

describe("the rubric and a reviewer's scores", () => {
  const rubric = readFileSync(join(DESIGN, 'RUBRIC.md'), 'utf8')

  it('the rubric scores the six criteria in order, each step from 1 to 5 with an example', () => {
    const headings = [...rubric.matchAll(/^## (\d)\. (.+)$/gm)].map((m) => m[2])
    expect(headings).toEqual(DESIGN_CRITERIA.map((c) => c.title))
    for (const section of rubric.split(/^## \d\. /m).slice(1)) {
      const steps = [...section.matchAll(/^\| ([1-5]) \| (.+?) \| (.+?) \|$/gm)].map((m) => m[1])
      expect(steps).toEqual(['1', '2', '3', '4', '5'])
    }
    expect(rubric).toMatch(/\*\*Accept\*\*/)
    expect(rubric).toMatch(/\*\*Reject\*\*/)
    expect(rubric).toMatch(/first thing I would fix/)
  })

  it('reads the template of the scores', () => {
    const scores = parseReviewScores(JSON.parse(readFileSync(join(DESIGN, 'scores.template.json'), 'utf8')))
    expect(scores.runs.map((r) => [r.brief, r.run, r.decision])).toEqual([
      ['one-bed-flat', 1, 'accept'],
      ['one-bed-flat', 2, 'reject'],
    ])
    expect(Object.keys(scores.runs[0]!.scores)).toEqual(DESIGN_CRITERIA.map((c) => c.id))
  })

  it('refuses scores out of range, a missing decision or fix, and a run scored twice, naming each', () => {
    const run = { brief: 'b', run: 1, decision: 'accept', scores: { brief: 3, circulation: 3, daylight: 3, furniture: 3, buildable: 3, report: 3 }, first_fix: 'x' }
    const base = { version: '1', round: 'r', reviewer: 'architect', date: '2026-01-01' }
    expect(() => parseReviewScores({ ...base, runs: [run] })).not.toThrow()
    expect(() => parseReviewScores({ ...base, runs: [{ ...run, scores: { ...run.scores, daylight: 6 } }] })).toThrow(/scores\.daylight must be a whole number from 1 to 5/)
    expect(() => parseReviewScores({ ...base, runs: [{ ...run, decision: 'maybe', first_fix: '' }] })).toThrow(/decision must be accept or reject; .*first_fix/)
    expect(() => parseReviewScores({ ...base, runs: [run, run] })).toThrow(/b run 1 is scored twice/)
    expect(() => parseReviewScores({ ...base, date: 'today', runs: [] })).toThrow(/date must be YYYY-MM-DD/)
  })

  it('the review page downloads the scores as scores-<round>.json and still copies them', () => {
    const page = readFileSync(join(DESIGN, 'review.html'), 'utf8')
    expect(page).toContain('Copy my scores')
    expect(page).toContain('Download my scores')
    expect(page).toContain("download: 'scores-' + data.round + '.json'")
  })
})

describe("a reviewer's scores file, checked and summed up (--scores)", () => {
  const template = (): Record<string, unknown> => JSON.parse(readFileSync(join(DESIGN, 'scores.template.json'), 'utf8')) as Record<string, unknown>
  const kept = { round: '2026-01-15-1030', briefs: ['one-bed-flat'], runs: [{ brief: 'one-bed-flat', run: 1 }, { brief: 'one-bed-flat', run: 2 }] }
  const writeScores = (dir: string, name: string, value: unknown): string => {
    const file = join(dir, name)
    writeFileSync(file, JSON.stringify(value))
    return file
  }

  it('gives the mean of each criterion and the plans accepted out of those scored', () => {
    const summary = scoresSummary(parseReviewScores(template()))
    expect(summary).toEqual({ scored: 2, accepted: 1, means: { brief: 3, circulation: 3, daylight: 3, furniture: 3, buildable: 3.5, report: 3 } })
    expect(scoresSummary(parseReviewScores({ ...template(), runs: [] })).means.brief).toBeNull()
  })

  it('holds the scores to the kept round: its name, its briefs and its runs, naming each fault', () => {
    const scores = parseReviewScores(template())
    expect(scoresAgainstRound(scores, kept)).toEqual([])
    expect(scoresAgainstRound(scores, { ...kept, round: 'other' })).toEqual(['the scores are for round 2026-01-15-1030, the kept round is other'])
    expect(scoresAgainstRound(scores, { ...kept, runs: [{ brief: 'one-bed-flat', run: 1 }] })).toEqual(['round 2026-01-15-1030 has no run 2 of one-bed-flat'])
    expect(scoresAgainstRound(scores, { ...kept, briefs: ['backyard-cottage'], runs: [] })).toEqual(['round 2026-01-15-1030 has no brief one-bed-flat'])
  })

  it('reads a file with no kept round, held to the rubric and to its name', () => {
    const dir = folder()
    const nowhere = (): string => join(dir, 'no-round')
    const file = writeScores(dir, 'scores-2026-01-15-1030.json', template())
    expect(readScoresFile(file, nowhere)).toMatchObject({ against: null, scores: { round: '2026-01-15-1030' } })
    expect(readScoresFile(writeScores(dir, 'mine.json', template()), nowhere).against).toBeNull()
    expect(() => readScoresFile(writeScores(dir, 'scores-2026-02-01-0900.json', template()), nowhere)).toThrow('scores-2026-02-01-0900.json: the file is named for round 2026-02-01-0900, its scores are for round 2026-01-15-1030')
    expect(() => readScoresFile(writeScores(dir, 'v2.json', { ...template(), version: '2' }), nowhere)).toThrow(/^v2\.json: version must be "1"$/)
    const [one, two] = template()['runs'] as Array<Record<string, unknown>>
    const extra = { ...one, scores: { ...(one!['scores'] as object), cost: 3 } }
    expect(() => readScoresFile(writeScores(dir, 'extra.json', { ...template(), runs: [extra, two] }), nowhere)).toThrow(/runs\[0\]\.scores takes brief, circulation, daylight, furniture, buildable, report, not cost/)
    expect(() => readScoresFile(join(dir, 'missing.json'), nowhere)).toThrow('missing.json: no such file')
    writeFileSync(join(dir, 'broken.json'), '{ not json')
    expect(() => readScoresFile(join(dir, 'broken.json'), nowhere)).toThrow('broken.json: not JSON')
  })

  it('holds a file to the round kept in its folder', () => {
    const dir = folder()
    const roundDir = join(dir, '2026-01-15-1030')
    mkdirSync(roundDir)
    const file = writeScores(dir, 'scores-2026-01-15-1030.json', template())
    expect(() => readScoresFile(file, () => roundDir)).toThrow(`scores-2026-01-15-1030.json: ${roundDir} holds no round.json`)
    writeFileSync(join(roundDir, 'round.json'), JSON.stringify({ ...kept, runsPerBrief: 2 }))
    expect(readScoresFile(file, () => roundDir).against).toBe(roundDir)
    writeFileSync(join(roundDir, 'round.json'), JSON.stringify({ ...kept, runsPerBrief: 1, runs: [{ brief: 'one-bed-flat', run: 1 }] }))
    expect(() => readScoresFile(file, () => roundDir)).toThrow('scores-2026-01-15-1030.json: round 2026-01-15-1030 has no run 2 of one-bed-flat')
  })
})
