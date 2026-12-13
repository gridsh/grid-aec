/**
 * `grid sheet <plan>`: the construction set, every sheet numbered in one vector PDF (SHT-66).
 * `grid sheet <plan> --layout client|check`: the plan as an A3 PDF for people (VEW-7), or
 * `--layout drawing` (`--scale 1:100 --paper A4`): every floor, or one, at a true scale as a PDF,
 * an SVG and a PNG (SHT-6, SHT-20). The work is in `src/sheet/`; this file holds the options.
 */
import { LANG_OPTION } from './language'
import { PROJECT_OPTION, type OptionSpecs } from './options'
import { LABELS_HELP } from './labelsArg'

export const SHEET_OPTIONS: OptionSpecs = {
  '--detail': { takesValue: false, help: 'After the file written, list what is on each page, one line each.' },
  '--set': { takesValue: true, help: 'construction: the construction set, the default when no --layout is given. A cover with the drawing index, a plan of each floor, the elevations, the sections and the door, window and room schedules, each sheet numbered under one title block, black on white, true to scale, in one PDF. Its template (iso or us), paper, scales, status, drawn by and checked by come from the plan\'s sheets, then <plan>.sheet.json, then firm-standards.json.' },
  '--layout': { takesValue: true, help: 'Left out: the construction set, every sheet numbered in one PDF (SHT-66). client (a presentation, with the words of <plan>.sheet.json), check (a working set with findings), access, for the access measurements (drawn on each floor, then their tables against your own figures from the brief), works, for the building work of a plan with phases (each floor existing, demolition and proposed, the elevations before and after, the quantities and schedules of the work) or drawing (one floor at a true scale; --scale or --paper alone means it).' },
  '--sheet': { takesValue: true, help: 'Client and drawing: the words, as a sheet.json file inside the project (a drawing takes its name). <plan>.sheet.json beside the plan when left out.' },
  '--scale': { takesValue: true, help: 'Drawing: 1:N, such as 1:50, 1:100 or 1:200, or an imperial scale, such as 1/4"=1\'-0" (1:48) or 1"=20\' (1:240). The largest of 1:100, 1:200 and 1:500 the floor fits when left out; for a plan in feet and inches, of 1/4", 1/8" and 1/16" to the foot and 1"=40\'.' },
  '--paper': { takesValue: true, help: 'Drawing: A4, A3, A2, A1 or A0, or Letter, Legal, Tabloid, ARCH A to ARCH E and ANSI A to ANSI E (ARCH-D or archd as well), turned the way the floor fits. The smallest that fits when left out: of A4 to A0, or for a plan in feet and inches of Letter, Tabloid and ARCH C to ARCH E.' },
  '--floor': { takesValue: true, help: 'Drawing: the floor to draw (a floor id from the plan): one page with the floor as large as the paper allows, your words for it from the sheet file and its key on the same page. Every floor, one page each at one scale and paper, when left out.' },
  '--split': { takesValue: false, help: 'Drawing: a floor too large for the paper at the scale is cut over pages at that scale, each part with a dashed line where the next continues. A0 when no --paper is given.' },
  '--view': { takesValue: true, help: 'Drawing: a floor view saved beside the plan (grid_save_view with floor), by name: its floor, with only its annotations, turned as it was saved. Not with --floor.' },
  '--room-sizes': { takesValue: true, help: "Drawing: on or off, each room's width and depth along its walls. on when left out." },
  '--labels': { takesValue: true, help: `Drawing: ${LABELS_HELP}` },
  '--out': { takesValue: true, help: 'The PDF to write, inside the project (a drawing writes its SVG and PNG beside it). exports/ beside the plan when left out.' },
  '--include': { takesValue: true, help: 'Client, check, access or works: pages of the record beside the plan, joined by commas: revisions (a revision block from the start markers: letter, day, who set each and its note), brief (the brief\'s lines, met or missed), seen (the notes set aside as seen, with who and why). None when left out.' },
  '--since': { takesValue: true, help: 'The construction set: the issue its revision clouds compare the plan with, by its name (rev-A, permit) or its letter (A). An issue is a tag on a commit that holds the plan, or with no tags a start marker. The last issue whose plan differs from the plan now when left out.' },
  '--renumber': { takesValue: false, help: 'The construction set: number its sheets afresh, in turn, as with no issue. After an issue the set holds each drawing on the sheet number and scale it had at the last issue, a new drawing on an inserted number (A-301a, A-05a); this lays it out anew, for a clean set before the next issue, and the cover says so.' },
  '--date': { takesValue: true, help: 'The date on the sheet, a date (2026-01-31) or a time (2026-01-31T09:00:00Z). SOURCE_DATE_EPOCH when left out, else today. The same date gives the same file.' },
  ...LANG_OPTION,
  ...PROJECT_OPTION,
}
