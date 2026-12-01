# CNT-75: a room named after a person when the person asks

## Outcome

A person who asks for a room to be named after someone ("Ana's room", "Dormitorio de Lucía") gets
it. An agent no longer refuses on the strength of a sentence in Grid's own tool text: the text now
says what the default is (name a room for what it is, and keep who sits where in the occupancy
file) and that the person decides. When the person asks, the agent writes the name, and tells them
once that every export and sheet carries it, so they can change their mind.

## Design

- `ROOM_NAMES_TRAVEL` (`packages/cli/src/guide/paragraphs.ts`) is the one sentence the server's
  instructions, the guide, the plugin's skill and the tools that write a plan, an export or a sheet
  all carry. Its "never put a person's name in a room's name or id" becomes "do not put a person's
  name in one on your own; when the person asks for a room to be named after someone, do it and say
  that every export and sheet will carry the name". The occupancy file stays the default place for
  who sits where.
- The gentle note on a name that may hold a person's name (`name.note.person`, English and the
  Spanish draft) says it is kept as written and, when the person asked for it, nothing needs to
  change. Its wording still starts as before, so existing tests hold.
- The pages that repeat the rule (`agent-guide.md`, `plan-file.md`, `rooms-first.md`,
  `tool-server.md`) say the same.
- No new field: a separate display label that pictures show and exports leave out would need a new
  convention in `types/floorplan.ts`, so it is left for whoever hands out that number. Drawing the
  occupancy file's names on a picture on request is likewise not part of this change.

## Done

- `roomNamesTravel.test.ts` holds the new sentence, in the instructions, the tools and the skill.
- `nameGuards.test.ts` still finds the note, and holds the wording that the person's request
  settles it.
- typecheck, lint, the cli tests of the folders touched, ownWords, contract and tolerances tests.
