# Using Grid from code

Read this before writing a program that uses Grid: how to import it in Node, how to start its
tool server from Python or Node, which commands answer in JSON, what a failure looks like, and how
to get many answers quickly.

- [Two ways in](#two-ways-in)
- [Importing Grid in Node](#importing-grid-in-node)
- [The tool server over standard input and output](#the-tool-server-over-standard-input-and-output)
- [Python](#python)
- [Node](#node)
- [Protocol versions](#protocol-versions)
- [Commands that answer in JSON](#commands-that-answer-in-json)
- [Exit codes](#exit-codes)
- [What a failure looks like](#what-a-failure-looks-like)
- [Many calls quickly](#many-calls-quickly)
- [Licence](#licence)

## Two ways in

A program in TypeScript or JavaScript on Node imports Grid and calls it in memory
([importing Grid in Node](#importing-grid-in-node)). A program in any language runs Grid as a
process of its own, in one of two ways:

- **The tool server**: start `grid mcp` once, write requests to its standard input and read the
  answers from its standard output. It has every tool ([the tool server](tool-server.md)) and
  opens no network port. Use it for more than a few calls.
- **One command at a time**: run `grid <command> --json` and read what it prints
  ([commands](commands.md)). It suits a shell script or a build step.

Grid needs Node 22. It is on npm as `grid-aec`: `npm install grid-aec` installs the command and
the library, and `npx -y grid-aec mcp` starts the server without installing it. There is nothing
to install with `pip`: a Python program runs the command. Where the `grid` command is installed,
`grid mcp` starts the same server. From a copy of the repository, build it (`npm ci`, then
`npm run build`) and run the file it makes, `node packages/cli/dist/grid.mjs`.

## Importing Grid in Node

The library is the way in for an agent: one script that imports it does the work of many tool calls in one run, and the script is the record of what was done, so git shows a change. [The guide for agents](agent-guide.md) opens with a script of about twenty lines that builds a small house, writes `plan.json` and prints the check; copy it and change its rooms.

The package `grid-aec` is a library as well as the command. Importing it starts no process, reads
and writes no file, and runs nothing on import; each call takes a plan in memory and answers in
memory. Its types are in the package (`index.d.ts`) and need nothing else installed.

```ts
import { checkPlan, compileRooms, mergeRooms, planAreas, planToSvg } from 'grid-aec'

const written = compileRooms(`
room living "Living room" living 4.4 x 4.2
room kitchen "Kitchen" kitchen 4.4 x 3.0 north of living
door d-kitchen between living and kitchen, centred, 0.9 wide, opens into kitchen
`)
if (!written.ok) throw new Error(`${written.error.code}: ${written.error.message}`)

const check = checkPlan(written.file)            // grid_check's record: count, lines
const areas = planAreas(written.file)            // grid_areas's figures, per floor and room
const svg = planToSvg(written.file, { width: 800 })
const merged = mergeRooms(written.file, { room: 'living', with: 'kitchen', use: 'living' })
if (merged.ok) console.log(merged.said, merged.file) // keep merged.file: it is the plan now
```

- A plan is passed as its file holds it (the object `JSON.parse` gives), as Grid read it, or as
  the file's JSON text. Grid never changes the object it is given.
- A refusal is returned, never thrown: `{ ok: false, error }`, where `error` is the
  [error record](result-contract.md#the-error-record) the tool server gives. Anything else is
  `{ ok: true, ... }`. A fault inside Grid is thrown, as a bug.
- A change gives back `file`, the plan as its file would hold it, to keep and pass to the next
  call; `plan`, Grid's reading of it, every default filled in, frozen; and `said`, `guessed` and
  `couldNotKeep`, the lines `grid_<change>` answers with.
- `checkPlan` is never refused: a plan it cannot read gives a record with `read: false`.

| Function | What it does, as |
|---|---|
| `compileRooms(text)` | Writes [rooms text](rooms-first.md) as a new plan, as `grid_write_rooms` into an empty file |
| `readPlan(plan)` | Grid's reading of a plan and its drawing's problems, or why it cannot be read |
| `checkPlan(plan, options)` | The [result record](result-contract.md) of `grid_check` |
| `planAreas(plan, options)` | The areas of `grid_areas` |
| `ciPlan(plan, { brief, project })` | The set checked against itself, as `grid_ci` and [`grid ci`](ci.md): the brief and `project.firmStandards` given, never read; it builds no construction set, so the sheet checks are not run (`callTool('grid_ci', …)` runs them) |
| `lockCheck(before, after, ids)` | Every part of `after` outside the parts named held to its place and size in `before`, as `grid ci --lock` and `grid diff --lock` ([a lock](ci.md#a-lock-everything-else-kept-as-it-was)): `pass`, `fails`, `findings` and `text` |
| `planToSvg(plan, options)` | One floor drawn as SVG, as `grid_view` draws it |
| `wallTags(plan)` | A tag on every wall segment, `W01a`, as the floor plans print them ([setting out](construction-set.md#setting-out)) |
| `wallTakeoff(plan, { floor })` | The take-off by wall, as `grid_takeoff by=wall`: every wall segment by its tag, its faces, gross and net areas and the openings off it, with the totals |
| `settingOut(plan, options)` | E and N of the building's corners and every wall segment's ends from a corner of the plot, and each outside wall's distance to the boundary ([setting out](construction-set.md#setting-out)) |
| `revisionChanges(earlier, later)` | What changed between two versions of a plan, drawing by drawing, as the construction set's revision clouds mark it: boxes on each floor's plan, each elevation and each section, and the marks of the schedules' changed rows ([revisions](construction-set.md#revisions)) |
| `planViewer(plan, options)` | The plan as one HTML page to embed, as the [viewer below](#grids-viewer-in-your-own-page) |
| `planJsonSchema()` | The plan file's structure as a JSON Schema; also the file `grid-aec/plan.schema.json` |
| `mergeRooms`, `splitRoom`, `addRoom`, `renameRoom`, `moveRoomSide` | The room changes, as `grid_merge_rooms`, `grid_split_room`, `grid_add_room`, `grid_rename_room`, `grid_move_room_side` |
| `changeOpening`, `addOpening` | A door or window changed or added, as `grid_change_opening`, `grid_add_opening` |
| `placeItem` | A fixture or a piece of furniture put against a side or in a corner of a room, `gap` off the wall, as `grid_add_item` |
| `setFields`, `moveParts` | Any other field of parts set, parts moved, as `grid_set`, `grid_move` |

The functions above read no file of the plan's: a fit-out, whose base plan is a file, is refused,
and a trace image is neither followed nor drawn. The functions below take such files in `files`.

### Every tool as a function

Every tool that reads or changes a plan is a function too, and it is the tool itself: the library
runs the tool server's own call on a project folder held in memory, so its answer is the tool's
answer, word for word and field for field, and no file is read or written. The command that runs
the same tool (`grid areas --json`, `grid diff --json`) prints the same data, less
`gridVersion`.

```text
const doors = await findInPlan(plan, { kind: ['door'] })  // grid_find's arguments, less plan
if (doors.ok) console.log(doors.data.ids)                  // grid_find's structuredContent
const moved = await stretchPlan(plan, { side: 'east', by: 0.3 })
if (moved.ok) plan = moved.file                            // the plan after the change: keep it
```

- Each takes the plan, then the tool's arguments as the [tool server](tool-server.md) takes them,
  less `plan`, then `{ files }`: the files the call reads beside the plan, by path inside the
  folder (the brief as `plan.brief.json`, a fit-out's base plan, a DXF to compare with), text or
  bytes.
- Each answers `{ ok: true, text, data, file, written, images }` or `{ ok: false, error }`, and
  returns a promise. `data` is the tool's `structuredContent`, whole; `text` its answer in words;
  `file` the plan after a change, absent when the plan did not change; `written` every other file
  the call wrote, by path (an export, the change log, a marker), to pass back in `files` on a later
  call; `images` the pictures.
- A PNG, a 3D picture and the sheet need the optional canvas, as the command does.
- `callTool(name, plan, args, { files })` runs any tool by its name, the same way.

| Function | The tool it runs |
|---|---|
| `describePlan`, `planSchedule`, `planTakeoff`, `measurePlan`, `countPlan`, `findInPlan`, `planFields` | `grid_describe`, `grid_schedule`, `grid_takeoff`, `grid_measure`, `grid_count`, `grid_find`, `grid_fields` |
| `viewPlan`, `planLots`, `planStages`, `fitOnSite`, `diffDrawing`, `problemReport`, `planMarks` | `grid_view`, `grid_lots`, `grid_stages`, `grid_fit_on_site`, `grid_diff_drawing`, `grid_report_problem`, `grid_marks` |
| `exportPlan(plan, { format })` | `grid_export`: the file's `bytes` and `name`, the same bytes the tool writes; `exportFile` gives the tool's answer as it is |
| `drawPlan(plan, options)` | `grid_view`: the picture's `bytes`, SVG unless `format: 'png'`, `kind: 'plan'` unless named |
| `planSheet(plan, options)` | `grid_sheet`: the PDF's `bytes`; `sheetFile` gives the tool's answer as it is |
| `drawPart(plan, request)` | `grid_part`: one floor as a drawing part, its `svg` in mm and its `anchors`; `anchorsFileOf(name)` names the anchors file beside the SVG ([drawing parts](drawing-parts.md)) |
| `keyFigures(plan, { language })` | `grid_figures`: the plan's key figures in `figures`, each with its `value`, `unit`, printed `text`, `metric` value and the `words` it answers to ([key figures](areas.md#key-figures)) |
| `composeSetPdf(pages, options)` | `grid_compose`: your own SVG pages, each `{ name, svg }`, as one PDF's `bytes` in `pdf`, and in `parts` what is on each page ([composed sets](composed-sets.md)) |
| `diffPlans(earlier, later, options)` | `grid_diff`, the later plan against the earlier one kept as its start marker |
| `clientChanges(before, after, options)` | `grid_diff` with `client: true`: the client's `changes.pdf` of what changed between the two plans, as the file's `bytes` and `name` (CMD-148) |
| `comparePlans([a, b, ...], options)` | `grid_compare`: the first plan against each of the others |
| `planMap`, `copyPlan`, `startFitOut`, `markStart`, `markSeen`, `reviewNotes`, `writeBrief` | `grid_map`, `grid_copy_plan`, `grid_start_fit_out`, `grid_mark_start`, `grid_mark_seen`, `grid_review_notes`, `grid_write_brief`: what they write is in `written` |
| `writeRooms`, `setStages`, `writeWords`, `undoChange`, `restoreVersion` | `grid_write_rooms`, `grid_set_stages`, `grid_words`, `grid_undo`, `grid_restore` |
| `changeWall`, `changeType`, `mirrorPlan`, `respaceRow`, `stretchPlan`, `squareScan`, `placeFromLibrary`, `fillRoom`, `addExtension` | `grid_change_wall`, `grid_change_type`, `grid_mirror`, `grid_respace_row`, `grid_stretch`, `grid_square_scan`, `grid_place_item`, `grid_fill_room`, `grid_add_extension` |
| `setPhase`, `startWorks`, `rebuildWall`, `tidyPlan`, `renameId`, `setFacts`, `recordTaped`, `groupFlat`, `markSource`, `markAccessible` | `grid_set_phase`, `grid_start_works`, `grid_rebuild_wall`, `grid_tidy`, `grid_rename_id`, `grid_set_facts`, `grid_record_taped`, `grid_group_flat`, `grid_mark_source`, `grid_mark_accessible` |
| `setFinishes`, `setBuildUps`, `markZone`, `setDoorState`, `changeRooms`, `zoneLines` | `grid_set_finishes`, `grid_set_buildups`, `grid_mark_zone`, `grid_set_door_state`, `grid_change_rooms`, `grid_zone_lines` |
| `addStair`, `changeStair`, `setBuilding`, `writeBuilding`, `addStorey`, `removeBuilding`, `placeBuilding`, `shapeOutline`, `setLevels`, `linkParts` | `grid_add_stair`, `grid_change_stair`, `grid_set_building`, `grid_write_building`, `grid_add_storey`, `grid_remove_building`, `grid_place_building`, `grid_shape_outline`, `grid_set_levels`, `grid_link` |
| `moveItem`, `removeItem`, `furnishRooms`, `laySeats`, `placeBays`, `addRamp`, `placeModules` | `grid_move_item`, `grid_remove_item`, `grid_furnish_rooms`, `grid_lay_seats`, `grid_place_bays`, `grid_add_ramp`, `grid_place_modules` |
| `setSite`, `changeSite`, `setDatums`, `setLots`, `setPartyWall`, `changeNeighbour` | `grid_set_site`, `grid_change_site`, `grid_set_datums`, `grid_set_lots`, `grid_set_party_wall`, `grid_change_neighbour` |
| `setPlan`, `setColours`, `placeTrace`, `annotatePlan`, `drawFlow`, `saveView` | `grid_set_plan`, `grid_set_colours`, `grid_place_trace`, `grid_annotate`, `grid_draw_flow`, `grid_save_view` |
| `phaseFrom(options)`, `writeSizes`, `planSizes`, `startHomes`, `sweepRooms` | `grid_phase_from`, `grid_write_sizes`, `grid_sizes`, `grid_start_homes`, `grid_sweep_rooms`, which read no one plan: their files in `files`, the plans they write in `written` |

The functions of the first table answer in their own shapes, as they always have; the same tool's
function above gives its `structuredContent` (`callTool('grid_check', plan)` for `checkPlan`'s).
`grid_preview` moves a person's live preview, which the library has none of: `planViewer` is its
page. `grid_issue` tags a commit of the person's repository, which a folder in memory is not:
`callTool` runs it, and it is refused there.

### Grid's viewer in your own page

`planViewer(plan, { title, floor, look })` gives `{ ok: true, html }`: Grid's preview page written
whole for one plan (VEW-110). It holds every floor's drawing (the viewer's SVG, each part with its
`data-id`) and the 3D model, and loads nothing from anywhere: put it in an `iframe` (`srcdoc`, or
a file you serve). The person switches between 2D and 3D and between floors, pans and zooms the
drawing, turns, zooms, pans and walks through the model and cuts it at a floor, as in
[the preview](tool-server.md#the-preview-shared-with-the-person). A click on a part, on the
drawing or on the model, selects it by its plan id (shift-click adds), and the page posts the
selection to the page it is in:

```javascript
window.addEventListener('message', (event) => {
  if (event.data?.type !== 'grid-viewer/selection') return
  // [{ id: 'kitchen', kind: 'room', name: 'Kitchen', floor: 'ground' }, ...]
  console.log(event.data.selection)
})
```

The page draws the model with WebGL; in a browser without it the 3D button is hidden. It is a
picture of the plan as it was given: to show a changed plan, write the page again.

## The tool server over standard input and output

```bash
node /path/to/grid.mjs mcp --project /path/to/folder
```

- It speaks the Model Context Protocol (MCP): JSON-RPC 2.0, **one message on each line**, in UTF-8,
  with a newline after each. There are no `Content-Length` headers. A message never spans two
  lines, so do not send indented JSON. An MCP client library does all this for you; the two
  programs below show it with nothing but each language's standard library.
- It reads and writes files only inside the project folder. A tool's `plan` is a path in it.
- A request with an `id` gets one answer with the same `id`, and answers come in the order the
  requests were sent. A notification (no `id`) gets none. When a request carries a
  `progressToken`, a long call may send `notifications/progress` lines before its answer, so match
  answers by `id` and skip the other lines.
- A request line longer than 1 MiB is refused unread.
- Closing its standard input ends it, after the answers it still owes.
- Read its standard output while you write, and pass its standard error through or drain it, so
  neither pipe fills up and stops it.

A tool is called with `tools/call` and its `name` and `arguments`. The result holds `content`,
a list whose first block is the answer as text (pictures follow as `image` blocks, in base64), and
`structuredContent`, the same facts as data. Read the data, not the text: wording may improve,
while field names and codes are kept ([what may change](result-contract.md#what-may-change)).
`tools/list` names the tools with their arguments, and the tool `grid_help` gives one whole, with
the schema of its data.

An answer is kept to about 20 KB for an agent to read, and a larger one is shortened. A program
passes `whole: true` to get it whole ([the size of an answer](tool-server.md#the-size-of-an-answer-page-and-whole));
the preview's tools are the ones that do not take it. An answer about a plan carries its
`planRevision`. Pass it as `based_on` with a change, and the change is refused if the plan changed
in between ([changes that come at once](tool-server.md#changes-that-come-at-once-the-plans-revision-and-based_on)).

A report gives what the checks found and what they did not look at, never a verdict. A
program that shows a report to a person shows it as it is, without adding one.

## Python

Save it as `grid_client.py` and run it with the built file and an empty folder:
`python3 grid_client.py /path/to/grid.mjs /path/to/empty/folder`. It writes a plan from rooms text,
checks it, and shows a refusal.

```python
import json
import subprocess
import sys

grid_mjs, project = sys.argv[1], sys.argv[2]
server = subprocess.Popen(
    ["node", grid_mjs, "mcp", "--project", project],
    stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, encoding="utf-8",
)
last_id = 0


class GridRefused(Exception):
    """A tool refused the call. The message says why."""


def send(message):
    server.stdin.write(json.dumps({"jsonrpc": "2.0", **message}) + "\n")
    server.stdin.flush()


def request(method, params):
    global last_id
    last_id += 1
    send({"id": last_id, "method": method, "params": params})
    for line in server.stdout:
        answer = json.loads(line)
        if answer.get("id") != last_id:
            continue
        if "error" in answer:
            raise RuntimeError(f"{answer['error']['code']}: {answer['error']['message']}")
        return answer["result"]
    raise RuntimeError("Grid's tool server stopped before it answered")


def tool(name, **arguments):
    result = request("tools/call", {"name": name, "arguments": {**arguments, "whole": True}})
    if result.get("isError"):
        raise GridRefused(result["content"][0]["text"])
    return result["structuredContent"]


request("initialize", {
    "protocolVersion": "2025-06-18",
    "capabilities": {},
    "clientInfo": {"name": "my-program", "version": "1.0.0"},
})
send({"method": "notifications/initialized"})

ROOMS = """
room living "Living room" living 4.4 x 4.2
room kitchen "Kitchen" kitchen 4.4 x 3.0 north of living
door d-kitchen between living and kitchen, centred, 0.9 wide, opens into kitchen
door front in living south, centred, 0.9 wide, opens in
window w-living in living west, centred, 1.8 wide, sill 0.6, height 1.5
"""
tool("grid_write_rooms", rooms=ROOMS, plan="plan.json")
check = tool("grid_check", plan="plan.json")
print("to look at:", check["count"])
for line in check["lines"]:
    print(line["code"], "-", line["message"])
doors = tool("grid_find", plan="plan.json", kind=["door"])
print("doors:", ", ".join(doors["ids"]))
try:
    tool("grid_check", plan="missing.json")
except GridRefused as refusal:
    print("refused:", refusal)

server.stdin.close()
server.wait()
```

## Node

Save it as `grid-client.mjs` and run it the same way:
`node grid-client.mjs /path/to/grid.mjs /path/to/empty/folder`. It keeps each request until its
answer comes, so several may be sent without waiting.

```js
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'

const [gridMjs, project] = process.argv.slice(2)
const server = spawn(process.execPath, [gridMjs, 'mcp', '--project', project], {
  stdio: ['pipe', 'pipe', 'inherit'],
})
const waiting = new Map()
let lastId = 0

createInterface({ input: server.stdout }).on('line', (line) => {
  const answer = JSON.parse(line)
  const request = waiting.get(answer.id)
  if (!request) return
  waiting.delete(answer.id)
  if (answer.error) request.reject(new Error(`${answer.error.code}: ${answer.error.message}`))
  else request.resolve(answer.result)
})
server.on('close', () => {
  for (const { reject } of waiting.values()) reject(new Error("Grid's tool server stopped before it answered"))
})

const send = (message) => server.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`)
const request = (method, params) => new Promise((resolve, reject) => {
  const id = ++lastId
  waiting.set(id, { resolve, reject })
  send({ id, method, params })
})

class GridRefused extends Error {}
async function tool(name, args) {
  const result = await request('tools/call', { name, arguments: { ...args, whole: true } })
  if (result.isError) throw new GridRefused(result.content[0].text)
  return result.structuredContent
}

await request('initialize', {
  protocolVersion: '2025-06-18',
  capabilities: {},
  clientInfo: { name: 'my-program', version: '1.0.0' },
})
send({ method: 'notifications/initialized' })

const rooms = `
room living "Living room" living 4.4 x 4.2
room kitchen "Kitchen" kitchen 4.4 x 3.0 north of living
door d-kitchen between living and kitchen, centred, 0.9 wide, opens into kitchen
door front in living south, centred, 0.9 wide, opens in
window w-living in living west, centred, 1.8 wide, sill 0.6, height 1.5
`
await tool('grid_write_rooms', { rooms, plan: 'plan.json' })
const check = await tool('grid_check', { plan: 'plan.json' })
console.log('to look at:', check.count)
for (const line of check.lines) console.log(line.code, '-', line.message)
const doors = await tool('grid_find', { plan: 'plan.json', kind: ['door'] })
console.log('doors:', doors.ids.join(', '))
try {
  await tool('grid_check', { plan: 'missing.json' })
} catch (error) {
  if (!(error instanceof GridRefused)) throw error
  console.log('refused:', error.message)
}

server.stdin.end()
```

## Protocol versions

The server answers clients of both eras of MCP, and keeps nothing between requests: the plan file
is the only state.

| A client of | How it starts | What each request carries |
|---|---|---|
| `2024-11-05`, `2025-03-26`, `2025-06-18` | `initialize`, then the notification `notifications/initialized` | Nothing more |
| `2026-07-28` | No handshake; `server/discover` first | In `params._meta`: `io.modelcontextprotocol/protocolVersion` and `io.modelcontextprotocol/clientCapabilities` (an empty object is enough) |

- `initialize` asking for any other version is answered with `2025-06-18`; use that one, or stop.
- A request that names a version in `_meta` other than `2026-07-28` is refused with the error
  `-32022`, whose `data.supported` lists the versions taken that way.

## Commands that answer in JSON

These commands take `--json`: `ci`, `check`, `areas`, `schedule`, `takeoff`, `figures`, `part`, `diff`, `compose` and `issue`.

```bash
grid check plan.json --json
grid areas plan.json --json
```

- With `--json`, standard output holds one JSON document when the command did its work. Warnings,
  such as a part of the plan that was left out, go to standard error, so parse standard output
  alone.
- The reading commands (`areas`, `schedule` and `takeoff`) print their tool's `structuredContent`, never shortened
  ([the reading tools as commands](commands.md#the-reading-tools-as-commands-grid-areas-grid-schedule-and-grid-takeoff)).
  `grid diff --json` prints the data of
  `grid_diff` less the picture it draws only with `--picture`: each with the plan's
  `planRevision`, its figures written as the tool writes them, and no `gridVersion`.
- `grid check --json` holds the [result record](result-contract.md#the-record) in `result`:
  `result.count` and `result.lines`. The tool `grid_check` gives `count` and `lines` at the top of
  its data instead.
- `init`, `sheet`, `seats`, `preview` and `mcp` take no `--json`. The other work a command did
  is a tool with a function of the same answer: `describePlan`, `measurePlan`, `writeRooms`,
  `exportPlan` and the rest, above. For the plan's geometry as data, `grid_export` with `format` `json` or
  `geojson` writes a file ([the plan as data](plan-data.md)).
- `--help` after a command lists its options.

## Exit codes

| Code | What it means |
|---|---|
| `0` | The command did its work. A report with findings is still `0`. |
| `1` | The plan, a path or a change was refused, or a file could not be written; also a fault inside Grid. |
| `2` | The command line was refused: an unknown command or option, or a value it does not take. |
| `3` | `--fail-on` was given and the answer holds that condition. The answer was printed. |

To fail a build on what a report finds, give `--fail-on`: `grid check --fail-on problems`.

## What a failure looks like

Every refusal comes with one error record, `{ code, message, line, ids, fix, retryable }`, the
same from a command and from a tool call ([the error record](result-contract.md#the-error-record)).
Match on its `code` (`call/plan-not-read`, `call/arguments`, `rooms/syntax`, ...), never on the
words; `retryable` is `true` only when the same call sent again may succeed. A protocol fault is a
JSON-RPC `error.code` instead, below.

**A command** that refuses prints one line on standard error that starts `grid: ` and says why.
The line may be long. With `--json` it also prints the record on standard output, as
`{"error": {...}}`; without `--json` standard output stays empty. The exit code is `1` or `2`. A
fault inside Grid starts `grid: something went wrong inside Grid:`, is followed by more lines for a
bug report, and exits `1`.

```text
$ grid check missing.json --json
grid: There is no file missing.json.            (standard error)
{"error": {"code": "call/plan-not-read", ...}}  (standard output)
```

**A tool call** that is refused is an ordinary JSON-RPC result, not a JSON-RPC error: `isError` is
`true`, the reason is the text of the first block of `content`, in one line or several, and the
record is `structuredContent.error`. A change that is refused writes nothing. This covers a bad
argument, a plan that is not there or cannot be read, and a plan changed since `based_on`.

```json
{"jsonrpc":"2.0","id":2,"result":{"content":[{"type":"text","text":"There is no file missing.json."}],"structuredContent":{"error":{"code":"call/plan-not-read","message":"There is no file missing.json.","line":null,"ids":[],"fix":"Run grid_check on the plan file: it says what the format refuses, and where.","retryable":false},"gridVersion":"0.0.0"},"isError":true}}
```

**A request the protocol cannot take** is a JSON-RPC error, `{"error": {"code", "message"}}`:

| `error.code` | What was wrong |
|---|---|
| `-32700` | The line is not JSON. `id` is null. |
| `-32600` | Not a request Grid takes: not an object, an `id` too long or of the wrong type, or a line over 1 MiB |
| `-32601` | A method the server does not have |
| `-32602` | A tool the server does not have, or a `2026-07-28` request missing part of its `_meta` |
| `-32002` | A resource the server does not have |
| `-32022` | A protocol version the server does not speak |

**A fault in a plan** that can be read is not a failure: `grid_check` and `grid check` answer with
the lines of the [result record](result-contract.md), each with a stable `code` to match on.
A plan that cannot be read at all is refused, as above.

## Many calls quickly

- **Keep one server running** for as long as your program has work. A command starts Node, loads
  Grid and reads the plan every time; the server starts once and keeps the plans it last read
  ([later calls on the same plan](tool-server.md#later-calls-on-the-same-plan)). A change to the
  file, by anything, is read again.
- Start the built file with `node`, not through `npx`, which can take seconds to look for a newer
  package ([starting the server faster](tool-server.md#starting-the-server-faster)).
- One server works through one project folder. It answers in order, and a long call holds back the
  answers after it, so sending calls without waiting does not make them run side by side. To work
  on many plans side by side, start several servers.
- Where a tool takes a list (the `items` of `grid_place_item`, many rooms in
  `grid_furnish_rooms` or `grid_set_finishes`), one call is one change and one step to undo.
- On a large plan, ask for one `floor` where a tool takes it.

What one machine took, to give the order of size. These are not a promise: they were measured once,
on an Apple M3 Pro laptop with Node 22.18 that was busy with other work, on a flat of 5 rooms,
8 walls and 10 doors and windows, each figure a median. Measure your own plans.

| What was timed | Time |
|---|---|
| One command from start to exit (`check`, `find` or `areas`, with `--json`) | about 0.2 s |
| Starting the server, up to its answer to `initialize` | about 0.17 s, once |
| `grid_find` on a running server, plan unchanged | about 0.5 ms |
| `grid_areas` on a running server, plan unchanged | about 2 ms |
| `grid_check` on a running server, plan changed since the call before | 6 to 10 ms |
| `grid_check` again on an unchanged plan, whose answer the server keeps | under 1 ms |

## Licence

Grid is licensed under the Apache License, Version 2.0 (`Apache-2.0`). In short, you may use it,
commercially too, change it and pass it on. If you pass on Grid or part of it, include the licence,
keep its notices and those in `NOTICE`, and mark the files you changed. The licence gives no right
to its names or trademarks, and no warranty. This is a summary: `LICENSE` holds the terms, and
`NOTICE` names the software and fonts of others that Grid uses or ships, each under its own
licence. Among them, the optional package that draws PNG pictures holds a ready-built binary with
parts under other licences, four of them under MPL-2.0. Both files are in the package and the
repository.
