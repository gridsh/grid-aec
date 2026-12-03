# WRT-98: squaring can turn a tilted scan onto the page

## Outcome

A plan read off a photo or a scan is often a little tilted on the page. `grid_square_scan` squared
its walls but left the whole plan on its own main directions, 2.9 degrees off the page. Now the
agent can ask for `to_page` (walls along x and y) or `to_angle` (a given angle, degrees
counter-clockwise from the page's x axis, taken to a quarter turn), and the answer says which it
did and how far the plan turned. With neither the tool does what it did before, and its
description says so.

## Design

- `packages/cli/src/edit/square.ts`: `SquareRequest` gains `toPage` and `toAngle`. The walls are
  still found by the plan's own main directions (so a plan well off the page is still squared);
  the squared walls then turn by the fold of target minus main direction, about the mean of their
  middles, so the plan turns as one piece and corners still meet where the new lines cross. An end
  is judged against where it stands once turned, and an opening keeps its distance along its wall.
  A wall further off than `squareWithin` is left and named, as before. No new tolerance.
- `packages/cli/src/mcp/editTools.ts`: the arguments `to_page` and `to_angle` (not both) and the
  tool's description. Registration is unchanged.
- `docs/tool-server.md`: the tool's row says it.

## Done

- `packages/cli/src/edit/__tests__/squareToPage.test.ts`: a room tilted 2.9 degrees stays off the
  page by default, lies on the page with `to_page`, lies on a given angle with `to_angle`, keeps
  its size and closes, and both arguments together are refused.
- The scan tests, ownWords, tolerances and contract tests, typecheck, lint, build and the
  scoreboard pass.
