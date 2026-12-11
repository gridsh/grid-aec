import { spawn } from 'child_process'
import { existsSync, readFileSync } from 'fs'
import { join, resolve } from 'path'
import { beforeAll, describe, expect, it } from 'vitest'
import { bench } from '../../mcp/__tests__/replay/harness'

/**
 * QAR-24: the same plan gives the same files, byte for byte. Each sample plan's construction set
 * (`grid sheet --set construction`, by the built command in a process of its own), its DXF and
 * IFC (`grid_export`) and its SVG (`grid_view`) are built twice, with `SOURCE_DATE_EPOCH`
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

/** Runs the built command in a process of its own, with `SOURCE_DATE_EPOCH` set, once it exits 0. */
function grid(dir: string, epoch: string, args: readonly string[]): Promise<void> {
  return new Promise((done, fail) => {
    const child = spawn(process.execPath, [bundle, ...args], { cwd: dir, env: { ...process.env, SOURCE_DATE_EPOCH: epoch } })
    const err: Buffer[] = []
    child.stdout.on('data', () => undefined)
    child.stderr.on('data', (chunk: Buffer) => err.push(chunk))
    child.on('error', fail)
    child.on('close', (status) => (status === 0 ? done() : fail(new Error(`grid ${args.join(' ')} exited ${status}: ${Buffer.concat(err).toString('utf8')}`))))
  })
}

/** Each sample's files of the kinds asked, built in a fresh project with `SOURCE_DATE_EPOCH` set to the epoch. */
async function build(epoch: string, kinds: readonly Kind[] = KINDS, samples: readonly string[] = SAMPLES): Promise<Map<string, Buffer>> {
  const plans = Object.fromEntries(samples.map((sample) => [`${sample}.json`, JSON.parse(readFileSync(join(root, 'docs', 'samples', `${sample}.json`), 'utf8')) as unknown]))
  const b = bench(plans)
  const files = new Map<string, Buffer>()
  const before = process.env['SOURCE_DATE_EPOCH']
  process.env['SOURCE_DATE_EPOCH'] = epoch
  try {
    for (const sample of samples) {
      for (const kind of kinds) {
        const out = `${sample}.${kind}`
        if (kind === 'pdf') await grid(b.folder, epoch, ['sheet', `${sample}.json`, '--set', 'construction', '--out', out])
        else {
          const reply = kind === 'svg'
            ? await b.call('grid_view', { plan: `${sample}.json`, kind: 'plan', format: 'svg', out })
            : await b.call('grid_export', { plan: `${sample}.json`, format: kind, out })
          expect(reply.isError, reply.text).toBe(false)
        }
        files.set(out, readFileSync(join(b.folder, kind === 'svg' ? 'exports' : '', out)))
      }
    }
  } finally {
    if (before === undefined) delete process.env['SOURCE_DATE_EPOCH']
    else process.env['SOURCE_DATE_EPOCH'] = before
    b.close()
  }
  return files
}

describe('the same plan gives the same bytes (QAR-24)', () => {
  let first: Map<string, Buffer>
  let second: Map<string, Buffer>
  beforeAll(async () => {
    if (!existsSync(bundle)) throw new Error('dist/grid.mjs is missing: run npm run build first (npm test does it)')
    first = await build(EPOCH)
    second = await build(EPOCH)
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
    expect(other.get('flat.ifc')!.toString('utf8')).toContain('2026-01-01T00:00:00')
  }, 120_000)
})
