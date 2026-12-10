import { spawn } from 'child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

/**
 * QAR-24: the same plan gives the same files, byte for byte. Each sample plan's construction set
 * (`grid sheet --set construction`), its DXF and IFC (`grid export`) and its SVG (`grid draw`) are
 * built twice, each file by the built command in a process of its own, with `SOURCE_DATE_EPOCH`
 * fixed, and compared. The control: a build with only `SOURCE_DATE_EPOCH` changed gives other
 * bytes (the day the set prints, the IFC's time stamp), so the comparison can see a difference.
 */

const root = resolve(__dirname, '../../../../..')
const bundle = join(root, 'packages', 'cli', 'dist', 'grid.mjs')
const SAMPLES = ['flat', 'house', 'open-plan'] as const
/** 6 December 2025, 05:46:40 UTC, and 1 January 2026, 00:00 UTC. */
const EPOCH = '1765000000'
const OTHER = '1767225600'
const KINDS = ['pdf', 'dxf', 'ifc', 'svg'] as const
type Kind = (typeof KINDS)[number]

/** The command that makes a sample's file of a kind, and where it lands: a file, or standard output. */
function command(sample: string, kind: Kind): { readonly args: string[]; readonly out: string | null } {
  if (kind === 'pdf') return { args: ['sheet', `${sample}.json`, '--set', 'construction', '--out', `${sample}.pdf`], out: `${sample}.pdf` }
  if (kind === 'svg') return { args: ['draw', `${sample}.json`], out: null }
  return { args: ['export', `${sample}.json`, '--format', kind, '--out', `${sample}.${kind}`], out: `${sample}.${kind}` }
}

/** Runs the built command in a process of its own, with `SOURCE_DATE_EPOCH` set: its standard output, once it exits 0. */
function grid(dir: string, epoch: string, args: readonly string[]): Promise<Buffer> {
  return new Promise((done, fail) => {
    const child = spawn(process.execPath, [bundle, ...args], { cwd: dir, env: { ...process.env, SOURCE_DATE_EPOCH: epoch } })
    const out: Buffer[] = []
    const err: Buffer[] = []
    child.stdout.on('data', (chunk: Buffer) => out.push(chunk))
    child.stderr.on('data', (chunk: Buffer) => err.push(chunk))
    child.on('error', fail)
    child.on('close', (status) => (status === 0 ? done(Buffer.concat(out)) : fail(new Error(`grid ${args.join(' ')} exited ${status}: ${Buffer.concat(err).toString('utf8')}`))))
  })
}

const made: string[] = []

/** A project folder holding the three sample plans. */
function project(): string {
  const dir = mkdtempSync(join(tmpdir(), 'grid-same-bytes-'))
  made.push(dir)
  writeFileSync(join(dir, 'grid.json'), '{"version":1}\n')
  for (const sample of SAMPLES) copyFileSync(join(root, 'docs', 'samples', `${sample}.json`), join(dir, `${sample}.json`))
  mkdirSync(join(dir, 'exports'), { recursive: true })
  return dir
}

/** Each sample's files of the kinds asked, built in a fresh project, a few processes at a time. */
async function build(epoch: string, kinds: readonly Kind[] = KINDS, samples: readonly string[] = SAMPLES): Promise<Map<string, Buffer>> {
  const dir = project()
  const jobs = samples.flatMap((sample) => kinds.map((kind) => ({ key: `${sample}.${kind}`, ...command(sample, kind) })))
  const files = new Map<string, Buffer>()
  let next = 0
  const worker = async (): Promise<void> => {
    while (next < jobs.length) {
      const job = jobs[next++]!
      const printed = await grid(dir, epoch, job.args)
      files.set(job.key, job.out === null ? printed : readFileSync(join(dir, job.out)))
    }
  }
  await Promise.all([worker(), worker(), worker()])
  return files
}

afterAll(() => {
  for (const dir of made) rmSync(dir, { recursive: true, force: true })
})

describe('the same plan gives the same bytes (QAR-24)', () => {
  let first: Map<string, Buffer>
  let second: Map<string, Buffer>
  beforeAll(async () => {
    if (!existsSync(bundle)) throw new Error('dist/grid.mjs is missing: run npm run build first (npm test does it)')
    ;[first, second] = await Promise.all([build(EPOCH), build(EPOCH)])
  }, 300_000)

  it('builds each sample\'s construction set, DXF, IFC and SVG the same, byte for byte, twice', () => {
    expect([...first.keys()].sort()).toEqual(SAMPLES.flatMap((sample) => KINDS.map((kind) => `${sample}.${kind}`)).sort())
    for (const [key, bytes] of first) {
      expect(bytes.length, key).toBeGreaterThan(1000)
      expect(Buffer.compare(bytes, second.get(key)!), key).toBe(0)
    }
  })

  it('builds other bytes when only SOURCE_DATE_EPOCH changes: the control', async () => {
    const other = await build(OTHER, ['pdf', 'ifc'], ['flat'])
    expect(Buffer.compare(other.get('flat.pdf')!, first.get('flat.pdf')!)).not.toBe(0)
    expect(Buffer.compare(other.get('flat.ifc')!, first.get('flat.ifc')!)).not.toBe(0)
    // The IFC is stamped with the epoch's time: 1 January 2026, not 6 December 2025.
    expect(readFileSync(join(made.at(-1)!, 'flat.ifc'), 'utf8')).toContain('2026-01-01T00:00:00')
  }, 120_000)
})
