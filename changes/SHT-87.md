# 2026-12-12: the construction set prints no interior elevations unless asked, no elevation caption or section headroom lines, and no viewport is dropped for its scale (SHT-87)

## For people

- A construction set with no `sheets.list` no longer prints the interior elevations of every
  kitchen, bathroom, toilet and utility room, and its plans no longer carry their marks: name
  `interior-elevations` in the list to have both, as before.
- The set's elevations print without the sentence naming their side, and its sections without
  the headroom lines under a sloped roof. The title and scale under each drawing stay.
- A drawing of your own (a viewport) too large for the paper at its scale now prints at the next
  usual scale that fits, and the set's notes say which scale and why. Only one that fits at none
  is left out, and the notes say so.

## For agents

- No new code in the record. `grid_sheet` and `grid sheet` answer with the notes
  `Viewport "<title>" does not fit <paper> at <scale>, so it is printed at <scale>.`, and for a
  viewport that fits at no usual scale the `not printed` note now reads `... or at any usual
  scale after it ... give it a smaller frame.`
