# Grid

[![npm downloads](https://img.shields.io/npm/dt/grid-aec?label=npm%20downloads)](https://www.npmjs.com/package/grid-aec)

Grid (grid-aec): floor plans for AI agents

Grid is a floor-plan toolkit built for AI agents. Describe a home or a building to your agent
and it draws, measures, checks and changes the plan with Grid. Anyone can use it: homeowners,
architects, builders, students.

One structured plan file (walls, rooms and openings) is the source of truth. It is stored in
metres and shown in each person's own units: metres, centimetres, millimetres, or feet and
inches. A geometry core reads it, validates it, draws it in 2D and 3D, and feeds the exporters.

## Quick start

Grid is on npm as `grid-aec` and needs Node 22. Install it, then write a first plan.

1. `npm install -g grid-aec` installs the `grid` command. From a copy of this repository instead: `npm ci && npm run build`, then `alias grid="node $PWD/packages/cli/dist/grid.mjs"`.
2. `grid init my-home && cd my-home` makes a project folder with a starter `plan.json` of two rooms.
3. Give an agent the same as tools with `claude mcp add grid -- npx -y grid-aec mcp` (the other agents are in [Installing Grid in an agent](#installing-grid-in-an-agent)); it reads [the guide for agents](docs/agent-guide.md) first. Writing, changing, drawing and exporting a plan are its tools, and functions in code (`compileRooms`, `drawPlan`, `exportPlan`: [Using Grid from code](docs/from-code.md)).
4. Write the rooms below as rooms text: each room with its use and inside size, the doors and windows by the rooms they join. The agent's `grid_write_rooms` (or `compileRooms` in code) works out the walls into `plan.json`.
5. The shell keeps what a person runs and a build checks: `grid check` checks the plan, `grid areas`, `grid schedule` and `grid takeoff` measure it, `grid diff` says what changed, `grid sheet` makes the PDF and `grid ci` checks the whole set.

```rooms
room living  "Living room" living  4.0 x 3.5 at 0,0
room kitchen "Kitchen"     kitchen 2.5 x 3.5 east of living
door front in living south, centred, 0.9 wide, opens in
opening pass between living and kitchen, centred, 0.9 wide
window w-kitchen in kitchen east, centred, 1.2 wide
```

Write a plan rooms first, the main way to write one: name the rooms with their inside sizes and neighbours, and the doors and windows by the rooms they join, and grid_write_rooms works out the walls.

A room's size is to the inside faces of its walls, unless its line says centre or outside. A stair is a room used as stair on every floor it joins, in the same place (through <top floor> writes it once); a lift is a room used as lift. A room's use is one of Grid's words: an office is office, a toilet or a WC is toilet, and the room's name keeps the person's own word. Where one open space has parts, such as a kitchen open to a living room, the line between them is a dividing line with no thickness: open on the room line, or a virtual wall. An L-shaped room is one room, written with polygon and its inside corners.

## Status

Grid 0.1.1 is released: the package [`grid-aec`](https://www.npmjs.com/package/grid-aec) on npm,
listed in the official MCP Registry as `io.github.gridsh/grid-aec`, and the
[GitHub release](https://github.com/gridsh/grid-aec/releases/tag/v0.1.1) with the
bundle for Claude's desktop app on a Mac with Apple silicon. [CHANGELOG.md](CHANGELOG.md) says
what each release changed.

## Layout

| Path | Package | Contents |
|---|---|---|
| `packages/floorplan` | `@ongrid/floorplan` | Plan schema, geometry, validation, plan checks and exporters |
| `packages/rules` | `@ongrid/rules` | Checks that apply figures from building codes, with each figure's source |
| `packages/viewer` | `@ongrid/viewer` | 2D and 3D views of a plan, `planToSvg` (a picture of a plan as an SVG file) and `planStill` (a still of the 3D model as pixels), with no browser |
| `packages/cli` | `grid-aec` | The `grid` command (`grid-aec` does the same): `init`, `ci`, `check`, `areas`, `schedule`, `takeoff`, `diff`, `sheet`, `compose`, `part`, `seats`, `preview` (the preview page in a browser) and `mcp` (the tool server an agent uses). Everything else is a library function and a tool. Also `drawPlan` (a plan as SVG or PNG) and `drawStill` (the 3D model as PNG) |

## Development

Grid needs Node 22 and npm.

```bash
npm install
npm run build
npm run typecheck
npm run lint
npm test
```

## Running Grid from a copy of the repository

```bash
npm ci
npm run build
npx --no grid check packages/cli/fixtures/two-bed-flat.json
```

`npx --no grid-aec` runs the same command, and so does `node packages/cli/dist/grid.mjs`. Keep
the `--no`: without it, npx fetches a package of the same name from the registry when the
local one is missing.

Every command, with its options, is in [docs/commands.md](docs/commands.md), which also says where each command that left the command line went.

## Installing Grid in an agent

Grid is on npm as [`grid-aec`](https://www.npmjs.com/package/grid-aec). One line starts its tool
server for any agent that runs tools on the person's computer, and the lines below are the ones
to type. They all come from one file, `packages/cli/src/distribution/listing.ts`, and a test fails
when this list no longer matches it.

Every way below starts Grid's tool server with `npx -y grid-aec mcp`.

- Claude Code: `claude mcp add grid -- npx -y grid-aec mcp`
- Codex: `codex mcp add grid -- npx -y grid-aec mcp`
- VS Code: `code --add-mcp '{"name":"grid","type":"stdio","command":"npx","args":["-y","grid-aec","mcp"]}'`
- Copilot CLI: `copilot mcp add grid -- npx -y grid-aec mcp`
- Cursor: [Add to Cursor](cursor://anysphere.cursor-deeplink/mcp/install?name=grid&config=eyJjb21tYW5kIjoibnB4IiwiYXJncyI6WyIteSIsImdyaWQtYWVjIiwibWNwIl19)
- Claude Code, as a plugin with a skill: `/plugin marketplace add gridsh/grid-aec`, then `/plugin install grid@grid`
- Codex, as a plugin with a skill: `codex plugin marketplace add gridsh/grid-aec`
- Claude's desktop app: open the `.mcpb` file for your computer and pick the project folder.

The plugin lines name this repository: its top holds the marketplaces for Claude Code
(`.claude-plugin/`), Codex (`.agents/plugins/`) and Cursor (`.cursor-plugin/`), and the plugin
they list, `plugins/grid/`. The plugin starts the same tool server and carries Grid's skill, which
tells an agent when to reach for Grid and how to start, and four skills a firm can copy and make
its own: its standards, a room programme, a table of options and dimensioning. `server.json` is
the MCP Registry's entry. `npm run listing --workspace grid-aec` writes these files from the
listing, and the release step raises their version.

To try a change before it is published, pack everything from a copy of the repository, and
install from the tarball:

```bash
npm run build
npm run pack:local --workspace grid-aec
npx -y --package=./packages/cli/dist/release/grid-aec-<version>.tgz grid-aec mcp
```

`pack:local` publishes nothing. It writes into `packages/cli/dist/release/` the npm package as
a tarball (the bundled command and nothing else; the canvas that draws PNGs is an optional
package), the registry's `server.json`, the plugin with a marketplace folder that lists it,
`install.md` with the lines above, and a `.mcpb` bundle for Claude's desktop app that carries the
canvas for the computer it was packed on.

## Documentation

Each page answers one kind of question, so read only the one you need.

| To… | Read |
|---|---|
| Write a first plan as an agent: one script that imports `grid-aec`, then rooms text and the answers to what agents ask (a stair, the use words, inside or outside, dividing lines, L-shaped rooms) | [docs/agent-guide.md](docs/agent-guide.md) |
| Give a room its use: every use Grid knows, the other words read as it and the words of other languages | [docs/room-uses.md](docs/room-uses.md) |
| Know the plan file's conventions, each with a drawing: wall thickness, where an opening sits, room boundaries, coordinates and floors | [docs/conventions.md](docs/conventions.md) |
| Start from a realistic plan: a flat, a two-storey house and an open-plan home, as rooms text and as plan files | [docs/samples/](docs/samples/) |
| Write a plan: name the rooms, doors and windows, and let Grid work out the walls | [docs/rooms-first.md](docs/rooms-first.md) |
| Start from a task: a flat for a property listing, a house over three floors, a shop with zones, a plot with a building on it | [docs/recipes.md](docs/recipes.md) |
| Run a command: `init`, `ci`, `check`, `areas`, `schedule`, `takeoff`, `diff`, `sheet`, `compose`, `part`, `seats`, `preview`, `mcp`; options, exit codes, the project folder, and where the commands that left went | [docs/commands.md](docs/commands.md) |
| Call Grid as an agent: the `grid_…` tools, asking across the parts by their facts, measuring from faces, protocol versions | [docs/tool-server.md](docs/tool-server.md) |
| Use Grid from a program: importing it in Node, the tool server from Python or Node, the commands that answer in JSON, exit codes, what a failure looks like, many calls quickly and the licence | [docs/from-code.md](docs/from-code.md) |
| Know what a plan file may hold and what each drawing check's code means: floors, steps, overlapping rooms, holes, fixtures, facts of your own and room numbers, wall faults, inside and outside walls, and where people's names go instead | [docs/plan-file.md](docs/plan-file.md) |
| Keep what the person asked for beside the plan, and read each line met or missed after a change | [docs/brief.md](docs/brief.md) |
| Hold one design in several sizes: one text with its figures, the types every size shares, one take-off table across the sizes | [docs/sizes.md](docs/sizes.md) |
| Set a firm's own standards, such as corridors at least 1.5 m, against its plans, apart from the code figures; the skills a firm can own | [docs/firm-standards.md](docs/firm-standards.md) |
| Place a fixture, furniture or a typical room by name; keep an office's own library; add a kind of thing | [docs/library.md](docs/library.md) |
| Know what an area figure means: net, gross internal and gross external, and which comes first where; the room schedule and the door and window schedule | [docs/areas.md](docs/areas.md) |
| Make the construction set: numbered sheets, ISO and US templates, settings in the plan | [docs/construction-set.md](docs/construction-set.md) |
| Draw one floor as a part of a page you compose: an SVG in mm with no frame or title, its layers and anchors | [docs/drawing-parts.md](docs/drawing-parts.md) |
| Make one PDF of your own SVG pages, with what is on each page | [docs/composed-sets.md](docs/composed-sets.md) |
| Open a GLB or OBJ in a game engine, a renderer or a headset: its axes, units, node and object names, materials, normals and UVs, and leaving the roofs out | [docs/3d-files.md](docs/3d-files.md) |
| Read the plan's geometry as data (GeoJSON or JSON): rooms, doors and walls as coordinates in one frame, clear widths, swing areas, glass, door states and keep-out zones | [docs/plan-data.md](docs/plan-data.md) |
| Check the whole set against itself before a commit or a handover, and the git hook that runs it | [docs/ci.md](docs/ci.md) |
| Keep a project in git: version, design option, merge, review, issue, blame and undo in git's words; what a commit holds; Grid's history between commits | [docs/git.md](docs/git.md) |
| Know the figure behind a check, and when Grid asks whether a size is meant | [docs/tolerances.md](docs/tolerances.md) |
| Read what `grid check` and `grid_check` return: the record and every message code | [docs/result-contract.md](docs/result-contract.md) |
| Add or change a sentence Grid writes, or add a language: the message files, `--lang`, room uses by language | [docs/languages.md](docs/languages.md) |
| Change Grid itself | [AGENTS.md](AGENTS.md) |
| Find where a part of Grid's code lives before changing it: each module, what it holds and the test that holds it | [docs/architecture.md](docs/architecture.md) |

## Licence

Grid is licensed under the [Apache License 2.0](LICENSE) (`Apache-2.0`). See also
[NOTICE](NOTICE). To suggest a change, see [CONTRIBUTING.md](CONTRIBUTING.md).
