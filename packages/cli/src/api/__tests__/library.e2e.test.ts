/**
 * CMD-73: the built library as a program uses it. In an empty folder whose `node_modules/ongrid`
 * is this package, `import('grid-aec')` gives the functions and runs no command, and a TypeScript
 * file that calls them type-checks against `dist/index.d.ts` with nothing else installed, while
 * one that reads a field the plan does not have is refused. Run after `npm run build`.
 */
import { spawnSync } from 'child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const cli = resolve(__dirname, '../../..')
const tsc = resolve(cli, '../../node_modules/typescript/bin/tsc')
let folder: string

beforeAll(() => {
  if (!existsSync(join(cli, 'dist', 'index.mjs')) || !existsSync(join(cli, 'dist', 'index.d.ts'))) throw new Error('Build first: npm run build')
  folder = mkdtempSync(join(tmpdir(), 'grid-library-'))
  mkdirSync(join(folder, 'node_modules'))
  symlinkSync(cli, join(folder, 'node_modules', 'grid-aec'), 'dir')
  writeFileSync(join(folder, 'package.json'), '{ "type": "module", "private": true }\n')
  writeFileSync(join(folder, 'tsconfig.json'), `${JSON.stringify({ compilerOptions: { strict: true, noEmit: true, target: 'es2022', module: 'nodenext', moduleResolution: 'nodenext', types: [], skipLibCheck: false } })}\n`)
})

afterAll(() => {
  if (folder) rmSync(folder, { recursive: true, force: true })
})

function typeCheck(source: string): { status: number | null; out: string } {
  writeFileSync(join(folder, 'use.ts'), source)
  const result = spawnSync(process.execPath, [tsc, '-p', '.'], { cwd: folder, encoding: 'utf8', timeout: 120_000 })
  return { status: result.status, out: `${result.stdout}${result.stderr}` }
}

/** Every function the library exports, by name. */
const LIBRARY_FUNCTIONS = [
  'addExtension', 'addOpening', 'addRamp', 'addRoom', 'addStair', 'addStorey', 'anchorsFileOf', 'annotatePlan', 'callTool', 'changeNeighbour', 'changeOpening', 'changeRooms', 'changeSite', 'changeStair', 'changeType', 'changeWall', 'checkPlan', 'ciPlan', 'clientChanges', 'comparePlans', 'compileRooms', 'composeSetPdf', 'copyPlan',
  'countPlan', 'describePlan', 'diffDrawing', 'diffPlans', 'drawFlow', 'drawPart', 'drawPlan', 'exportFile', 'exportPlan', 'fillRoom', 'findInPlan', 'fitOnSite', 'furnishRooms', 'groupFlat', 'keyFigures', 'laySeats', 'linkParts', 'lockCheck', 'markAccessible', 'markSeen', 'markSource', 'markStart', 'markZone',
  'measurePlan', 'mergeRooms', 'mirrorPlan', 'moveItem', 'moveParts', 'moveRoomSide', 'phaseFrom', 'placeBays', 'placeBuilding', 'placeFromLibrary', 'placeItem', 'placeModules', 'placeTrace', 'planAreas', 'planFields', 'planJsonSchema', 'planLots', 'planMap', 'planMarks', 'planSchedule',
  'planSheet', 'planSizes', 'planStages', 'planTakeoff', 'planToSvg', 'planViewer', 'problemReport', 'readPlan', 'rebuildWall', 'recordTaped', 'removeBuilding', 'removeItem', 'renameId', 'renameRoom', 'respaceRow', 'restoreVersion', 'reviewNotes', 'revisionChanges', 'saveView',
  'setBuildUps', 'setBuilding', 'setColours', 'setDatums', 'setDoorState', 'setFacts', 'setFields', 'setFinishes', 'setLevels', 'setLots', 'setPartyWall', 'setPhase', 'setPlan', 'setSite', 'setStages', 'settingOut', 'shapeOutline', 'sheetFile', 'splitRoom', 'squareScan',
  'startFitOut', 'startHomes', 'startWorks', 'stretchPlan', 'sweepRooms', 'tidyPlan', 'undoChange', 'viewPlan', 'wallTags', 'wallTakeoff', 'writeBrief', 'writeBuilding', 'writeRooms', 'writeSizes', 'writeWords', 'zoneLines',
]

const USE = `import { checkPlan, compileRooms, mergeRooms, planAreas, type FloorPlan, type GridResult } from 'grid-aec'
const written = compileRooms('room living "Living room" living 4.4 x 4.2')
if (written.ok) {
  const plan: FloorPlan = written.plan
  const thickness: number = plan.walls[0]!.thickness
  const check: GridResult = checkPlan(written.file)
  const areas = planAreas(written.file)
  const net: number | null = areas.ok ? areas.areas.floors[0]!.rooms[0]!.net : null
  const merged = mergeRooms(written.file, { room: 'living', with: 'kitchen', use: 'living' })
  if (!merged.ok) console.log(merged.error.code, merged.error.retryable, thickness, check.count, net)
}
`

describe('the built library', () => {
  it('imports in Node, runs no command, and answers in memory', () => {
    const program = [
      "import * as grid from 'grid-aec'",
      "const written = grid.compileRooms('room living \"Living room\" living 4.4 x 4.2')",
      "const svg = grid.planToSvg(written.file)",
      "console.log(JSON.stringify({ names: Object.keys(grid).sort(), ok: written.ok, rooms: written.plan.rooms.length, svg: svg.ok && svg.svg.startsWith('<svg') }))",
    ].join('\n')
    const result = spawnSync(process.execPath, ['--input-type=module', '--eval', program], { cwd: folder, encoding: 'utf8', timeout: 60_000 })
    expect(result.stderr).toBe('')
    expect(result.status).toBe(0)
    // One line, the program's own: the command's help or answer would be more.
    const lines = result.stdout.trim().split('\n')
    expect(lines).toHaveLength(1)
    const said = JSON.parse(lines[0]!) as { names: string[]; ok: boolean; rooms: number; svg: boolean }
    // CMD-147: every tool that reads or changes a plan has its function too.
    expect(said.names).toEqual(LIBRARY_FUNCTIONS)
    expect(said).toMatchObject({ ok: true, rooms: 1, svg: true })
  }, 60_000)

  it('runs a tool in memory from the built file, its tool server loaded on the first call', () => {
    const program = [
      "import { compileRooms, describePlan, setPlan } from 'grid-aec'",
      "const written = compileRooms('room living \"Living room\" living 4.4 x 4.2')",
      "const described = await describePlan(written.file, { length: 'line' })",
      "const named = await setPlan(written.file, { name: 'Studio' })",
      "console.log(JSON.stringify({ line: described.ok && described.text, name: named.ok && named.file.name }))",
    ].join('\n')
    const result = spawnSync(process.execPath, ['--input-type=module', '--eval', program], { cwd: folder, encoding: 'utf8', timeout: 60_000 })
    expect(result.stderr).toBe('')
    expect(result.status).toBe(0)
    const said = JSON.parse(result.stdout.trim()) as { line: string; name: string }
    expect(said.line).toMatch(/^PLAN 1 floor, 1 room, 18\.48 m2 inside/)
    expect(said.name).toBe('Studio')
  }, 60_000)

  it('is typed by its own .d.ts, with nothing else installed', () => {
    const good = typeCheck(USE)
    expect(good.out).toBe('')
    expect(good.status).toBe(0)
  }, 120_000)

  it('refuses at type-check a field the plan does not have and a request that is wrong', () => {
    const bad = typeCheck(`${USE}
if (written.ok) {
  console.log(written.plan.walls[0]!.thicknes)
  mergeRooms(written.file, { room: 'living' })
}
`)
    expect(bad.status).not.toBe(0)
    expect(bad.out).toMatch(/thicknes/)
    expect(bad.out).toMatch(/'with'/)
  }, 120_000)

  it('runs the page on using Grid from code as written, and the page lists every function', () => {
    const page = readFileSync(resolve(cli, '../../docs/from-code.md'), 'utf8')
    const blocks = [...page.matchAll(/```ts\n(.*?)```/gs)].map((match) => match[1]!)
    expect(blocks).toHaveLength(1)
    const checked = typeCheck(blocks[0]!)
    expect(checked.out).toBe('')
    expect(checked.status).toBe(0)
    // The example holds no type of its own, so it runs as JavaScript too.
    writeFileSync(join(folder, 'example.mjs'), blocks[0]!)
    const run = spawnSync(process.execPath, ['example.mjs'], { cwd: folder, encoding: 'utf8', timeout: 60_000 })
    expect(run.stderr).toBe('')
    expect(run.status).toBe(0)
    const start = page.indexOf('\n## Importing Grid in Node\n')
    const section = page.slice(start, page.indexOf('\n## ', start + 4))
    for (const name of LIBRARY_FUNCTIONS) expect(section, name).toContain(`\`${name}`)
  }, 120_000)
})
