/**
 * WRT-110: `grid_start_homes`, typical homes started from their kind and size, one or several in a
 * call. Each is laid out by `starterRoomsText` (`packages/floorplan/src/rooms/starters.ts`), its
 * rooms text written beside its plan as `<plan>.rooms` and the plan written from it as
 * `grid_write_rooms` writes any rooms text, so the person changes a line and writes it again.
 */
import { compileRoomsText, GARAGE_PLACES, HOME_KINDS, STARTER_MOST, starterRoomsText, StarterRefused, type GaragePlace, type HomeKind, type HomeStarter } from '@ongrid/floorplan/rooms'
import { roomsFileOf } from '../drawing/fromDrawing'
import { RoomsRefused, writeRoomsIntoProject } from '../command/write'
import { PATH_MAX } from '../fs/projectFiles'
import { asRefusal, BOOLEAN, entrySchema, listSchema, NUMBER, objectSchema, projectOf, readEntry, STRING, ToolRefusal, type ArgSpecs, type GridTool } from './toolkit'

/** One home of the call: its plan file, then its kind and size. */
const HOME_ARGS: ArgSpecs = {
  plan: { type: 'string', required: true, maxLength: PATH_MAX, description: 'The plan file to write, inside the project folder, ending in .json. Its rooms text goes beside it as <plan>.rooms.', examples: ['townhouse-a.json'] },
  kind: { type: 'string', required: true, enum: [...HOME_KINDS], description: 'townhouse (joined at its sides, windows front and back), detached, bungalow (one storey) or flat (one storey, joined at its sides).', examples: ['townhouse'] },
  storeys: { type: 'number', minimum: 1, maximum: STARTER_MOST.storeys, description: 'Storeys, 1 to 3. Left out, two for a house (three for a townhouse whose bedrooms need them), one for a bungalow or a flat.', examples: [2] },
  width: { type: 'string', maxLength: 40, description: 'The frontage, outside face to outside face, as rooms text writes a length (20ft, 6.1, 6100mm). In feet, the home is written in feet and inches. Left out, a typical one for the kind, said in the answer.', examples: ['20ft', '6.1'] },
  beds: { type: 'number', minimum: 1, maximum: STARTER_MOST.beds, description: 'Bedrooms, 1 to 6.', examples: [2] },
  baths: { type: 'number', minimum: 1, maximum: STARTER_MOST.baths, description: 'Bathrooms in halves: 2.5 is two bathrooms and a WC. With two or more, the main bedroom has an en-suite.', examples: [2.5] },
  garage: { type: 'number', minimum: 0, maximum: STARTER_MOST.cars, description: 'Cars the garage holds: 0 (none, when left out), 1 or 2.', examples: [1] },
  garage_at: { type: 'string', enum: [...GARAGE_PLACES], description: 'Where the garage stands: front (the default) or rear.', examples: ['front'] },
  feet: { type: 'boolean', description: 'true for feet and inches, false for metres. Left out, as the width is written.', examples: [true] },
  name: { type: 'string', maxLength: 200, description: 'The plan\'s name. Left out, the home in a few words (2 bed 2.5 bath townhouse).', examples: ['House type A'] },
}

const HOME_DONE = objectSchema({
  plan: STRING,
  roomsFile: STRING,
  kind: STRING,
  storeys: NUMBER,
  rooms: NUMBER,
  width: NUMBER,
  depth: NUMBER,
  assumed: listSchema(STRING),
  written: BOOLEAN,
})

export const startHomesTool: GridTool = {
  name: 'grid_start_homes',
  title: 'Start typical homes from their kind and size',
  hint: 'write-file',
  description:
    'Use this when the person asks for a typical home by its kind and size ("a two-storey townhouse 20 ft wide, 2 bed 2.5 bath, a one-car garage at the front"), or for several such layouts at once (the house types of a brochure): one entry of homes each. '
    + 'Grid lays each out its one way (rooms west of a hall the whole depth, the stair and the bathrooms east of it, the front to the south, every room off the hall, windows front and back for a home joined at its sides), writes its rooms text beside the plan as <plan>.rooms and writes the plan from it, so the person changes a line and writes it again with grid_write_rooms roomsFile=<plan>.rooms. '
    + 'What is not asked is assumed and said in the answer; a frontage too narrow for what is asked is refused with the least it needs, and nothing of that home is written. '
    + 'Do not use to change a plan already written (grid_write_rooms), or for a layout from a brief (grid_write_rooms layout=tidy). A plan file already there is refused unless replace=true; dry_run=true answers with each rooms text and writes nothing. Lengths are metres unless written with their unit (20ft); the answer\'s width and depth are metres.',
  args: {
    homes: {
      type: 'object',
      required: true,
      description: `The homes to start, each with its plan file, kind and size. Up to ${STARTER_MOST.homes}.`,
      examples: [[{ plan: 'townhouse.json', kind: 'townhouse', storeys: 2, width: '20ft', beds: 2, baths: 2.5, garage: 1, garage_at: 'front' }, { plan: 'villa.json', kind: 'detached', beds: 4, baths: 3, garage: 2 }]],
      schema: { type: 'array', items: entrySchema(HOME_ARGS), minItems: 1, maxItems: STARTER_MOST.homes },
      read: (value) => {
        if (!Array.isArray(value) || value.length < 1 || value.length > STARTER_MOST.homes) throw new ToolRefusal(`homes takes a list of 1 to ${STARTER_MOST.homes} homes.`)
        return value.map((entry, n) => readEntry(`home ${n + 1} of homes`, HOME_ARGS, entry))
      },
    },
    replace: { type: 'boolean', description: 'true to write over plan files and rooms files already there. Refused naming them when left out.', examples: [true] },
    dry_run: { type: 'boolean', description: 'true to lay each home out and answer with its rooms text, writing nothing.', examples: [true] },
  },
  outputSchema: objectSchema({ homes: { ...listSchema(HOME_DONE), description: 'Each home started, in the order given: its plan and rooms files, kind, storeys, rooms, outside width and depth in metres, what was assumed and whether it was written.' }, texts: { type: ['array', 'null'], items: STRING, description: 'On a dry run, each home\'s rooms text, in the order given; null otherwise.' } }),
  run(args, context) {
    const project = projectOf(context)
    const homes = args['homes'] as readonly Record<string, unknown>[]
    const replace = args['replace'] === true
    const dryRun = args['dry_run'] === true
    const plans = homes.map((home) => home['plan'] as string)
    const twice = plans.find((plan, i) => plans.indexOf(plan) !== i)
    if (twice !== undefined) throw new ToolRefusal(`${twice} is named by two homes: give each home its own plan file.`)
    // Every home laid out first, so one refused writes none.
    const made = homes.map((home, n) => {
      const asked: HomeStarter = {
        kind: home['kind'] as HomeKind,
        ...(home['storeys'] === undefined ? {} : { storeys: home['storeys'] as number }),
        ...(home['width'] === undefined ? {} : { width: home['width'] as string }),
        ...(home['beds'] === undefined ? {} : { beds: home['beds'] as number }),
        ...(home['baths'] === undefined ? {} : { baths: home['baths'] as number }),
        ...(home['garage'] === undefined ? {} : { garage: home['garage'] as number }),
        ...(home['garage_at'] === undefined ? {} : { garageAt: home['garage_at'] as GaragePlace }),
        ...(home['feet'] === undefined ? {} : { feet: home['feet'] as boolean }),
        ...(home['name'] === undefined ? {} : { name: home['name'] as string }),
      }
      const plan = home['plan'] as string
      if (!plan.toLowerCase().endsWith('.json')) throw new ToolRefusal(`home ${n + 1} of homes: the plan to write must be a .json file, not ${plan}.`)
      try {
        const laid = starterRoomsText(asked)
        // Grid's own layout always writes; one that would not is refused before anything is written.
        const problem = compileRoomsText(laid.text).problems[0]
        if (problem !== undefined) throw new ToolRefusal(`home ${n + 1} of homes (${plan}) could not be laid out: ${problem.message} Nothing was written.`)
        return { plan, roomsFile: roomsFileOf(plan), asked, laid }
      } catch (error) {
        if (error instanceof StarterRefused) throw new ToolRefusal(`home ${n + 1} of homes (${plan}): ${error.message} Nothing was written.`, { cause: error })
        throw error
      }
    })
    try {
      if (!replace && !dryRun) {
        const there = made.flatMap((m) => [m.plan, m.roomsFile].filter((file) => project.exists(file)))
        if (there.length > 0) throw new ToolRefusal(`${there.join(', ')} ${there.length === 1 ? 'is' : 'are'} there already, and starting a home writes over ${there.length === 1 ? 'it' : 'them'}. Nothing was written. Name other files, or pass replace=true.`)
      }
      const lines: string[] = []
      const done = made.map((m) => {
        const l = m.laid
        const size = `${l.width.toFixed(2)} x ${l.depth.toFixed(2)} m`
        lines.push(`${m.plan}: a ${m.asked.kind} on ${l.storeys} ${l.storeys === 1 ? 'storey' : 'storeys'}, ${size} outside, ${l.rooms} rooms; its rooms text ${dryRun ? 'follows' : `is ${m.roomsFile}`}.`)
        for (const a of l.assumed) lines.push(`  Assumed: ${a}`)
        if (!dryRun) {
          project.writeFile(m.roomsFile, l.text)
          const wrote = writeRoomsIntoProject(project, l.text, m.plan, { replace: true, brief: false })
          lines.push(...wrote.lines.slice(0, 1).map((line) => `  ${line}`))
        }
        return { plan: m.plan, roomsFile: m.roomsFile, kind: m.asked.kind, storeys: l.storeys, rooms: l.rooms, width: l.width, depth: l.depth, assumed: [...l.assumed], written: !dryRun }
      })
      if (!dryRun) lines.push('Change a line of a home\'s rooms text and write it again with grid_write_rooms roomsFile=<plan>.rooms plan=<plan>.')
      const texts = dryRun ? made.map((m) => m.laid.text) : null
      return { text: [...lines, ...(texts ?? []).flatMap((text, i) => [`# ${made[i]!.roomsFile}`, text.trimEnd()])].join('\n'), data: { homes: done, texts } }
    } catch (error) {
      if (error instanceof RoomsRefused) throw new ToolRefusal(error.message, { cause: error })
      throw asRefusal(error)
    }
  },
}
